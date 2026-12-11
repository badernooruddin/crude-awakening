// Import the trial's Firebase export (made with docs/export.html on the GitHub site) into the score store.
//
//   DB_FILE=crude-awakening.db node server/import.mjs crude-awakening-export-2026-12-14.json [--players]
//
// Always imported: schedule (organiser set swaps) and config (question mix history, notices). Both affect
// which questions each day shows, so they must carry over for past and future sets to stay the same.
// Flags are imported so open question reports are not lost. Error reports are not imported.
// Trial players are anonymous browser ids that can't be matched to company sign-ins, so by default
// they are kept as an archive (collection "players_trial", not shown in the game). With --players they
// are also imported as live players (they then appear in all-time boards but can't be claimed).
import fs from "node:fs";
import path from "node:path";

process.env.STATIC_DIR = "";
const {putDoc, getDoc} = await import("./server.mjs");

const file = process.argv[2];
if (!file) { console.error("usage: node server/import.mjs <export.json> [--players]"); process.exit(1); }
const ex = JSON.parse(fs.readFileSync(file, "utf8"));
const C = ex.collections || {};
// Firestore can't store lists inside lists, so the trial stored mixHist as [{from, mix}]; the game wants [[from, mix]].
const dec = d => (d && Array.isArray(d.mixHist)) ? Object.assign({}, d, {mixHist: d.mixHist.map(x => x && !Array.isArray(x) && typeof x === "object" ? [x.from, x.mix] : x)}) : d;
const n = {};
const put = (col, id, data) => { putDoc(col, id, data); n[col] = (n[col] || 0) + 1; };

for (const [id, d] of Object.entries(C.schedule || {})) put("schedule", id, d);
for (const [id, d] of Object.entries(C.config || {})) put("config", id, dec(d));
for (const [id, d] of Object.entries(C.flags || {})) put("flags", id, d);
for (const [id, d] of Object.entries(C.players || {})) {
  if (!d || !d.name) continue;
  const p = {name: String(d.name).slice(0, 24), dept: d.dept === "Commercial" ? "Biz Dev" : d.dept, joined: d.joined || 0, days: d.days || {}};
  put("players_trial", id, p);
  if (process.argv.includes("--players") && !getDoc("players", id)) put("players", id, p);
}
// Question batches that exist only in Firebase (normally none: every batch is also a docs/bank file).
const bankDir = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "docs", "bank");
const missing = Object.keys(C.bank || {}).filter(id => !fs.existsSync(path.join(bankDir, id + ".json")));
console.log("Imported:", JSON.stringify(n));
if (missing.length) console.log("WARNING: question batches only in Firebase, not in docs/bank:", missing.join(", "), "- add them before cutover.");
