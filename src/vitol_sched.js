
// ---- Vitol build: schedule by category quota, fresh from Day 1 (replaces buildSchedule and setTopics above) ----
// Every question belongs to one of nine categories shaped around what the company trades. Each day's ten
// questions follow a fixed category quota and the organiser's difficulty pattern (MIXES). Rules that keep
// every day already played unchanged when the bank grows:
//   - a batch becomes eligible the day AFTER its "added" date, so replaying an earlier day never sees it;
//   - a question retired in skip.json is dropped only from its date onwards;
//   - quotas change only by adding a dated line to VT_QUOTAS; tags (docs/bank/tags.json) never change after Day 1.
const VT_CATS = {TRD: "Physical trading & contracts", MKT: "Benchmarks, derivatives & risk", SHP: "Shipping & operations",
  PRD: "Products & blending", CRF: "Crude & refining", GLP: "Gas, LNG & power", FIN: "Finance, credit & compliance",
  CTM: "Carbon, transition & metals", UHG: "Upstream, history & general"};
const VT_ORDER = ["TRD", "MKT", "SHP", "PRD", "CRF", "GLP", "FIN", "CTM", "UHG"];
// Questions per day by category: [[fromDate, [odd days (#1, #3, …), even days]], …]. Each day must total 10.
// Average per day: TRD 2, MKT 1.5, SHP 1.5, PRD 1.5, CRF 1, GLP 1, FIN 0.5, CTM 0.5, UHG 0.5.
// To change the mix later, ADD a line with a future London date. Never edit a line that is already in use.
const VT_QUOTAS = [
  ["0000-00-00", [{TRD: 2, MKT: 2, SHP: 1, PRD: 1, CRF: 1, GLP: 1, FIN: 1, UHG: 1}, {TRD: 2, MKT: 1, SHP: 2, PRD: 2, CRF: 1, GLP: 1, CTM: 1}]]
];
// Where a category borrows from when it has nothing left to serve.
const VT_BORROW = {TRD: ["FIN", "SHP", "MKT"], MKT: ["TRD", "FIN", "CRF"], SHP: ["TRD", "PRD", "CRF"], PRD: ["CRF", "SHP", "GLP"], CRF: ["PRD", "MKT", "SHP"],
  GLP: ["CTM", "PRD", "MKT"], FIN: ["TRD", "MKT", "SHP"], CTM: ["GLP", "PRD", "UHG"], UHG: ["CRF", "CTM", "GLP"]};
// Untagged questions (batches written in the old 14 codes, before Day 1): best-effort category.
const VT_FALL14 = {REF: "CRF", BLD: "PRD", DIS: "PRD", FO: "PRD", NGL: "PRD", CRU: "CRF", BEN: "MKT", DER: "MKT", FRT: "SHP", DAT: "MKT", GAS: "GLP", UPS: "UHG", GEN: "UHG", ENT: "CTM"};
const VT_FALL8 = {MKT: "MKT", REF: "PRD", UPS: "UHG", GAS: "GLP", SHP: "SHP", GEO: "UHG", ENT: "CTM", IND: "CRF"};
const VT_ACRO_MAX = 1;    // "What does X stand for?" questions per set
const VT_TOPIC_MIN = 7;   // days before a related subject may come round again when a category has nothing else
let VT_TAG = {}, VT_LOW = {}, VT_SEEN = {}, VT_RAW = {}, VT_ADDED = {};
const VT_PERMS = {};
VT_QUOTAS.forEach(q => q[1].forEach(day => { let n = 0; for (const c in day) { if (!VT_CATS[c]) throw new Error("VT_QUOTAS: unknown category " + c); n += day[c]; } if (n !== 10) throw new Error("VT_QUOTAS: a day must total 10 questions"); }));

