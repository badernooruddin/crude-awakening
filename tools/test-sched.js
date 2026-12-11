// Schedule tests for the Vitol build (run by the pipeline): node tools/test-sched.js [--days 45]
// Simulates from a made-up Day 1 with the real bank and checks the rules the schedule promises.
const lib = require("./lib");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const N = +arg("--days", 45), L = "2030-01-07";   // any Monday after every batch in the bank
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const fresh = extra => lib.load(Object.assign({launch: L, sets: {sets: {}}, mix: "standard"}, extra || {}));

const g = fresh(), to = g.addDays(L, N - 1), days = g.days(L, to), ks = Object.keys(days);
g.vtTopics();
const all = ks.flatMap(k => days[k]);
ok(ks.length === N && ks.every(k => days[k].length === 10 && days[k].every(id => g.QBY[id])), `${N} days of 10 known questions`);
ok(new Set(all).size === all.length, "no question served twice");
const q30 = ks.slice(0, 30).filter(k => { const w = g.vtQuota(k), n = g.vtDayCats(days[k]); return g.VT_ORDER.some(c => (w[c] || 0) !== (n[c] || 0)); });
ok(q30.length === 0, "category quota met on each of the first 30 days" + (q30.length ? " (off on " + q30.join(", ") + ")" : ""));
const share = {}; ks.slice(0, 30).forEach(k => days[k].forEach(id => { const c = g.vtCat(id); share[c] = (share[c] || 0) + 1; }));
ok(share.TRD === 60 && share.UHG === 15 && share.FIN === 15, `30-day mix: ${g.VT_ORDER.map(c => c + " " + (share[c] || 0)).join(", ")}`);
const pat = k => g.MIXES[g.mixOn(k)].slice().sort().join(""), lv = k => days[k].map(id => g.q(id)[1]).sort().join("");
const drift = ks.slice(0, 30).filter(k => lv(k) !== pat(k));
ok(drift.length === 0, "difficulty pattern kept (4 easy, 4 medium, 2 hard) on each of the first 30 days" + (drift.length ? " (off on " + drift.join(", ") + ")" : ""));
ok(ks.every(k => days[k].filter(id => g.TOPIC[id].acro).length <= g.VT_ACRO_MAX), 'at most one "stand for" question a day');
ok(all.every(id => !g.VT_SEEN[id]), "no question the GitHub trial already played");
const low = all.filter(id => g.VT_LOW[id]).length; ok(low <= N / 5, `low-priority questions kept back (${low} served)`);
ok(all.every(id => !(g.GH_SKIP[id])), "no retired question served");
let clash = 0; ks.forEach(k => { const wk = ks.filter(d => d < k && d >= g.addDays(k, -g.VT_TOPIC_MIN)).flatMap(d => days[d]); const ix = g.ghIndex(wk.concat(days[k])); days[k].forEach(id => { if (g.ghClash(id, ix)) clash++; }); });
ok(clash === 0, "no related subject within a week");
let near = 0; ks.forEach(k => { const w3 = ks.filter(d => d < k && d >= g.addDays(k, -g.GH_TOPIC_WIN)).flatMap(d => days[d]); const ix = g.ghIndex(w3.concat(days[k])); days[k].forEach(id => { if (g.vtCat(id) !== "TRD" && g.ghClash(id, ix)) near++; }); });
ok(near <= all.length / 50, `outside physical trading, related subjects stay three weeks apart (${near} exceptions in ${all.length} questions)`);

