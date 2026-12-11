// API tests for the score store: node server/test_api.mjs
// Starts the server on a throwaway database and checks the privacy rules for "Hide my result".
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ca-api-"));
Object.assign(process.env, {DB_FILE: path.join(dir, "t.db"), STATIC_DIR: "", ADMINS: "boss@co.com", ID_HEADER: "x-forwarded-email", MIN_STATS: "3", DEV_USER: ""});
const {server} = await import("./server.mjs");
await new Promise(r => server.listen(0, r));
const base = "http://127.0.0.1:" + server.address().port + "/api";
const call = async (who, method, url, body) => {
  const r = await fetch(base + url, {method, headers: Object.assign(who ? {"x-forwarded-email": who} : {}, body ? {"content-type": "application/json"} : {}), body: body ? JSON.stringify(body) : undefined});
  return {status: r.status, json: await r.json().catch(() => ({}))};
};
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const day = "2030-01-07";
const play = (n, ms) => ({done: true, ids: [], a: Array.from({length: 10}, (_, i) => ({c: 0, ok: i < n, ms, p: i < n ? 800 : 0}))});
const me = async who => (await call(who, "GET", "/me")).json.uid;

const [alice, carl, dana, erin, boss] = await Promise.all(["alice@co.com", "carl@co.com", "dana@co.com", "erin@co.com", "boss@co.com"].map(me));
ok((await call("", "GET", "/me")).status === 401, "no identity header -> 401");
ok((await call("alice@co.com", "PUT", `/doc/players/${alice}?merge=1`, {name: "Alice", joined: 1, days: {[day]: play(8, 4000)}})).status === 200, "Alice saves her record");
ok((await call("carl@co.com", "PUT", `/doc/players/${carl}?merge=1`, {name: "Carl", hide: true, joined: 1, days: {[day]: play(10, 3000)}})).status === 200, "Carl saves his record with hide = true");
ok((await call("alice@co.com", "PUT", `/doc/players/${carl}?merge=1`, {name: "Hacked"})).status === 403, "a player cannot write another player's record");
ok((await call("alice@co.com", "PUT", `/doc/players/${alice}?merge=1`, {hide: "yes"})).status === 400, "hide must be true or false");
ok((await call("alice@co.com", "PUT", `/doc/players/${alice}?merge=1`, {dept: "Trading"})).status === 400, "unknown fields are refused");

// what other players can see
let list = (await call("alice@co.com", "GET", "/col/players")).json.docs;
ok(list.length === 1 && list[0].id === alice, "Alice's player list has no trace of Carl");
ok(JSON.stringify(list).indexOf("Carl") < 0, "Carl's name is not sent to Alice");
const one = (await call("alice@co.com", "GET", `/doc/players/${carl}`)).json;
ok(one.exists === false && one.data === null, "asking for Carl's record directly returns nothing");
list = (await call("carl@co.com", "GET", "/col/players")).json.docs;
ok(list.length === 2 && list.some(x => x.id === carl && x.data.hide === true), "Carl still gets his own record");
list = (await call("boss@co.com", "GET", "/col/players")).json.docs;
ok(list.length === 2 && list.some(x => x.id === carl && x.data.name === "Carl"), "the organiser sees everyone, Carl included");

