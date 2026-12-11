// Crude Awakening (Vitol build): schedule audit. Usage (from the repo root):
//   node tools/audit.js [--from YYYY-MM-DD] [--back 21] [--ahead 14] [--json] [--launch YYYY-MM-DD] [--mix hard] [--replan | --fresh]
// Rebuilds the schedule exactly as docs/index.html does (built-in questions + docs/bank/*.json + skip.json + tags.json)
// and prints every set from (from - back) to (from + ahead) with category, level and answer, plus automatic checks:
// exact repeats, related subjects within 7 days (within 21 days is listed as a note), more than one "stand for"
// question, a day off its category quota or difficulty pattern. Days already published in docs/bank/sets.json are
// taken as recorded. --replan keeps the record up to today and works tomorrow out again (what the nightly audit
// uses: tomorrow's set can still change tonight). --fresh ignores the record altogether.
// While Day 1 is still TBD in src/launch.txt, pass --launch to simulate (default: tomorrow).
const lib = require("./lib");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
let sets;
if (process.argv.includes("--fresh")) sets = {sets: {}};
else if (process.argv.includes("--replan")) {
  // keep the record up to today; work tomorrow out again (it can still change tonight)
  const fs = require("fs"), path = require("path"), rec = JSON.parse(fs.readFileSync(path.join(lib.BANK, "sets.json"), "utf8")).sets || {};
  const t = process.env.CA_TODAY || new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/London"}).format(new Date()); sets = {sets: {}};
  Object.keys(rec).forEach(k => { if (k <= t) sets.sets[k] = rec[k]; });
}
const g = lib.load({launch: arg("--launch"), mix: arg("--mix"), sets});
const today0 = arg("--from", g.todayKey()), today = today0 < g.LAUNCH ? g.LAUNCH : today0, back = +arg("--back", 21), ahead = +arg("--ahead", 14);
const upto = g.addDays(today, ahead), days = g.days(g.LAUNCH, upto), q = g.q;
const problems = [], notes = [], seen = {};
g.vtTopics();
Object.keys(days).forEach(k => {
  if (days[k].length !== 10 || days[k].some(id => !g.QBY[id])) problems.push(`BAD SET ${k}`);
  days[k].forEach(id => { if (seen[id]) problems.push(`EXACT REPEAT ${id} on ${seen[id]} and ${k}`); seen[id] = seen[id] || k; });
});
Object.keys(days).forEach(k => {
  const prev = Object.keys(days).filter(d => d < k && d >= g.addDays(k, -g.GH_TOPIC_WIN)).flatMap(d => days[d]);
  const week = Object.keys(days).filter(d => d < k && d >= g.addDays(k, -g.VT_TOPIC_MIN)).flatMap(d => days[d]);
  const ix = g.ghIndex(prev.concat(days[k])), ix7 = g.ghIndex(week.concat(days[k]));
  days[k].forEach(id => { if (g.ghClash(id, ix7)) problems.push(`TOPIC CLASH ${k} ${id}: ${q(id)[3]}`); else if (g.ghClash(id, ix)) notes.push(`related subject within 21 days: ${k} ${id}: ${q(id)[3]}`); });
  const ac = days[k].filter(id => g.TOPIC[id] && g.TOPIC[id].acro).length; if (ac > g.VT_ACRO_MAX) problems.push(`ACRONYMS ${k}: ${ac}`);
  const want = g.vtQuota(k), got = g.vtDayCats(days[k]);
  const off = g.VT_ORDER.filter(c => (want[c] || 0) !== (got[c] || 0)).map(c => `${c} ${got[c] || 0}/${want[c] || 0}`);
  if (off.length) problems.push(`QUOTA ${k}: ${off.join(", ")} (a category ran short and borrowed)`);
  const lv = days[k].map(id => q(id)[1]).sort().join(""), pat = g.MIXES[g.mixOn(k)].slice().sort().join("");
  if (lv !== pat) problems.push(`DIFFICULTY ${k}: levels ${lv} instead of ${pat}`);
});
if (process.argv.includes("--json")) { console.log(JSON.stringify({today, launch: g.LAUNCH, launchSet: g.LAUNCH_SET, days, problems, notes}, null, 1)); process.exit(0); }
const LV = {0: "X", 1: "E", 2: "M", 3: "H"};
console.log(`Audit for ${today} · Day 1 ${g.LAUNCH}${g.LAUNCH_SET ? "" : " (simulated: src/launch.txt is TBD)"} · pool ${[1, 2, 3, 0].map(l => g.P[l].length).join("/")} (easy/med/hard/expert) · skip list ${g.SKIP.length}`);
for (let k = g.addDays(today, -back); k <= upto; k = g.addDays(k, 1)) {
  if (!days[k]) continue;
  console.log(`\n${k}  #${g.dayNum(k)}${k === today ? "  <- today" : k > today ? "  (upcoming)" : ""}`);
  days[k].forEach(id => { const x = q(id); console.log(`  ${id.padEnd(12)} ${g.vtCat(id)} ${LV[x[1]]}  ${x[3]}  => ${x[4][0]}`); });
}
console.log("\nAutomatic checks: " + (problems.length ? "\n" + problems.join("\n") : "none found"));
if (notes.length) console.log("\nNotes (allowed, for judgement):\n" + notes.join("\n"));