// Days already played never change when the bank grows or questions are retired later.
const D = g.addDays(L, 9), batch = {id: "b20300116", added: D, items: Array.from({length: 40}, (_, i) => ["y300116" + String(i + 1).padStart(3, "0"), i % 2 ? "TRD" : "FIN", 0, 0, 1 + (i % 3), "Qq" + i + "a ww" + i + "b zzqx" + i + "c?", ["right" + i, "wrong a" + i, "wrong b" + i, "wrong c" + i], "Test."])};
const lateSkip = g.SKIP.concat(days[g.addDays(D, 3)].slice(0, 3).map(id => [id, g.addDays(D, 2), "test"]));
const g2 = fresh({files: g.FILES.concat([batch]), skip: lateSkip}), d2 = g2.days(L, to);
const same = ks.filter(k => k <= g.addDays(D, 1)), diff = same.filter(k => days[k].join() !== d2[k].join());
ok(diff.length === 0, `a batch added on day 10 and retirements dated day 12 leave days 1-11 unchanged`);
const used = ks.filter(k => d2[k].some(id => id.startsWith("y300116")));
ok(used.length > 0 && used[0] >= g.addDays(D, 2), "the new batch is used, and not before two days after it was added (first on " + (used[0] || "never") + ")");
ok(!ks.filter(k => k >= g.addDays(D, 2)).some(k => d2[k].some(id => lateSkip.some(x => x[2] === "test" && x[0] === id))), "retired questions stop from their date");

// Published sets are served as recorded, and working on from them gives the same days as working everything out.
const rec = {sets: {}}; ks.slice(0, 20).forEach(k => { rec.sets[k] = days[k]; });
const g3 = lib.load({launch: L, sets: rec, mix: "standard"}), d3 = g3.days(L, g.addDays(L, 29));
ok(Object.keys(d3).every(k => d3[k].join() === days[k].join()), "resuming from 20 published days reproduces days 21-30");
const swapped = {sets: Object.assign({}, rec.sets)}; swapped.sets[ks[4]] = days[ks[4]].slice().reverse();
const g4 = lib.load({launch: L, sets: swapped, mix: "standard"});
ok(g4.days(L, ks[4])[ks[4]].join() === swapped.sets[ks[4]].join(), "a published day is served exactly as recorded");

// Other difficulty mixes
const gh = fresh({mix: "hard"}), dh = gh.days(L, g.addDays(L, 6));
ok(Object.keys(dh).every(k => dh[k].map(id => gh.q(id)[1]).sort().join("") === "2222333333"), "hard mix: 4 medium, 6 hard");

// Every question has a category, and untagged new-code and old-code items fall back sensibly
ok(Object.keys(g.QBY).every(id => g.VT_CATS[g.vtCat(id)]), "every question has one of the nine categories");
g.VT_RAW.zz1 = "TRD"; g.VT_RAW.zz2 = "BLD"; ok(g.vtCat("zz1") === "TRD" && g.vtCat("zz2") === "PRD", "new batches carry their category; old codes map across");

// Leaderboards from the compact player records the score store sends (recent days + totals for older ones)
{
  const T = "2030-03-01", dy = n => g.addDays(T, -n), ans = n => Array.from({length: 10}, (_, i) => ({ok: i < n, ms: 4000, p: i < n ? 800 : 0}));
  const full = {id: "a", name: "Ann", days: {}}; for (let n = 0; n < 20; n++) full.days[dy(n)] = {done: true, a: ans(n % 2 ? 6 : 9)};
  const slim = g.expandPlayer({id: "a", name: "Ann", days: {[dy(0)]: full.days[dy(0)], [dy(1)]: full.days[dy(1)], [dy(2)]: {done: true, sc: 7200, n: 9}, [dy(3)]: {done: true, sc: 4800, n: 6}, [dy(4)]: {done: true, sc: 7200, n: 9}, [dy(5)]: {done: true, sc: 4800, n: 6}, [dy(6)]: {done: true, sc: 7200, n: 9}, [dy(7)]: {done: true, sc: 4800, n: 6}},
    agg: {played: 12, tot: 6 * 7200 + 6 * 4800, best: 7200}, old: {from: dy(19), bits: "111111111111"}});
  const a = g.boards([full], T).rows[0], b = g.boards([slim], T).rows[0];
  ok(["week", "weekPlayed", "avg", "played", "best", "streak"].every(k => a[k] === b[k]) && a.today.sc === b.today.sc && b.streak === 20, `boards from compact records match boards from full records (streak ${b.streak}, avg ${b.avg}, 7 days ${b.week})`);
}

console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