// day totals: hidden players count only once MIN_STATS (3 in this test) players have finished
let st = (await call("alice@co.com", "GET", `/stats/${day}`)).json;
ok(st.n === 1 && st.avg === 8, `below the minimum, the average covers visible players only (n ${st.n}, avg ${st.avg})`);
ok(st.rank === undefined && st.of === undefined, "a visible player gets no hint of how many hidden players finished");
st = (await call("carl@co.com", "GET", `/stats/${day}`)).json;
ok(st.rank === 1 && st.of === 2, "Carl gets his private rank (1 of 2)");
await call("dana@co.com", "PUT", `/doc/players/${dana}?merge=1`, {name: "Dana", joined: 1, days: {[day]: play(3, 9000)}});
st = (await call("alice@co.com", "GET", `/stats/${day}`)).json;
ok(st.n === 3 && st.avg === 7, `from the minimum on, hidden players are in the average (n ${st.n}, avg ${st.avg})`);
st = (await call("erin@co.com", "GET", `/stats/${day}`)).json;
ok(st.n === 3 && st.rank === undefined, "someone who hasn't played gets the totals but no rank");
ok((await call("alice@co.com", "GET", "/stats/not-a-date")).status === 404, "bad day -> 404");
st = (await call("alice@co.com", "GET", "/stats/2030-01-08")).json;
ok(st.n === 0 && st.avg === 0, "a day nobody has played");

// the game page gets compact records; only the organiser dashboard gets every answer
const lon = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/London"}).format(new Date());
const back = n => new Date(Date.parse(lon + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);
const hist = {}; [0, 1, 3, 7, 8, 10, 11, 40].forEach(n => { hist[back(n)] = play(n % 2 ? 6 : 9, 5000); }); hist[back(2)] = {st: 1, a: [], ids: []};   // an unfinished day
await call("erin@co.com", "PUT", `/doc/players/${erin}?merge=1`, {name: "Erin", joined: 1, days: hist});
let e = (await call("alice@co.com", "GET", "/col/players")).json.docs.find(x => x.id === erin).data;
ok(e.days[back(0)].a.length === 10 && e.days[back(1)].a.length === 10, "today and yesterday come in full");
ok(JSON.stringify(e.days[back(3)]) === JSON.stringify({done: true, sc: 4800, n: 6}) && e.days[back(7)].sc === 4800 && !e.days[back(2)], "the six days before that come as totals; unfinished old days are dropped");
ok(!e.days[back(8)] && e.agg.played === 4 && e.agg.tot === 7200 * 3 + 4800 && e.agg.best === 7200, `older days are rolled into totals (${JSON.stringify(e.agg)})`);
ok(e.old.from === back(40) && e.old.bits.length === 33 && e.old.bits[0] === "1" && e.old.bits.endsWith("1101") && e.old.bits.split("1").length - 1 === 4, "with a one-character-a-day record of which older days were played");
e = (await call("alice@co.com", "GET", `/col/players?since=${back(9)}`)).json.docs.find(x => x.id === erin).data;
ok(e.agg.played === 1 && e.old.from === back(8), "days before Day 1 (rehearsals) are left out once the game is open");
e = (await call("alice@co.com", "GET", "/col/players?full=1")).json.docs.find(x => x.id === erin).data;
ok(!!e.agg && !e.days[back(40)], "a player asking for full records still gets compact ones");
e = (await call("boss@co.com", "GET", "/col/players?full=1")).json.docs.find(x => x.id === erin).data;
ok(e.days[back(40)].a.length === 10 && !e.agg, "the organiser dashboard gets full records");
await call("erin@co.com", "PUT", `/doc/players/${erin}?merge=1`, {days: {[back(0)]: null}});
e = (await call("alice@co.com", "GET", "/col/players")).json.docs.find(x => x.id === erin).data;
ok(!e.days[back(0)], "a write shows in the next read (the in-memory copy follows the database)");

// un-hiding puts the player back
await call("carl@co.com", "PUT", `/doc/players/${carl}?merge=1`, {hide: false});
list = (await call("alice@co.com", "GET", "/col/players")).json.docs;
ok(list.some(x => x.id === carl), "after Carl unticks the box, Alice can see him again");
// organiser-only collections stay organiser-only
ok((await call("alice@co.com", "GET", "/col/flags")).status === 403 && (await call("boss@co.com", "GET", "/col/flags")).status === 200, "flags are organiser-only");
ok((await call("alice@co.com", "PUT", "/doc/config/settings", {testing: true})).status === 403, "players cannot change settings");

server.close(); fs.rmSync(dir, {recursive: true, force: true});
console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
