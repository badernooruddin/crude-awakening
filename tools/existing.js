// Every question in the game, one per line: "id | question | correct answer".
// Used by the question-writer job to check new questions against the whole bank.
//   node tools/existing.js > /tmp/existing.txt          (add --exclude bYYYYMMDD to leave one batch out)
// Sources: built-in questions in docs/index.html (Crack Spread bank, daily bank, batches 1-2)
// plus every docs/bank/*.json batch. Retired questions (skip.json) are included too, so they are never rewritten.
const fs = require("fs"), vm = require("vm"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), BANKDIR = path.join(ROOT, "docs/bank");
const html = fs.readFileSync(path.join(ROOT, "docs/index.html"), "utf8");
const core = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes("function buildSchedule"));
const ctx = {console}; vm.createContext(ctx);
vm.runInContext(core.replace(/^const /mg, "var ").replace(/^let /mg, "var "), ctx);
const ex = process.argv.indexOf("--exclude"), skipFile = ex > 0 ? process.argv[ex + 1] + ".json" : "";   // leave out one batch (when checking it)
const files = JSON.parse(fs.readFileSync(path.join(BANKDIR, "index.json"))).batches.filter(f => f !== skipFile).map(f => JSON.parse(fs.readFileSync(path.join(BANKDIR, f))));
const rows = new Map(), clean = s => String(s).replace(/\s+/g, " ").replace(/\|/g, "/").trim();
const add = (id, q, a) => { if (!rows.has(id)) rows.set(id, clean(id) + " | " + clean(q) + " | " + clean(a)); };
ctx.BANK.forEach(q => add("cs-" + q[0], q[4], q[5][0]));          // [id, cat, tA, tT, q, opts, expl]
ctx.DAILY_NEW.forEach(q => add(q[0], q[3], q[4][0]));              // [id, d, cat, q, opts, expl]
[ctx.BATCH1, ctx.BATCH2].concat(files).forEach(b => (b.items || []).forEach(it => add(it[0], it[5], it[6][0])));   // [id, cat, tA, tT, d, q, opts, expl, ...]
if (process.argv.includes("--json")) {
  // for tools/tag.py: [{id, d, dc (built-in category), o (writer code), q, a, e}]
  const out = [], seen = new Set(), put = (id, d, dc, o, q, a, e) => { if (!seen.has(id)) { seen.add(id); out.push({id, d, dc, o, q, a, e}); } };
  ctx.buildDailyBank(ctx.BANK).forEach(x => { const b = x[0].startsWith("cs-") ? ctx.BANK.find(y => "cs-" + y[0] === x[0]) : null; put(x[0], x[1], x[2], b ? b[1] : null, x[3], x[4][0], x[5]); });
  [ctx.BATCH1, ctx.BATCH2].concat(files).forEach(b => (b.items || []).forEach(it => { const x = ctx.batchToDaily(it); put(x[0], x[1], x[2], it[1], x[3], x[4][0], x[5]); }));
  process.stdout.write(JSON.stringify(out));
} else {
  process.stdout.write([...rows.values()].join("\n") + "\n");
  console.error(rows.size + " questions");
}
