// Validate a new question batch before it is committed.
//   node tools/check-batch.js docs/bank/b20261215.json
// Item format: [id, category, 0, 0, d, "question", ["correct", "wrong1", "wrong2", "wrong3"], "explanation"]
// (positions 2-3 were Crack Spread tiers and are kept as 0 so older tools still read the files).
const fs = require("fs"), path = require("path"), {execFileSync} = require("child_process");
const file = process.argv[2]; if (!file) { console.error("usage: node tools/check-batch.js <batch.json>"); process.exit(2); }
const CATS = ["REF", "BLD", "DIS", "FO", "NGL", "CRU", "BEN", "DER", "FRT", "DAT", "GAS", "UPS", "GEN", "ENT"];
const TRADING = ["BEN", "DER", "FRT", "GEN", "GAS", "DAT"];
const b = JSON.parse(fs.readFileSync(file, "utf8")), errs = [];
const want = path.basename(file, ".json");
if (b.id !== want) errs.push(`id "${b.id}" should be "${want}"`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(b.added || "")) errs.push("added must be YYYY-MM-DD");
if (!Array.isArray(b.items) || b.items.length !== 100) errs.push(`expected 100 items, got ${b.items && b.items.length}`);
// ids already used anywhere else in the game
const existing = new Set(execFileSync("node", [path.join(__dirname, "existing.js"), "--exclude", want], {stdio: ["ignore", "pipe", "ignore"]}).toString().split("\n").map(l => l.split(" | ")[0]).filter(Boolean));
const mine = new Set(), d = {1: 0, 2: 0, 3: 0}; let longest = 0, trading = 0;
(b.items || []).forEach((it, i) => {
  const at = `item ${i + 1} (${it && it[0]})`;
  if (!Array.isArray(it) || it.length < 8) return errs.push(`${at}: needs at least 8 elements`);
  const [id, cat, , , lv, q, opts, ex] = it;
  if (!/^y\d{9}$/.test(id)) errs.push(`${at}: id must be y + YYMMDD + 3 digits`);
  if (mine.has(id)) errs.push(`${at}: duplicate id in batch`); mine.add(id);
  if (existing.has(id)) errs.push(`${at}: id already used elsewhere`);
  if (!CATS.includes(cat)) errs.push(`${at}: unknown category ${cat}`);
  if (![1, 2, 3].includes(lv)) errs.push(`${at}: difficulty must be 1, 2 or 3`); else d[lv]++;
  if (typeof q !== "string" || !q.trim().endsWith("?")) errs.push(`${at}: question must end with "?"`);
  if (!Array.isArray(opts) || opts.length !== 4 || new Set(opts.map(o => String(o).trim().toLowerCase())).size !== 4) errs.push(`${at}: needs 4 distinct options`);
  else if (opts.every(o => String(opts[0]).length >= String(o).length)) longest++;
  if (typeof ex !== "string" || !ex.trim()) errs.push(`${at}: explanation missing`);
  if (TRADING.includes(cat)) trading++;
});
console.log(`difficulty 1/2/3: ${d[1]}/${d[2]}/${d[3]} (target about 25/50/25)`);
console.log(`correct answer is the longest option: ${longest} of ${(b.items || []).length} (keep under about half)`);
console.log(`items in trading-leaning categories: ${trading} (the 70% trading rule is judged by content, not category)`);
if (errs.length) { console.log("\nFAILED:\n" + errs.join("\n")); process.exit(1); }
console.log("OK");
