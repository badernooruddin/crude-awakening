// Publish each day's set -> docs/bank/sets.json. Run every evening (jobs/run.sh does it before and after the repeat audit).
//   node tools/publish-sets.js            record every day from Day 1 up to and including TOMORROW (London)
//   node tools/publish-sets.js --check    also work the last 30 recorded days out again and report any that differ
// The page serves a recorded day exactly as written, so:
//   - everyone gets the same ten questions, whatever their browser has cached;
//   - a day that has been played can never change;
//   - the page has almost nothing to work out, however long the game has been running.
// Tomorrow's set may still be rewritten (the audit can retire one of its questions tonight); today's and earlier never are.
// If this job misses a night, the page works the missing days out itself with the same code, and the next run records them.
// Organiser set swaps live in the score store and are not known here; the page puts them on top of the recorded set.
const fs = require("fs"), path = require("path"), lib = require("./lib");
const FILE = path.join(lib.BANK, "sets.json");
const cur = JSON.parse(fs.readFileSync(FILE, "utf8")), sets = cur.sets || {};
let g = lib.load({sets: {sets: {}}});   // only to read Day 1 and today's date
if (!g.LAUNCH_SET) { console.log("publish-sets: Day 1 is not set yet (src/launch.txt says TBD); nothing to publish."); process.exit(0); }
const today = g.todayKey(), tomorrow = g.addDays(today, 1), L = g.LAUNCH;
if (tomorrow < L) { console.log(`publish-sets: Day 1 is ${L}; nothing to publish until the evening before.`); process.exit(0); }
const keys = Object.keys(sets).sort();
if (keys.length && keys[0] !== L) { console.error(`publish-sets: sets.json starts on ${keys[0]} but Day 1 is ${L}. Day 1 must never change once sets are published.`); process.exit(1); }
for (let k = L, i = 0; i < keys.length; k = g.addDays(k, 1), i++) if (keys[i] !== k) { console.error(`publish-sets: sets.json has a gap or stray date at ${keys[i]} (expected ${k}).`); process.exit(1); }
// Keep everything up to today; drop tomorrow's (it is worked out again below with tonight's retirements in view).
const keep = {}; keys.filter(k => k <= today).forEach(k => { keep[k] = sets[k]; });
g = lib.load({sets: {sets: keep}});
const days = g.days(L, tomorrow), out = {}; let added = 0, changed = 0;
Object.keys(days).sort().forEach(k => {
  if (days[k].length !== 10 || days[k].some(id => !g.QBY[id])) { console.error(`publish-sets: ${k} did not produce 10 known questions`); process.exit(1); }
  out[k] = days[k]; if (!sets[k]) added++; else if (sets[k].join() !== days[k].join()) changed++;
});
let warn = 0;
if (process.argv.includes("--check")) {
  // Work recent days out again from the record before them: a difference means the code or the bank no longer
  // reproduces what was played (players are unaffected, since the record is what is served, but it needs a look).
  const ks = Object.keys(keep).sort().slice(-30);
  ks.forEach(k => {
    const before = {}; Object.keys(keep).filter(d => d < k).forEach(d => { before[d] = keep[d]; });
    const again = lib.load({sets: {sets: before}}).days(k, k)[k];
    if (again.join() !== keep[k].join()) { warn++; console.log(`CHECK: ${k} would now come out differently (${again.filter(id => !keep[k].includes(id)).join(",") || "order only"})`); }
  });
  console.log(warn ? `CHECK: ${warn} of the last ${ks.length} days differ from the record` : `CHECK: the last ${ks.length} recorded days reproduce exactly`);
}
fs.writeFileSync(FILE, JSON.stringify({note: "Each day's ten questions, written by tools/publish-sets.js. Never edit by hand.", sets: out}).replace(/("\d{4}-\d{2}-\d{2}":)/g, "\n$1").replace(/}}$/, "\n}}") + "\n");
const cats = g.vtDayCats(out[tomorrow]);
console.log(`publish-sets: ${Object.keys(out).length} days recorded through ${tomorrow} (#${g.dayNum(tomorrow)}); ${added} new${changed ? ", tomorrow's set updated" : ""}. Tomorrow: ${g.VT_ORDER.filter(c => cats[c]).map(c => c + " " + cats[c]).join(", ")}`);
process.exit(warn ? 3 : 0);
