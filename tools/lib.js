// Shared by the tools: load the game's own scheduling code from docs/index.html plus the bank files,
// so every tool builds each day's set exactly as the live page does.
//   const g = require("./lib").load({launch: "2027-01-04", mix: "standard", sets: {sets: {}}});
//   g.days(from, to) -> {date: [10 ids]} · g.q(id) -> [id, difficulty, _, question, options, explanation]
const fs = require("fs"), vm = require("vm"), path = require("path");
const ROOT = path.resolve(__dirname, ".."), BANK = path.join(ROOT, "docs/bank");
exports.ROOT = ROOT; exports.BANK = BANK;
exports.load = function(opt){
  opt = opt || {};
  const html = fs.readFileSync(path.join(ROOT, "docs/index.html"), "utf8");
  const core = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes("function buildSchedule"));
  const ctx = {console}; vm.createContext(ctx);
  vm.runInContext(core.replace(/^const /mg, "var ").replace(/^let /mg, "var "), ctx);
  if (process.env.CA_TODAY) ctx.todayKey = () => process.env.CA_TODAY;   // tests only: pretend it is this London date
  // Day 1 is baked into the page (src/launch.txt). While it is still TBD, tools need a date to simulate with.
  ctx.LAUNCH_SET = ctx.LAUNCH < "2099";
  if (opt.launch) ctx.LAUNCH = opt.launch;
  else if (!ctx.LAUNCH_SET) ctx.LAUNCH = ctx.addDays(ctx.todayKey(), 1);
  const read = f => JSON.parse(fs.readFileSync(path.join(BANK, f), "utf8"));
  ctx.FILES = (opt.files || read("index.json").batches).map(f => typeof f === "string" ? read(f) : f);
  ctx.SKIP = opt.skip || read("skip.json").skip || [];
  ctx.TAGS = opt.tags || read("tags.json");
  ctx.SETS = opt.sets || read("sets.json");            // pass {sets: {}} to work every day out afresh
  ctx.SETTINGS = opt.mix ? {mix: [["0000-00-00", opt.mix]]} : read("settings.json");
  vm.runInContext(`setSkips(SKIP); setTags(TAGS); setSets(SETS); var DB = buildDailyBank(BANK);
var okIt = it => Array.isArray(it) && typeof it[0] === "string" && typeof it[5] === "string" && Array.isArray(it[6]) && it[6].length === 4 && [0,1,2,3].includes(it[4]);
var LIST = [BATCH1, BATCH2].concat(FILES).map(b => ({id: b.id, added: b.added, items: (b.items || []).filter(okIt).map(batchToDaily)}));
var QBY = {}; DB.forEach(x => QBY[x[0]] = x); LIST.forEach(b => b.items.forEach(x => { if (x[1] >= 0 && !QBY[x[0]]) QBY[x[0]] = x; }));
var P = pools(DB, LIST); setTopics(QBY, LIST); setSettings(SETTINGS);`, ctx);
  // Organiser set swaps live in the score store, not in the repo; the tools assume none.
  ctx.days = (from, to) => { const out = {}; for (let k = from < ctx.LAUNCH ? ctx.LAUNCH : from; k <= to; k = ctx.addDays(k, 1)) out[k] = ctx.defaultIds(ctx.DB, k, ctx.P); return out; };
  ctx.q = id => ctx.QBY[id] || [id, "?", "?", "(missing)", ["?"], ""];
  return ctx;
};
