// Crude Awakening score store: a small reference server for the company build.
//
// Runs behind the company's sign-in (SSO) reverse proxy, which must pass the signed-in user's
// identity in a request header (ID_HEADER). Stores everything in one SQLite file. No dependencies:
// Node 22.13+ (node:sqlite). IT may run this as-is or re-implement the same API on their own stack;
// see server/README.md for the API contract.
//
//   ID_HEADER=x-forwarded-email ADMINS=bader@company.com node server/server.mjs
//
// Environment:
//   PORT         port to listen on (default 8080)
//   DB_FILE      SQLite file (default ./crude-awakening.db)
//   STATIC_DIR   folder with the built page (default ../docs relative to this file); "" = API only
//   ID_HEADER    header carrying the signed-in user's email or login (default x-forwarded-email)
//   NAME_HEADER  optional header with the display name
//   ADMINS       comma-separated emails/logins of organisers
//   MIN_STATS    players who must finish a day before hidden players count in its average (default 5)
//   DEV_USER     local testing only: act as this user when no ID_HEADER is present
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {fileURLToPath} from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8080);
const STATIC_DIR = process.env.STATIC_DIR === undefined ? path.join(HERE, "..", "docs") : process.env.STATIC_DIR;
const ID_HEADER = (process.env.ID_HEADER || "x-forwarded-email").toLowerCase();
const NAME_HEADER = (process.env.NAME_HEADER || "").toLowerCase();
const ADMINS = new Set((process.env.ADMINS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean));
const DEV_USER = process.env.DEV_USER || "";
const MAX_BODY = 256 * 1024;

// Players who hide their result count in the day's average only once this many players have finished the day,
// so that early in the day one hidden score can't be read straight off the average.
const MIN_STATS = Math.max(1, +(process.env.MIN_STATS || 5));

const db = new DatabaseSync(process.env.DB_FILE || "crude-awakening.db");
db.exec(`CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (col, id));
         PRAGMA journal_mode = WAL;`);