// docs/bank/tags.json: {tags: {CAT: [ids]}, low: [ids], seen: [ids]}
function setTags(j){
  VT_TAG = {}; VT_LOW = {}; VT_SEEN = {};
  const t = (j && j.tags) || {};
  Object.keys(t).forEach(c => { if (VT_CATS[c] && Array.isArray(t[c])) t[c].forEach(id => { VT_TAG[id] = c; }); });
  ((j && j.low) || []).forEach(id => { VT_LOW[id] = true; });
  ((j && j.seen) || []).forEach(id => { VT_SEEN[id] = true; });
  SCHED.sig = "";
}
function vtCat(id){ const r = VT_RAW[id]; return VT_TAG[id] || (VT_CATS[r] ? r : VT_FALL14[r]) || VT_FALL8[QCAT[id]] || "UHG"; }
function vtLabel(id){ return VT_CATS[vtCat(id)]; }
function vtQuota(k){ let q = VT_QUOTAS[0][1]; VT_QUOTAS.forEach(x => { if (x[0] <= k) q = x[1]; }); return q[(dayNum(k) + 1) % 2]; }
// 0 = normal, 1 = low priority (unit engineering, US-domestic detail, site safety, pop culture), 2 = already played in the GitHub trial
function vtTier(id){ return VT_SEEN[id] ? 2 : VT_LOW[id] ? 1 : 0; }
function vtJit(s){ return mixh(s) / 4294967296; }
// All distinct orders of a difficulty pattern (3,150 for the standard mix), built once per pattern.
function vtPerms(pat){
  const key = pat.join("");
  if (VT_PERMS[key]) return VT_PERMS[key];
  const cnt = {}; pat.forEach(l => { cnt[l] = (cnt[l] || 0) + 1; });
  const lv = Object.keys(cnt).map(Number), out = [], cur = [];
  (function go(){ if (cur.length === pat.length) { out.push(cur.slice()); return; } lv.forEach(l => { if (cnt[l]) { cnt[l]--; cur.push(l); go(); cur.pop(); cnt[l]++; } }); })();
  return (VT_PERMS[key] = out);
}
// Give each category slot a difficulty so the day keeps its exact difficulty pattern while each category is drawn
// down in proportion to what it holds (a category with few easy questions rarely gets an easy slot).
function vtAssign(cats, pat, stock, k){
  const w = {}; cats.forEach(c => { if (!w[c]) { w[c] = {}; [0, 1, 2, 3].forEach(d => { const s = stock[c][d]; w[c][d] = [s > 0 ? Math.log(s + 1) + 0.6 * vtJit("vj|" + k + "|" + c + "|" + d) : -40, s > 1 ? Math.log(s) : -40]; }); } });
  let best = null, bs = -Infinity;
  vtPerms(pat).forEach(p => {
    let s = 0;
    for (let i = 0; i < p.length; i++) s += w[cats[i]][p[i]][i > 0 && cats[i - 1] === cats[i] && p[i - 1] === p[i] ? 1 : 0];
    if (s > bs + 1e-9) { bs = s; best = p; }
  });
  return best;
}
// Term weights for the topic check come from the bank as it stood before Day 1, so later batches can't reshuffle a set.
// Built only when a day actually has to be worked out (most days come ready-made from sets.json).
let VT_TOPIC_SRC = null;
function setTopics(qby, batches){ VT_TOPIC_SRC = [qby, batches]; TOPIC = null; SCHED.sig = ""; }
function vtTopics(){
  if (TOPIC || !VT_TOPIC_SRC) return;
  const qby = VT_TOPIC_SRC[0], batches = VT_TOPIC_SRC[1];
  const late = new Set(); (batches || []).forEach(b => { if (b.added >= LAUNCH) (b.items || []).forEach(it => late.add(it[0])); });
  const tok = {}, df = {}; let n = 0;
  Object.keys(qby).forEach(id => { tok[id] = ghTokens(qby[id]); if (!late.has(id)) { n++; tok[id].forEach(w => { df[w] = (df[w] || 0) + 1; }); } });
  const idf = w => Math.log(n / (df[w] || 1));
  const T = {};
  Object.keys(tok).forEach(id => {
    const v = {}; let s = 0; tok[id].forEach(w => { v[w] = idf(w); s += v[w] * v[w]; }); s = Math.sqrt(s) || 1;
    const anc = {}; tok[id].forEach(w => { v[w] /= s; if (!GH_GEN.has(w) && (df[w] || 1) <= 60) anc[w] = idf(w); });
    T[id] = {w: tok[id].filter(w => (df[w] || 1) <= 150), v, anc, acro: /stand for/i.test(String(qby[id][3] || ""))};
  });
  TOPIC = T;
}
// Retired questions: every dated entry in skip.json counts (the trial build ignored entries before its topic rule began).
function setSkips(list){ GH_SKIP = {}; (Array.isArray(list) ? list : []).forEach(x => { if (Array.isArray(x) && typeof x[0] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x[1] || "")) GH_SKIP[x[0]] = GH_SKIP[x[0]] && GH_SKIP[x[0]] < x[1] ? GH_SKIP[x[0]] : x[1]; }); SCHED.sig = ""; }
// Difficulty mix by date, from docs/bank/settings.json: {"mix": [["0000-00-00", "standard"], ["2027-06-01", "hard"]]}.
// It lives in the repo (not in the organiser dashboard) so the nightly job that publishes each day's set knows it.
function setSettings(j){ const m = (j && Array.isArray(j.mix) ? j.mix : []).filter(x => Array.isArray(x) && typeof x[0] === "string" && MIXES[x[1]]); setMixHistory(m.length ? m : [["0000-00-00", "standard"]]); const t = todayKey(); setMix(mixOn(t < LAUNCH ? LAUNCH : t)); }
// Sets already published (docs/bank/sets.json, written each evening by tools/publish-sets.js): {"sets": {"YYYY-MM-DD": [10 ids]}}.
// A published day is served exactly as recorded, so everyone gets the same ten questions whatever their browser has
// cached, the page has almost nothing to work out, and a day can never change once it has been played.
let VT_SETS = {};
function setSets(j){ VT_SETS = {}; const s = (j && j.sets) || {}; Object.keys(s).forEach(k => { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(s[k]) && s[k].length === 10) VT_SETS[k] = s[k].slice(); }); SCHED.sig = ""; }
// A batch is first used two days after its "added" date: the evening job has by then published the next day's set
// with the batch in view, however late in the day the batch was pushed.
function vtOpenOn(id, k){ const a = VT_ADDED[id]; return !(a && a >= addDays(k, -1)) && !(GH_SKIP[id] && k >= GH_SKIP[id]); }

