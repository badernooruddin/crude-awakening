
// ---- Trial: topic-aware scheduling (from GH_TOPIC_FROM) ----
// Players saw the same facts on nearby days (VLCC twice in four days, Murban three times in a week) because the
// built-in daily questions and the Crack Spread bank cover the same ground under different ids. From GH_TOPIC_FROM
// the scheduler skips any question that shares a distinctive topic with one served in the last GH_TOPIC_WIN days or
// already in the set, and keeps "What does X stand for?" questions to two per set. Days before GH_TOPIC_FROM replay
// exactly as before. Term weights come from a frozen snapshot of the bank (GH_TOPIC_DF_UPTO) so the nightly top-up
// can't reshuffle today's set.
const GH_TOPIC_FROM = "2026-11-30", GH_TOPIC_WIN = 21, GH_TOPIC_DF_UPTO = "2026-11-29", GH_ACRO_MAX = 2;
const GH_GEN = new Set(("data measure standard under can many light heavy between has much low long month after maximum run more option these such not out make day lower large number state set time average have new limit against share must if over start com major test call typical carry happen minimum range above fall volume form position short size other group no near you since became show part commonly three kind keep total below added stop type lead small while base need take without their raise rise level refer may close flat gap moving load space scale change hold early tend so plus like extra based existing deep zero highest annual designed m b t d c en co al ratio period line risk quality physical delivered delivery buy sell buying selling sold buyer seller trade trading traded trader pays daily weekly monthly basi rate cost value high higher lighter medium mass kg tonne bbl million produced producing produc produce production processing proces operation stand mainly mean year made roughly about point pric price product company country unit us did up before well world natural approximate fully loaded very").split(" "));
const GH_STOP = new Set("the a an of to in and or is which what for on by at as with from its it that this be are was were how does do most per one two who when where why than into used use called name known typically usually main largest first most often best describes refers term s".split(" "));
let TOPIC = null;
// Questions retired from a given day on (docs/bank/skip.json, kept by the nightly repeat audit): [[id, fromDate, reason], ...].
// Only days from fromDate are affected, so sets already played never change.
let GH_SKIP = {};
function setSkips(list){ GH_SKIP = {}; (Array.isArray(list) ? list : []).forEach(x => { if (Array.isArray(x) && typeof x[0] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x[1] || "") && x[1] >= GH_TOPIC_FROM) GH_SKIP[x[0]] = GH_SKIP[x[0]] && GH_SKIP[x[0]] < x[1] ? GH_SKIP[x[0]] : x[1]; }); SCHED.sig = ""; }
function ghTokens(q){
  const t = (String(q[3] || "") + " " + String((q[4] || [])[0] || "")).toLowerCase().split(/[\s\/\-–(),.?:;'"’]+/)
    .map(w => w.replace(/₂/g, "2").replace(/[^a-z0-9]/g, "")).filter(w => w && !GH_STOP.has(w) && !/^\d+$/.test(w))
    .map(w => w.length > 4 ? w.replace(/(ies|es|s)$/, "") : w);
  return Array.from(new Set(t));
}
// qby: id -> daily question; batches: [{added, items}] as passed to pools()
function setTopics(qby, batches){
  const late = new Set(); (batches || []).forEach(b => { if (b.added > GH_TOPIC_DF_UPTO) (b.items || []).forEach(it => late.add(it[0])); });
  const tok = {}, df = {}; let n = 0;
  Object.keys(qby).forEach(id => { tok[id] = ghTokens(qby[id]); if (!late.has(id)) { n++; tok[id].forEach(w => { df[w] = (df[w] || 0) + 1; }); } });
  const idf = w => Math.log(n / (df[w] || 1));
  const T = {};
  Object.keys(tok).forEach(id => {
    const v = {}; let s = 0; tok[id].forEach(w => { v[w] = idf(w); s += v[w] * v[w]; }); s = Math.sqrt(s) || 1;
    const anc = {}; tok[id].forEach(w => { v[w] /= s; if (!GH_GEN.has(w) && (df[w] || 1) <= 60) anc[w] = idf(w); });
    T[id] = {w: tok[id].filter(w => (df[w] || 1) <= 150), v, anc, acro: /stand for/i.test(String(qby[id][3] || ""))};
  });
  TOPIC = T; SCHED.sig = "";
}
// Index of recently served questions: token -> ids
function ghIndex(ids){ const ix = {}; ids.forEach(id => { const t = TOPIC && TOPIC[id]; if (t) t.w.forEach(w => { (ix[w] = ix[w] || []).push(id); }); }); return ix; }
function ghClash(id, ix){
  const t = TOPIC && TOPIC[id]; if (!t) return false;
  const acc = {};
  for (const w of t.w) { const L = ix[w]; if (!L) continue;
    for (const r of L) { if (r === id) continue; const a = acc[r] || (acc[r] = [0, 0]); const R = TOPIC[r];
      if (t.anc[w] && R.anc[w]) a[0] += t.anc[w]; a[1] += t.v[w] * R.v[w];
      if (a[0] >= 5 || a[1] >= 0.35) return true; } }
  return false;
}
function buildSchedule(P, upto){
  const served = new Set(); Object.keys(OVERRIDES).forEach(k => { const o = OVERRIDES[k]; if (o && Array.isArray(o.ids)) o.ids.forEach(id => served.add(id)); });
  const days = {};
  for (let k = LAUNCH; k <= upto; k = addDays(k, 1)) {
    const o = OVERRIDES[k];
    if (o && Array.isArray(o.ids) && o.ids.length === 10) { days[k] = o.ids.slice(); continue; }
    const ids = [], cats = {}, on = !!TOPIC && k >= GH_TOPIC_FROM;
    let ix = null, acro = 0;
    if (on) { const from = addDays(k, -GH_TOPIC_WIN), rec = []; Object.keys(days).forEach(d => { if (d >= from) days[d].forEach(x => rec.push(x)); }); ix = ghIndex(rec); }
    const fits = id => !on || (!(GH_SKIP[id] && k >= GH_SKIP[id]) && !(TOPIC[id] && TOPIC[id].acro && acro >= GH_ACRO_MAX) && !ghClash(id, ix));
    MIXES[mixOn(k)].forEach(lv => {
      const order = {0: [0, 3, 2, 1], 1: [1, 2, 3, 0], 2: [2, 3, 1, 0], 3: [3, 2, 1, 0]}[lv];
      let pick = null;
      for (const l of order) {
        const L = P[l] || []; let first = null, look = 0;
        for (let i = 0; i < L.length && look < (on ? 80 : 25); i++) {
          const id = L[i]; if (served.has(id) || ids.includes(id)) continue;
          if (!fits(id)) continue;
          look++; if (first === null) first = id;
          if (!cats[QCAT[id]]) { pick = id; break; }
        }
        pick = pick || first; if (pick) break;
      }
      if (!pick && on) { // nothing unrelated left: ignore topics rather than repeat a question
        for (const l of order) { pick = (P[l] || []).find(id => !served.has(id) && !ids.includes(id) && !(GH_SKIP[id] && k >= GH_SKIP[id])); if (pick) break; }
      }
      if (!pick) {
        const L = P[lv] && P[lv].length ? P[lv] : P[3];
        const recent = new Set(Object.keys(days).slice(-60).flatMap(d => days[d]));
        pick = L.find(id => !recent.has(id) && !ids.includes(id)) || L.find(id => !ids.includes(id));
      }
      ids.push(pick); served.add(pick); cats[QCAT[pick]] = (cats[QCAT[pick]] || 0) + 1;
      if (on) { if (TOPIC[pick] && TOPIC[pick].acro) acro++; TOPIC[pick] && TOPIC[pick].w.forEach(w => { (ix[w] = ix[w] || []).push(pick); }); }
    });
    days[k] = ids;
  }
  return days;
}
