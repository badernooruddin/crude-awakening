// How long the unplayed questions in each category will last (for the question writer and the organiser).
//   node tools/stock.js [--launch YYYY-MM-DD] [--json]
// "Weeks" = unplayed normal-priority questions divided by what the daily quota uses in a week.
const lib = require("./lib");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const g = lib.load({launch: arg("--launch")});
const today = g.todayKey(), upto = today < g.LAUNCH ? null : g.addDays(today, 1);
const served = new Set(upto ? Object.values(g.days(g.LAUNCH, upto)).flat() : []);
const perWeek = {}; [g.LAUNCH, g.addDays(g.LAUNCH, 1)].forEach(k => { const q = g.vtQuota(k); g.VT_ORDER.forEach(c => { perWeek[c] = (perWeek[c] || 0) + (q[c] || 0) * 3.5; }); });
const rows = g.VT_ORDER.map(c => ({cat: c, name: g.VT_CATS[c], easy: 0, medium: 0, hard: 0, low: 0, seen: 0, perWeek: perWeek[c]}));
[1, 2, 3].forEach(d => g.P[d].forEach(id => { if (served.has(id) || g.GH_SKIP[id]) return; const r = rows[g.VT_ORDER.indexOf(g.vtCat(id))], t = g.vtTier(id); if (t === 2) r.seen++; else if (t === 1) r.low++; else r[{1: "easy", 2: "medium", 3: "hard"}[d]]++; }));
rows.forEach(r => { r.normal = r.easy + r.medium + r.hard; r.weeks = Math.round(r.normal / r.perWeek * 10) / 10; });
if (process.argv.includes("--json")) { console.log(JSON.stringify(rows)); process.exit(0); }
console.log("cat  unplayed (easy/medium/hard)   low  trial-seen  used/week  weeks of cover   category");
rows.forEach(r => console.log(`${r.cat}  ${String(r.normal).padStart(5)} (${r.easy}/${r.medium}/${r.hard})`.padEnd(32) + String(r.low).padStart(5) + String(r.seen).padStart(10) + String(r.perWeek).padStart(11) + String(r.weeks).padStart(12) + "        " + r.name));