const q = {
  get: db.prepare("SELECT data FROM docs WHERE col = ? AND id = ?"),
  list: db.prepare("SELECT id, data FROM docs WHERE col = ? ORDER BY id"),
  put: db.prepare("INSERT INTO docs (col, id, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT (col, id) DO UPDATE SET data = excluded.data, updated = excluded.updated"),
  del: db.prepare("DELETE FROM docs WHERE col = ? AND id = ?")
};
export const getDoc = (col, id) => { const r = q.get.get(col, id); return r ? JSON.parse(r.data) : null; };
export const putDoc = (col, id, data) => { q.put.run(col, id, JSON.stringify(data), Date.now()); if (col === "players" && PL) PL.set(id, {data: JSON.parse(JSON.stringify(data)), slim: null, key: ""}); };
const delDoc = (col, id) => { q.del.run(col, id); if (col === "players" && PL) PL.delete(id); };
// The players collection is also held in memory (this process is its only writer), so the frequent reads
// (player list every 15 s per open page, day totals) never re-parse every record.
let PL = null;
const players = () => { if (!PL) { PL = new Map(); for (const r of q.list.all("players")) PL.set(r.id, {data: JSON.parse(r.data), slim: null, key: ""}); } return PL; };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const londonToday = () => new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/London"}).format(new Date());
const addDays = (k, n) => new Date(Date.parse(k + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const dayTotal = d => { let sc = 0, n = 0, ms = 0; (Array.isArray(d.a) ? d.a : []).forEach(x => { if (!x) return; sc += +x.p || 0; if (x.ok) n++; ms += +x.ms || 0; }); return {sc, n, ms}; };

// What the game page gets for each player: a record that stays small however long the game runs.
//   days   yesterday onwards in full (the page needs every answer of the set in play);
//          the six days before that as {done, sc, n} (enough for the 7-day board)
//   agg    {played, tot, best} over all earlier finished days (for the all-time board)
//   old    {from, bits}: which of those earlier days were played, one character a day (for streaks)
// Days before `since` (the game's Day 1) are left out: rehearsal scores stop counting once the game opens.
// The full record, with every answer ever given, goes only to the organiser dashboard (?full=1).
export function slimPlayer(p, today, since){
  const out = {name: p.name, joined: p.joined, days: {}};
  if (p.hide === true) out.hide = true;
  const d = p.days || {}, full = addDays(today, -1), win = addDays(today, -7), old = [];
  let played = 0, tot = 0, best = 0;
  for (const k of Object.keys(d).sort()) {
    const x = d[k];
    if (!x || !DAY.test(k) || (since && k < since)) continue;
    if (k >= full) { out.days[k] = x; continue; }
    if (!x.done) continue;
    const t = dayTotal(x);
    if (k >= win) out.days[k] = {done: true, sc: t.sc, n: t.n};
    else { played++; tot += t.sc; best = Math.max(best, t.sc); old.push(k); }
  }
  if (played) {
    out.agg = {played, tot, best};
    const on = new Set(old); let bits = "";
    for (let k = old[0]; k <= old[old.length - 1]; k = addDays(k, 1)) bits += on.has(k) ? "1" : "0";
    out.old = {from: old[0], bits};
  }
  return out;
}

// Collections and who may do what. "own" = only the player's own document (id = their uid).
const RULES = {
  players:  {read: "all",   add: false,   set: "own",   del: "admin"},
  flags:    {read: "admin", add: "all",   set: "admin", del: "admin"},
  errs:     {read: "admin", add: "all",   set: false,   del: "admin"},
  config:   {read: "all",   add: false,   set: "admin", del: "admin"},
  schedule: {read: "all",   add: false,   set: "admin", del: "admin"},
  bank:     {read: "all",   add: false,   set: false,   del: false}   // questions come from docs/bank/*.json files
};
const allowed = (rule, user, id) => rule === "all" || (rule === "admin" && user.admin) || (rule === "own" && (user.admin || id === user.uid));

const isMap = v => v && typeof v === "object" && !Array.isArray(v);
function deepMerge(t, s){ for (const k of Object.keys(s)) { if (isMap(s[k]) && isMap(t[k])) deepMerge(t[k], s[k]); else t[k] = s[k]; } return t; }

// Player records. "hide" = the player ticked "Hide my result": see visiblePlayer() and dayStats().
function validPlayer(d){
  const ok = Object.keys(d).every(k => ["name", "hide", "joined", "days"].includes(k));
  if (!ok) return "unknown field";
  if ("name" in d && !(typeof d.name === "string" && d.name.trim().length > 0 && d.name.length <= 24)) return "name must be 1-24 characters";
  if ("hide" in d && typeof d.hide !== "boolean") return "hide must be true or false";
  if ("days" in d && !isMap(d.days)) return "days must be a map";
  return "";
}
// A hidden player's record goes only to that player and to organisers. Everyone else gets nothing about them:
// no name, no score, no sign that the record exists. The page must never be relied on to hide them.
const visiblePlayer = (user, id, data) => user.admin || id === user.uid || !(data && data.hide === true);

// Day totals for the "mark to market" and for a hidden player's private rank.
//   n, avg  players who finished <day> and their average number of correct answers (0-10, one decimal).
//           Hidden players are included once MIN_STATS players have finished; before that only visible ones count.
//   rank, of  for a caller who hides their result: their own place among everyone who finished, and how many that is.
export function dayStats(day, uid){
  const rows = [];
  for (const [id, e] of players()) {
    const p = e.data, d = p.days && p.days[day];
    if (!d || !d.done || !Array.isArray(d.a)) continue;
    const t = dayTotal(d);
    rows.push({id, hide: p.hide === true, sc: t.sc, n: t.n, ms: t.ms});
  }
  const pool = rows.length >= MIN_STATS ? rows : rows.filter(x => !x.hide);
  const out = {day, n: pool.length, avg: pool.length ? Math.round(pool.reduce((s, x) => s + x.n, 0) / pool.length * 10) / 10 : 0};
  const me = rows.find(x => x.id === uid && x.hide);   // visible players read their rank off the board
  if (me) { out.rank = 1 + rows.filter(x => x.sc > me.sc || (x.sc === me.sc && x.ms < me.ms)).length; out.of = rows.length; }
  return out;
}
function validate(col, data){
  if (col === "players") return validPlayer(data);
  if (col === "flags" || col === "errs") return JSON.stringify(data).length <= 4000 ? "" : "too large";
  return "";
}

function whoami(req){
  let ident = req.headers[ID_HEADER];
  if (!ident && DEV_USER) ident = DEV_USER;
  if (!ident) return null;
  ident = String(ident).trim().toLowerCase();
  // Player ids are a hash of the login, so emails are never shown to other players.
  const uid = crypto.createHash("sha256").update(ident).digest("hex").slice(0, 20);
  const name = NAME_HEADER && req.headers[NAME_HEADER] ? String(req.headers[NAME_HEADER]).slice(0, 60) : "";
  return {uid, ident, name, admin: ADMINS.has(ident)};
}

const send = (res, code, obj, extra) => { res.writeHead(code, Object.assign({"content-type": "application/json", "cache-control": "no-store"}, extra || {})); res.end(obj === undefined ? "" : JSON.stringify(obj)); };
const fail = (res, code, msg) => send(res, code, {error: msg, code: code === 403 ? "permission-denied" : code === 401 ? "unauthenticated" : code === 404 ? "not-found" : "invalid-argument"});
function body(req){
  return new Promise((ok, no) => {
    let n = 0; const parts = [];
    req.on("data", c => { n += c.length; if (n > MAX_BODY) { no(new Error("too large")); req.destroy(); } else parts.push(c); });
    req.on("end", () => { try { ok(parts.length ? JSON.parse(Buffer.concat(parts).toString("utf8")) : {}); } catch (e) { no(e); } });
    req.on("error", no);
  });
}

async function api(req, res, url){
  const user = whoami(req);
  if (!user) return fail(res, 401, "not signed in");
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);   // ["api", kind, col, id?]
  const [, kind, col, id] = parts;
  if (kind === "me" && req.method === "GET") return send(res, 200, {uid: user.uid, name: user.name, admin: user.admin});
  if (kind === "stats" && req.method === "GET") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(col || "") || id) return fail(res, 404, "no such path");
    return send(res, 200, dayStats(col, user.uid));
  }
  const rule = RULES[col];
  if (!rule || !["col", "doc"].includes(kind) || (kind === "doc" && !id) || (id && id.length > 120)) return fail(res, 404, "no such path");

  if (kind === "col") {
    if (req.method === "GET") {
      if (!allowed(rule.read, user)) return fail(res, 403, "not allowed");
      if (col !== "players") return send(res, 200, {docs: q.list.all(col).map(r => ({id: r.id, data: JSON.parse(r.data)}))});
      const wantFull = user.admin && url.searchParams.get("full") === "1";
      const today = londonToday(), since = DAY.test(url.searchParams.get("since") || "") ? url.searchParams.get("since") : "", key = today + "|" + since;
      const docs = [];
      for (const [pid, e] of players()) {
        if (!visiblePlayer(user, pid, e.data)) continue;
        if (wantFull) { docs.push({id: pid, data: e.data}); continue; }
        if (e.key !== key) { e.slim = slimPlayer(e.data, today, since); e.key = key; }
        docs.push({id: pid, data: e.slim});
      }
      docs.sort((a, b) => (a.id < b.id ? -1 : 1));
      return send(res, 200, {docs});
    }
    if (req.method === "POST") {
      if (!allowed(rule.add, user)) return fail(res, 403, "not allowed");
      const data = await body(req); if (!isMap(data)) return fail(res, 400, "body must be an object");
      const v = validate(col, data); if (v) return fail(res, 400, v);
      const nid = crypto.randomBytes(10).toString("hex");
      putDoc(col, nid, Object.assign({}, data, col === "flags" || col === "errs" ? {by: user.uid} : {}));
      return send(res, 200, {id: nid});
    }
    return fail(res, 405, "method");
  }

  // kind === "doc"
  if (req.method === "GET") {
    if (!allowed(rule.read, user, id)) return fail(res, 403, "not allowed");
    let d = getDoc(col, id);
    if (col === "players" && !visiblePlayer(user, id, d)) d = null;
    return send(res, 200, {id, exists: !!d, data: d});
  }
  if (req.method === "DELETE") {
    if (!allowed(rule.del, user, id)) return fail(res, 403, "not allowed");
    delDoc(col, id); return send(res, 200, {ok: true});
  }
  if (req.method === "PUT" || req.method === "PATCH") {
    if (!allowed(rule.set, user, id)) return fail(res, 403, "not allowed");
    const data = await body(req); if (!isMap(data)) return fail(res, 400, "body must be an object");
    const cur = getDoc(col, id);
    let next;
    if (req.method === "PATCH") { if (!cur) return fail(res, 404, "no such document"); next = Object.assign({}, cur, data); }   // top-level fields replaced
    else if (url.searchParams.get("merge") === "1") next = deepMerge(cur || {}, data);                                         // deep merge
    else next = data;                                                                                                           // replace
    const v = validate(col, next); if (v) return fail(res, 400, v);
    putDoc(col, id, next);
    return send(res, 200, {ok: true});
  }
  return fail(res, 405, "method");
}

const TYPES = {".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2"};
function serveStatic(req, res, url){
  if (!STATIC_DIR) return fail(res, 404, "not found");
  let rel = decodeURIComponent(url.pathname); if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(STATIC_DIR, rel));
  if (!file.startsWith(path.normalize(STATIC_DIR) + path.sep) && file !== path.normalize(STATIC_DIR)) return fail(res, 404, "not found");
  fs.readFile(file, (err, buf) => {
    if (err) return fail(res, 404, "not found");
    // The page, bank/index.json and bank/skip.json change often; question batch files never change once written.
    const long = /\/bank\/b\d{8}\.json$/.test(rel);
    res.writeHead(200, {"content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": long ? "public, max-age=86400" : "no-cache"});
    res.end(buf);
  });
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/healthz") return send(res, 200, {ok: true});
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, url);
    return fail(res, 405, "method");
  } catch (e) { console.error(e); if (!res.headersSent) fail(res, 400, String(e && e.message || e)); }
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log("Crude Awakening on :" + PORT + (DEV_USER ? " (DEV_USER=" + DEV_USER + ")" : "") + " · admins: " + ADMINS.size));
}