function buildSchedule(P, upto){
  const served = new Set(); Object.keys(OVERRIDES).forEach(k => { const o = OVERRIDES[k]; if (o && Array.isArray(o.ids)) o.ids.forEach(id => served.add(id)); });
  Object.keys(VT_SETS).forEach(k => VT_SETS[k].forEach(id => served.add(id)));
  const days = {}, order = {0: [0, 3, 2, 1], 1: [1, 2, 3], 2: [2, 3, 1], 3: [3, 2, 1]};
  let cell = null;
  // cell[category][difficulty][tier] = ids in serving order: the bank as it stood before Day 1 is one well-mixed pool,
  // later batches follow in the order they were added.
  const prepare = () => {
    vtTopics();
    cell = {}; VT_ORDER.forEach(c => { cell[c] = {}; [0, 1, 2, 3].forEach(d => { cell[c][d] = [[], [], []]; }); });
    [0, 1, 2, 3].forEach(d => (P[d] || []).forEach(id => { cell[vtCat(id)][d][vtTier(id)].push(id); }));
    const ep = id => { const a = VT_ADDED[id]; return a && a >= LAUNCH ? a : ""; };
    VT_ORDER.forEach(c => [0, 1, 2, 3].forEach(d => cell[c][d].forEach(L => L.sort((a, b) => { const x = ep(a), y = ep(b); return x < y ? -1 : x > y ? 1 : (mixh("vt|" + a) - mixh("vt|" + b)) || (a < b ? -1 : 1); }))));
  };
  for (let k = LAUNCH; k <= upto; k = addDays(k, 1)) {
    const o = OVERRIDES[k];
    if (o && Array.isArray(o.ids) && o.ids.length === 10) { days[k] = o.ids.slice(); continue; }
    if (VT_SETS[k]) { days[k] = VT_SETS[k].slice(); continue; }
    if (!cell) prepare();
    const open = id => !served.has(id) && vtOpenOn(id, k);
    const pat = MIXES[mixOn(k)], quota = vtQuota(k);
    const cats = []; VT_ORDER.forEach(c => { for (let i = 0; i < (quota[c] || 0); i++) cats.push(c); });
    const stock = {}; cats.forEach(c => { if (!stock[c]) { stock[c] = {}; [0, 1, 2, 3].forEach(d => { const L = cell[c][d], n = t => L[t].reduce((s, id) => s + (open(id) ? 1 : 0), 0); stock[c][d] = n(0) + 0.3 * n(1) + 0.05 * n(2); }); } });
    const lv = vtAssign(cats, pat, stock, k);
    // Subjects met recently: nothing related within three weeks if possible, and never within one week
    // unless the only alternative is repeating a question.
    const recent = n => { const from = addDays(k, -n), rec = []; Object.keys(days).forEach(d => { if (d >= from && d < k) days[d].forEach(x => rec.push(x)); }); return ghIndex(rec); };
    const ix21 = TOPIC ? recent(GH_TOPIC_WIN) : null, ix7 = TOPIC ? recent(VT_TOPIC_MIN) : null;
    let acro = 0;
    const picks = [], taken = id => picks.indexOf(id) >= 0;
    const base = id => open(id) && !taken(id) && !(TOPIC && TOPIC[id] && TOPIC[id].acro && acro >= VT_ACRO_MAX);
    const far = id => base(id) && !(TOPIC && ghClash(id, ix21)), week = id => base(id) && !(TOPIC && ghClash(id, ix7));
    const loose = id => open(id) && !taken(id);
    const scan = (cs, ds, tiers, ok) => { for (const c of cs) for (const t of tiers) for (const d of ds) { const L = cell[c][d][t]; for (let i = 0; i < L.length; i++) if (ok(L[i])) return L[i]; } return null; };
    cats.forEach((c, i) => {
      const d = [lv[i]], ds = order[lv[i]].slice(1), others = VT_BORROW[c].concat(VT_ORDER.filter(x => x !== c && VT_BORROW[c].indexOf(x) < 0)), all = [c].concat(others);
      const pick =
        scan([c], d, [0, 1], far) ||          // own category at the slot's level: normal, then low priority
        scan([c], d, [0, 1], week) ||         //   … a related subject is allowed once a week has passed
        scan([c], ds, [0, 1], far) ||         // own category at another level
        scan([c], ds, [0, 1], week) ||
        scan(others, d, [0, 1], far) ||       // a neighbouring category, then any category
        scan(others, ds, [0, 1], far) ||
        scan(others, d.concat(ds), [0, 1], week) ||
        scan(all, d.concat(ds), [2], far) ||  // questions the GitHub trial already played come last
        scan(all, d.concat(ds), [2], week) ||
        scan(all, [0, 1, 2, 3], [0, 1, 2], loose) ||   // nothing unrelated left: ignore subjects rather than repeat a question
        (() => {                              // everything used: the least recently scheduled
          const old = new Set(Object.keys(days).slice(-60).flatMap(x => days[x]));
          const L = (P[lv[i]] && P[lv[i]].length ? P[lv[i]] : P[3]) || [];
          return L.find(id => !old.has(id) && !taken(id)) || L.find(id => !taken(id));
        })();
      picks.push(pick); served.add(pick);
      if (TOPIC && TOPIC[pick]) { if (TOPIC[pick].acro) acro++; TOPIC[pick].w.forEach(w => { (ix21[w] = ix21[w] || []).push(pick); (ix7[w] = ix7[w] || []).push(pick); }); }
    });
    // play order follows the difficulty pattern (easier first); within a level the order is shuffled by date
    const r = rng(hash("vo|" + k)), by = {}; shuffle(cats.map((c, i) => i), r).forEach(i => { (by[lv[i]] = by[lv[i]] || []).push(picks[i]); });
    days[k] = pat.map(l => by[l].shift());
  }
  return days;
}
// Build only as far as asked: a player needs today's set (normally published already); the organiser tools look further ahead.
function defaultIds(DB, key, P) {
  P = P || pools(DB);
  if (key < LAUNCH) key = LAUNCH;
  const sig = [P[0].length, P[1].length, P[2].length, P[3].length, P[1][0], P[2][0], JSON.stringify(MIXHIST), Object.keys(OVERRIDES).sort().map(k => k + (OVERRIDES[k] && OVERRIDES[k].ids || []).join(",")).join(";")].join("|");
  if (SCHED.sig !== sig || SCHED.upto < key) {
    const upto = SCHED.sig === sig && SCHED.upto >= LAUNCH ? addDays(key, 30) : key;
    SCHED.days = buildSchedule(P, upto); SCHED.upto = upto; SCHED.sig = sig;
  }
  return SCHED.days[key].slice();
}
// Category counts for one day's set (for the audit and the preview).
function vtDayCats(ids){ const n = {}; (ids || []).forEach(id => { const c = vtCat(id); n[c] = (n[c] || 0) + 1; }); return n; }
