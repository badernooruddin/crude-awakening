// Crude Awakening trial — repeat audit. Usage (from the repo root):
//   node tools/audit.js [--from YYYY-MM-DD] [--back 21] [--ahead 14] [--json]
// Rebuilds the schedule exactly as docs/index.html does (built-in questions + docs/bank/*.json + docs/bank/skip.json)
// and prints every set from (from - back) to (from + ahead) with answers, plus automatic checks.
// Firestore-only bank docs are not included; the nightly top-up writes the same batches to docs/bank, so they match.
const fs = require("fs"), vm = require("vm"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), BANK = path.join(ROOT, "docs/bank");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const html = fs.readFileSync(path.join(ROOT, "docs/index.html"), "utf8");
const core = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes("function buildSchedule"));
const ctx = {console}; vm.createContext(ctx);
vm.runInContext(core.replace(/^const /mg, "var ").replace(/^let /mg, "var "), ctx);
ctx.FILES = JSON.parse(fs.readFileSync(path.join(BANK, "index.json"))).batches.map(f => JSON.parse(fs.readFileSync(path.join(BANK, f))));
let skip = []; try { skip = JSON.parse(fs.readFileSync(path.join(BANK, "skip.json"))).skip || []; } catch (e) {}
ctx.SKIP = skip;
vm.runInContext(`setSkips(SKIP); var DB = buildDailyBank(BANK);
var okIt = it => Array.isArray(it) && typeof it[0] === "string" && typeof it[5] === "string" && Array.isArray(it[6]) && it[6].length === 4 && [0,1,2,3].includes(it[4]);
var LIST = [BATCH1, BATCH2].concat(FILES).map(b => ({id: b.id, added: b.added, items: (b.items || []).filter(okIt).map(batchToDaily)}));
var QBY = {}; DB.forEach(x => QBY[x[0]] = x); LIST.forEach(b => b.items.forEach(x => { if (x[1] >= 0 && !QBY[x[0]]) QBY[x[0]] = x; }));
var P = pools(DB, LIST); setMixHistory(null, "standard"); setTopics(QBY, LIST);`, ctx);
// NOTE: mix history lives in Firestore (config/settings). The audit assumes "standard"; pass --mix hard to override.
if (arg("--mix")) vm.runInContext(`setMixHistory([[LAUNCH, ${JSON.stringify(arg("--mix"))}]])`, ctx);
const today = arg("--from", ctx.todayKey()), back = +arg("--back", 21), ahead = +arg("--ahead", 14);
const upto = ctx.addDays(today, ahead), days = {};
for (let k = ctx.LAUNCH; k <= upto; k = ctx.addDays(k, 1)) days[k] = ctx.defaultIds(ctx.DB, k, ctx.P);
const q = id => ctx.QBY[id] || [id, "?", "?", "(missing)", ["?"]];
// automatic checks
const problems = [], seen = {};
Object.keys(days).forEach(k => days[k].forEach(id => { if (seen[id]) problems.push(`EXACT REPEAT ${id} on ${seen[id]} and ${k}`); seen[id] = seen[id] || k; }));
Object.keys(days).filter(k => k >= ctx.GH_TOPIC_FROM).forEach(k => {
  const prev = Object.keys(days).filter(d => d < k && d >= ctx.addDays(k, -ctx.GH_TOPIC_WIN)).flatMap(d => days[d]);
  const ix = ctx.ghIndex(prev.concat(days[k]));
  days[k].forEach(id => { if (ctx.ghClash(id, ix)) problems.push(`TOPIC CLASH ${k} ${id}: ${q(id)[3]}`); });
  const ac = days[k].filter(id => ctx.TOPIC[id] && ctx.TOPIC[id].acro).length; if (ac > ctx.GH_ACRO_MAX) problems.push(`ACRONYMS ${k}: ${ac}`);
});
if (process.argv.includes("--json")) { console.log(JSON.stringify({today, days, problems}, null, 1)); process.exit(0); }
console.log(`Audit for ${today} · pool ${[1,2,3,0].map(l => ctx.P[l].length).join("/")} (easy/med/hard/expert) · skip list ${skip.length}`);
for (let k = ctx.addDays(today, -back); k <= upto; k = ctx.addDays(k, 1)) {
  if (!days[k]) continue;
  console.log(`\n${k}${k === today ? "  <- today" : k > today ? "  (upcoming)" : ""}`);
  days[k].forEach(id => { const x = q(id); console.log(`  ${id.padEnd(12)} ${x[3]}  => ${x[4][0]}`); });
}
console.log("\nAutomatic checks: " + (problems.length ? "\n" + problems.join("\n") : "none found"));
