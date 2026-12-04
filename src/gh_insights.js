
  // ---- Organiser dashboard: player analysis (Insights tab + one Player tab per person) ----
  // Every answer is stored on the player doc: days[YYYY-MM-DD] = {ids: [10 question ids], a: [{ok, ms, c}], sc, n, done, st, fin}.
  // Comparisons are like-for-like: a player's % on a category is set against everyone else's % on the SAME questions.
  const SUBJECTS = [
    ["Brent", /\bbrent\b|\bdated\b|\bforties\b|\bbfoet\b|\bwti midland\b/i],
    ["WTI & US crude", /\bwti\b|cushing|\bnymex\b|permian|\bpadd\b|\bllS\b|\bmars\b/i],
    ["Dubai, Oman & Murban", /\bdubai\b|\boman\b|murban|\bifad\b|\bdme\b|\bgme\b/i],
    ["OPEC+", /\bopec\b/i],
    ["Gulf & GCC", /saudi|aramco|adnoc|qatar|kuwait|bahrain|bapco|\buae\b|abu dhabi|\biraq|\biran|\boman\b|ras tanura|ras laffan|basra|kirkuk/i],
    ["LNG & gas", /\blng\b|natural gas|\bjkm\b|\bttf\b|henry hub|\bnbp\b|mmbtu|regas|liquefaction|methane/i],
    ["Gasoline & blending", /gasoline|petrol|octane|\bron\b|\bmon\b|\brbob\b|\brvp\b|ethanol|\ben 228\b|blendstock|alkylate|reformate|\bmtbe\b/i],
    ["Diesel & jet", /diesel|gasoil|jet|kerosene|\ben 590\b|cetane|cloud point|\bsaf\b|\bhvo\b|ulsd/i],
    ["Fuel oil & bunkers", /fuel oil|bunker|\bhsfo\b|\bvlsfo\b|\bmgo\b|\bimo 2020\b|scrubber|iso 8217|cst\b|marpol/i],
    ["Naphtha, LPG & petchems", /naphtha|\blpg\b|propane|butane|ethane|ethylene|propylene|cracker|petrochem|aromatic|benzene|\bpdh\b|olefin/i],
    ["Crude quality", /api gravity|\bapi\b.*(gravity|°)|sulphur|sour|sweet|\btan\b|assay|viscosity|pour point|heavy crude|light crude/i],
    ["Refinery units", /refiner|\bfcc\b|hydrocrack|coker|coking|reformer|alkylation|distillation|vacuum|hydrotreat|visbreak|nelson|claus|crack(ing)? spread|\bcdu\b|\bsru\b/i],
    ["Tankers & freight", /tanker|\bvlcc\b|suezmax|aframax|panamax|worldscale|charter|demurrage|laytime|freight|\bdwt\b|bill of lading|\bfob\b|\bcif\b|\bdes\b/i],
    ["Futures & derivatives", /futures|option|\bswap|contango|backwardation|hedg|delta|expiry|\befp\b|\bdfl\b|\bcfd\b|basis|margin/i],
    ["Data & agencies", /\beia\b|\biea\b|jodi|rig count|inventor|\bstocks?\b|platts|argus|\bstep\b|\bomr\b|\bmomr\b|\bsteo\b|\bpsm\b|baker hughes/i],
    ["Upstream", /\bwell\b|drill|reservoir|shale|fracking|frack|\bspud|offshore|onshore|\bfield\b|\beor\b|water cut|bubble point|upstream|condensate/i],
    ["Chokepoints & pipelines", /hormuz|suez|bab el|malacca|bosporus|panama|pipeline|cape of good hope|strait/i],
    ["Energy transition", /hydrogen|carbon|\bccs\b|\bccus\b|emission|\bets\b|cbam|renewable|solar|wind|electric|\bev\b|ammonia|cop\d|net zero|biofuel|biodiesel/i],
    ["History & companies", /\bin which year\b|founded|seven sisters|\bshell\b|\bbp\b|exxon|chevron|totalenergies|vitol|trafigura|glencore|gunvor/i]
  ];
  const LVLN = {1: "Easy", 2: "Medium", 3: "Hard", 0: "Expert"};
  async function qmeta(){
    if (ADM.qmeta) return ADM.qmeta;
    const m = {}, put = q => { if (q && q[0] && !m[q[0]]) { const text = String(q[3] || ""), ans = String((q[4] || [])[0] || ""); m[q[0]] = {t: text, ans, d: q[1], cat: q[2], subj: SUBJECTS.filter(s => s[1].test(text + " " + ans)).map(s => s[0])}; } };
    try { buildDailyBank(BANK).forEach(put); } catch (e) {}
    const items = it => { try { put(batchToDaily(it)); } catch (e) {} };
    try { [BATCH1, BATCH2].forEach(b => (b.items || []).forEach(items)); } catch (e) {}
    try { (await repoBank()).forEach(b => b.items.forEach(items)); } catch (e) {}
    try { const s = await fs.collection("bank").get(); s.docs.forEach(d => ((d.data() || {}).items || []).forEach(items)); } catch (e) {}
    return (ADM.qmeta = m);
  }
  const catName = c => (typeof DCATS === "object" && DCATS[c]) || c || "Other";
  // Flatten every answer: {pid, day, id, ok, ms, to (timed out), j (position)}
  function answers(){
    const out = [];
    ADM.players.forEach(p => Object.keys(p.days || {}).forEach(day => { const r = p.days[day]; if (!r || !Array.isArray(r.ids)) return;
      (r.a || []).forEach((a, j) => { const id = r.ids[j]; if (id && a) out.push({pid: p.id, day, id, ok: !!a.ok, ms: a.ms || 0, to: a.c < 0, j}); }); }));
    return out;
  }
  const ratio = (a, b) => (b ? a / b : null);
  const pc = v => (v == null ? "–" : Math.round(100 * v) + "%");
  // two bars: player (orange) and everyone else on the same questions (grey)
  const duo = (me, them) => '<div style="min-width:110px">' +
    '<div style="height:7px;border-radius:4px;background:var(--panel2);overflow:hidden"><div style="height:100%;width:' + Math.round(100 * (me || 0)) + '%;background:var(--sun)"></div></div>' +
    '<div style="height:5px;margin-top:2px;border-radius:4px;background:var(--panel2);overflow:hidden"><div style="height:100%;width:' + Math.round(100 * (them || 0)) + '%;background:var(--dim)"></div></div></div>';
  const edge = (me, them) => { if (me == null || them == null) return "–"; const e = Math.round(100 * (me - them));
    return '<b style="color:' + (e >= 5 ? "var(--green)" : e <= -5 ? "var(--red)" : "var(--mute)") + '">' + (e > 0 ? "+" : e < 0 ? "−" : "") + Math.abs(e) + '</b>'; };
  const legend = '<p class="note" style="margin:2px 0 6px"><span style="display:inline-block;width:10px;height:7px;background:var(--sun);border-radius:2px"></span> this player &nbsp; <span style="display:inline-block;width:10px;height:5px;background:var(--dim);border-radius:2px"></span> everyone else on the same questions. Edge in points.</p>';
  // Per-question results for everyone except pid
  function othersBy(all, pid){ const q = {}; all.forEach(x => { if (x.pid === pid) return; const s = q[x.id] = q[x.id] || {n: 0, ok: 0}; s.n++; if (x.ok) s.ok++; }); return q; }
  // Group a player's answers by key(s) and compare with others on the same questions
  function compare(mine, others, keysOf){
    const g = {};
    mine.forEach(x => { const o = others[x.id]; keysOf(x).forEach(k => { const s = g[k] = g[k] || {n: 0, ok: 0, on: 0, ook: 0}; s.n++; if (x.ok) s.ok++; if (o) { s.on += o.n; s.ook += o.ok; } }); });
    return Object.keys(g).map(k => ({k, n: g[k].n, me: ratio(g[k].ok, g[k].n), them: ratio(g[k].ook, g[k].on)}));
  }
  // Was this question's topic seen by the player on an earlier day? (uses the scheduler's topic index)
  function repeatInfo(mine, M){
    const byDay = {}; mine.forEach(x => (byDay[x.day] = byDay[x.day] || []).push(x));
    const days = Object.keys(byDay).sort(), rep = [], seen = [];
    days.forEach(d => {
      const ix = typeof ghIndex === "function" && seen.length ? ghIndex(seen.map(s => s.id)) : null;
      byDay[d].forEach(x => {
        let prev = null;
        if (ix && typeof ghClash === "function" && ghClash(x.id, ix)) {
          // the earlier question it echoes: same subject and close in wording/topic
          const subj = (M[x.id] || {}).subj || [];
          prev = seen.slice().reverse().find(s => ((M[s.id] || {}).subj || []).some(t => subj.includes(t)) && ghClash(x.id, ghIndex([s.id]))) || null;
        }
        rep.push(Object.assign({}, x, {prev}));
      });
      byDay[d].forEach(x => seen.push(x));
    });
    return rep;
  }
  function dayRanks(){
    const r = {}; // day -> sorted scores of finishers
    ADM.players.forEach(p => Object.keys(p.days || {}).forEach(d => { const x = p.days[d]; if (x && x.done) (r[d] = r[d] || []).push({pid: p.id, sc: x.sc || 0, n: x.n || 0}); }));
    Object.values(r).forEach(L => L.sort((a, b) => b.sc - a.sc));
    return r;
  }
  const hourLabel = h => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.toLocaleTimeString([], {hour: "numeric"}); };

  async function viewPlayer(){
    const M = await qmeta(), P = ADM.players.slice().sort((a, b) => a.name.localeCompare(b.name));
    if (!ADM.pid || !P.some(p => p.id === ADM.pid)) ADM.pid = (P.slice().sort((a, b) => (daysOf(b).filter(d => b.days[d].done).length - daysOf(a).filter(d => a.days[d].done).length))[0] || {}).id;
    const p = P.find(x => x.id === ADM.pid);
    let h = '<select class="in" id="adm-pick" style="margin-bottom:10px">' + P.map(x => '<option value="' + esc(x.id) + '"' + (x.id === ADM.pid ? " selected" : "") + '>' + esc(x.name) + (x.dept ? " · " + esc(x.dept) : "") + '</option>').join("") + '</select>';
    if (!p) return h + '<p class="note">No players yet.</p>';
    const all = answers(), mine = all.filter(x => x.pid === p.id), others = othersBy(all, p.id);
    const done = daysOf(p).filter(d => p.days[d].done), started = daysOf(p);
    if (!mine.length) return h + '<p class="note">' + esc(p.name) + ' hasn\'t answered any questions yet.</p>';
    // headline numbers
    const ranks = dayRanks(), pctiles = done.map(d => { const L = ranks[d] || []; const i = L.findIndex(x => x.pid === p.id); return L.length > 1 ? 1 - i / (L.length - 1) : null; }).filter(v => v != null);
    const avgN = done.length ? done.reduce((s, d) => s + (p.days[d].n || 0), 0) / done.length : 0;
    const best = done.slice().sort((a, b) => (p.days[b].sc || 0) - (p.days[a].sc || 0))[0];
    const okMs = mine.filter(x => x.ok && !x.to), avgMs = okMs.length ? okMs.reduce((s, x) => s + x.ms, 0) / okMs.length : 0;
    const sameQ = mine.filter(x => others[x.id]), meOk = ratio(sameQ.filter(x => x.ok).length, sameQ.length), themOk = ratio(sameQ.reduce((s, x) => s + others[x.id].ok, 0), sameQ.reduce((s, x) => s + others[x.id].n, 0));
    const beat = done.filter(d => { const L = (ranks[d] || []).filter(x => x.pid !== p.id); return L.length && (p.days[d].sc || 0) > L.reduce((s, x) => s + x.sc, 0) / L.length; }).length;
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap">' + kpi(done.length + (started.length > done.length ? ' <span class="note">(+' + (started.length - done.length) + ' unfinished)</span>' : ''), "days played") +
      kpi(avgN.toFixed(1) + "/10", "average correct") + kpi(pc(meOk) + ' <span class="note">v ' + pc(themOk) + '</span>', "right v everyone on the same questions") +
      kpi(pctiles.length ? "Top " + Math.max(1, Math.round(100 * (1 - pctiles.reduce((a, b) => a + b, 0) / pctiles.length))) + "%" : "–", "typical daily finish") +
      kpi(done.length ? beat + "/" + done.length : "–", "days above the day's average") + kpi(avgMs ? (avgMs / 1000).toFixed(1) + "s" : "–", "to answer when right") +
      kpi(best ? fmt(p.days[best].sc || 0) : "–", "best day" + (best ? " · " + best.slice(5) : "")) + kpi(strk(p) ? "🔥" + strk(p) : "–", "current streak") + '</div>';
    // history: correct per day v the day's average
    const hist = []; if (started.length) for (let d = started[0]; d <= TODAY(); d = back(d, -1)) hist.push(d);
    const avgDay = d => { const L = (ranks[d] || []).filter(x => x.pid !== p.id); return L.length ? L.reduce((s, x) => s + x.n, 0) / L.length : null; };
    h += '<p class="note" style="margin:14px 0 4px"><b>History</b>: correct answers each day (orange); the line is everyone else\'s average that day.</p><div style="display:flex;align-items:flex-end;gap:3px;height:84px;position:relative">' +
      hist.slice(-30).map(d => { const x = p.days[d], n = x && x.done ? x.n || 0 : null, av = avgDay(d);
        return '<div title="' + d + (n == null ? ": not played" : ": " + n + "/10, " + fmt(x.sc || 0) + " pts") + (av != null ? " · avg " + av.toFixed(1) : "") + '" style="flex:1;height:100%;position:relative;display:flex;flex-direction:column;justify-content:flex-end;align-items:center">' +
          '<span style="font-size:10px;opacity:.7">' + (n == null ? "·" : n) + '</span><div style="width:100%;height:' + (n == null ? 0 : Math.max(2, 6 * n)) + 'px;background:var(--sun);border-radius:3px 3px 0 0;opacity:' + (n == null ? 0 : .85) + '"></div>' +
          (av != null ? '<div style="position:absolute;left:0;right:0;bottom:' + (6 * av) + 'px;border-top:2px solid var(--ink);opacity:.55"></div>' : '') + '</div>'; }).join("") +
      '</div><div style="display:flex;justify-content:space-between" class="note"><span>' + (hist.slice(-30)[0] || "").slice(5) + '</span><span>today</span></div>';
    // trend
    if (done.length >= 4) { const half = Math.floor(done.length / 2), a1 = done.slice(0, half), a2 = done.slice(-half), av = L => L.reduce((s, d) => s + (p.days[d].n || 0), 0) / L.length, dlt = av(a2) - av(a1);
      h += '<p class="note" style="margin:6px 0 0">Trend: ' + (Math.abs(dlt) < 0.5 ? "steady" : dlt > 0 ? "improving" : "slipping") + ' (' + av(a1).toFixed(1) + ' → ' + av(a2).toFixed(1) + ' correct, first ' + half + ' days v last ' + half + ').</p>'; }
    // strengths & weaknesses by category, difficulty, subject
    const cats = compare(mine, others, x => [catName((M[x.id] || {}).cat || (typeof QCAT === "object" ? QCAT[x.id] : ""))]).filter(r => r.n >= 2).sort((a, b) => (b.me - (b.them || 0)) - (a.me - (a.them || 0)));
    const lv = compare(mine, others, x => [LVLN[(M[x.id] || {}).d] || "?"]).sort((a, b) => ["Easy", "Medium", "Hard", "Expert"].indexOf(a.k) - ["Easy", "Medium", "Hard", "Expert"].indexOf(b.k));
    const subj = compare(mine, others, x => (M[x.id] || {}).subj || []).filter(r => r.n >= 3).sort((a, b) => (b.me - (b.them || 0)) - (a.me - (a.them || 0)));
    const strong = subj.filter(r => r.me >= 0.6 && (r.them == null || r.me - r.them >= 0.05)).slice(0, 3), weak = subj.slice().reverse().filter(r => r.me <= 0.6 && (r.them == null || r.them - r.me >= 0.05)).slice(0, 3);
    h += '<p class="note" style="margin:14px 0 4px"><b>Where ' + esc(p.name) + ' is strong and weak</b></p>' +
      '<div class="card" style="margin:0 0 8px;padding:10px"><div style="font-size:14px"><b>Strong:</b> ' + (strong.length ? strong.map(r => esc(r.k) + ' (' + pc(r.me) + ')').join(", ") : '<span class="note">not enough answers to say yet</span>') + '</div>' +
      '<div style="font-size:14px;margin-top:4px"><b>Brush up on:</b> ' + (weak.length ? weak.map(r => esc(r.k) + ' (' + pc(r.me) + ')').join(", ") : '<span class="note">nothing clear yet</span>') + '</div></div>' + legend;
    const row = r => [esc(r.k), r.n, pc(r.me), duo(r.me, r.them), edge(r.me, r.them)];
    h += tbl(["Category", "Qs", "Right", "", "Edge"], cats.map(row));
    h += '<p class="note" style="margin:10px 0 4px"><b>By difficulty</b></p>' + tbl(["Level", "Qs", "Right", "", "Edge"], lv.map(row));
    if (subj.length) h += '<p class="note" style="margin:10px 0 4px"><b>By subject</b> (3+ questions)</p>' + tbl(["Subject", "Qs", "Right", "", "Edge"], subj.map(row));
    // repeats: topics they had seen before
    const rep = repeatInfo(mine, M), rp = rep.filter(x => x.prev), fresh = rep.filter(x => !x.prev);
    h += '<p class="note" style="margin:14px 0 4px"><b>Repeat topics</b>: questions on a subject ' + esc(p.name) + ' had already met on an earlier day.</p>';
    if (!rp.length) h += '<p class="note">None yet.</p>';
    else {
      const learned = rp.filter(x => x.ok && x.prev && !x.prev.ok).length, forgot = rp.filter(x => !x.ok && x.prev && !x.prev.ok).length;
      h += '<p style="font-size:14px;margin:0 0 6px">' + rp.length + ' repeat-topic questions: <b>' + pc(ratio(rp.filter(x => x.ok).length, rp.length)) + '</b> right, v ' + pc(ratio(fresh.filter(x => x.ok).length, fresh.length)) + ' on new topics. ' +
        (learned ? learned + ' missed the first time and got right later. ' : '') + (forgot ? forgot + ' missed both times.' : '') + '</p>';
      h += tbl(["Earlier", "Later"], rp.slice(-8).reverse().map(x => [
        '<span class="note">' + x.prev.day.slice(5) + '</span> ' + (x.prev.ok ? "✅" : "❌") + ' ' + esc(((M[x.prev.id] || {}).t || x.prev.id).slice(0, 70)),
        '<span class="note">' + x.day.slice(5) + '</span> ' + (x.ok ? "✅" : "❌") + ' ' + esc(((M[x.id] || {}).t || x.id).slice(0, 70))]));
    }
    // habits
    const fins = done.map(d => p.days[d].fin).filter(Boolean), hrs = {}; fins.forEach(t => { const hh = new Date(t).getHours(); hrs[hh] = (hrs[hh] || 0) + 1; });
    const topH = Object.keys(hrs).sort((a, b) => hrs[b] - hrs[a])[0];
    const wd = {}; done.forEach(d => { const w = new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", {weekday: "short", timeZone: "UTC"}); wd[w] = (wd[w] || 0) + 1; });
    const to = mine.filter(x => x.to).length, quickMiss = mine.filter(x => !x.ok && !x.to && x.ms < 3000).length;
    const pos = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(j => { const L = mine.filter(x => x.j === j); return ratio(L.filter(x => x.ok).length, L.length); });
    const early = ratio(mine.filter(x => x.j < 5 && x.ok).length, mine.filter(x => x.j < 5).length), late = ratio(mine.filter(x => x.j >= 5 && x.ok).length, mine.filter(x => x.j >= 5).length);
    h += '<p class="note" style="margin:14px 0 4px"><b>Habits</b></p><ul style="margin:0;padding-left:18px;font-size:13px">' +
      (topH != null ? '<li style="margin:3px 0">Usually finishes around <b>' + hourLabel(+topH) + '</b> (your time)' + (Object.keys(wd).length ? '; plays most on ' + Object.keys(wd).sort((a, b) => wd[b] - wd[a]).slice(0, 2).join(" and ") : '') + '.</li>' : '') +
      '<li style="margin:3px 0">' + to + ' timed out of ' + mine.length + ' answers; ' + quickMiss + ' quick wrong answers (under 3s, likely guesses).</li>' +
      (early != null && late != null ? '<li style="margin:3px 0">First half of the set ' + pc(early) + ' right, second half ' + pc(late) + ' (later questions are harder in the standard mix).</li>' : '') +
      (started.length > done.length ? '<li style="margin:3px 0">Left ' + (started.length - done.length) + ' set' + (started.length - done.length > 1 ? 's' : '') + ' unfinished.</li>' : '') + '</ul>';
    // recent misses
    const miss = mine.filter(x => !x.ok).sort((a, b) => (b.day + b.j) < (a.day + a.j) ? -1 : 1).slice(0, 10);
    if (miss.length) h += '<p class="note" style="margin:14px 0 4px"><b>Recent misses</b> (with the right answer)</p>' + tbl(["Day", "Question", "Answer", "Others"], miss.map(x => { const m = M[x.id] || {}, o = others[x.id];
      return [x.day.slice(5), esc((m.t || x.id).slice(0, 90)) + (x.to ? ' <span class="note">(timed out)</span>' : ''), esc(m.ans || ""), o ? pc(ratio(o.ok, o.n)) : "–"]; }));
    return h;
  }

  async function viewInsights(){
    const M = await qmeta(), all = answers(), P = ADM.players, k = TODAY();
    const doneDays = p => daysOf(p).filter(d => p.days[d].done);
    let h = '';
    // retention
    const act = P.filter(p => doneDays(p).length);
    const once = act.filter(p => doneDays(p).length === 1).length, regular = act.filter(p => doneDays(p).length >= 5).length;
    const lapsed = act.filter(p => { const L = doneDays(p); return L.length >= 2 && L[L.length - 1] < back(k, 3); });
    const ret = act.filter(p => doneDays(p).length >= 2).length;
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap">' + kpi(act.length, "players who finished a set") + kpi(pc(ratio(ret, act.length)), "came back for a 2nd day") + kpi(regular, "regulars (5+ days)") + kpi(once, "played once only") + kpi(lapsed.length, "lapsed (none in 3+ days)") +
      kpi(pc(ratio(all.filter(x => x.ok).length, all.length)), "of all answers right") + '</div>';
    if (lapsed.length) h += '<p class="note" style="margin:8px 0 0">Lapsed: ' + lapsed.map(p => esc(p.name) + ' (last ' + doneDays(p).pop().slice(5) + ')').join(", ") + '. Worth a nudge.</p>';
    // ranking by skill (correct per day), min 3 days
    const sk = act.map(p => { const L = doneDays(p), avgN = L.reduce((s, d) => s + (p.days[d].n || 0), 0) / L.length, half = Math.floor(L.length / 2);
      const av = X => X.reduce((s, d) => s + (p.days[d].n || 0), 0) / (X.length || 1); return {p, days: L.length, avgN, trend: L.length >= 4 ? av(L.slice(-half)) - av(L.slice(0, half)) : null}; });
    const ranked = sk.filter(r => r.days >= 3).sort((a, b) => b.avgN - a.avgN);
    h += '<p class="note" style="margin:14px 0 4px"><b>Who really knows their stuff</b>: average correct per set (3+ days played), so it isn\'t just who plays most.</p>' +
      (ranked.length ? tbl(["", "Player", "Avg correct", "Days", "Trend"], ranked.map((r, i) => [i + 1, '<a href="#" data-adm-player="' + esc(r.p.id) + '" style="color:inherit"><b>' + esc(r.p.name) + '</b></a><br><span class="note">' + esc(r.p.dept || "") + '</span>', r.avgN.toFixed(1), r.days,
        r.trend == null ? "–" : Math.abs(r.trend) < 0.5 ? "steady" : (r.trend > 0 ? '<span style="color:var(--green)">▲ ' : '<span style="color:var(--red)">▼ ') + Math.abs(r.trend).toFixed(1) + '</span>'])) : '<p class="note">Needs players with 3+ days.</p>');
    // categories & subjects overall
    const grp = keysOf => { const g = {}; all.forEach(x => keysOf(x).forEach(key => { const s = g[key] = g[key] || {n: 0, ok: 0}; s.n++; if (x.ok) s.ok++; })); return Object.keys(g).map(key => ({k: key, n: g[key].n, r: g[key].ok / g[key].n})).sort((a, b) => a.r - b.r); };
    const bar = r => '<div style="height:7px;min-width:90px;border-radius:4px;background:var(--panel2);overflow:hidden"><div style="height:100%;width:' + Math.round(100 * r) + '%;background:var(--sun)"></div></div>';
    const cats = grp(x => [catName((M[x.id] || {}).cat)]), subs = grp(x => (M[x.id] || {}).subj || []).filter(r => r.n >= 5);
    h += '<p class="note" style="margin:14px 0 4px"><b>Where the group struggles</b> (lowest first)</p>' + tbl(["Category", "Answers", "Right", ""], cats.map(r => [esc(r.k), r.n, pc(r.r), bar(r.r)]));
    if (subs.length) h += '<p class="note" style="margin:10px 0 4px"><b>By subject</b> (5+ answers)</p>' + tbl(["Subject", "Answers", "Right", ""], subs.map(r => [esc(r.k), r.n, pc(r.r), bar(r.r)]));
    // team x category
    const teams = [...new Set(P.map(p => p.dept || "Other"))].sort(), cl = cats.map(c => c.k).sort(), tc = {};
    all.forEach(x => { const p = P.find(y => y.id === x.pid); if (!p) return; const key = (p.dept || "Other") + "|" + catName((M[x.id] || {}).cat); const s = tc[key] = tc[key] || {n: 0, ok: 0}; s.n++; if (x.ok) s.ok++; });
    const cell = s => { if (!s || s.n < 3) return '<span class="note">·</span>'; const r = s.ok / s.n; return '<span style="display:inline-block;min-width:34px;text-align:center;border-radius:4px;padding:1px 3px;background:' + (r >= .75 ? "#cfeee2" : r >= .55 ? "var(--panel2)" : "#f7d4d3") + '">' + Math.round(100 * r) + '</span>'; };
    const tUsed = teams.filter(t => cl.some(c => tc[t + "|" + c]));
    if (tUsed.length) h += '<p class="note" style="margin:14px 0 4px"><b>Teams by category</b> (% right; green 75+, red under 55; · fewer than 3 answers)</p>' + tbl(["Category"].concat(tUsed.map(esc)), cl.map(c => [esc(c)].concat(tUsed.map(t => cell(tc[t + "|" + c])))));
    // repeat topics across everyone
    let rp = 0, rok = 0, fr = 0, fok = 0, learned = 0, missedFirst = 0;
    P.forEach(p => { repeatInfo(all.filter(x => x.pid === p.id), M).forEach(x => { if (x.prev) { rp++; if (x.ok) rok++; if (!x.prev.ok) { missedFirst++; if (x.ok) learned++; } } else { fr++; if (x.ok) fok++; } }); });
    h += '<p class="note" style="margin:14px 0 4px"><b>Repeat topics</b>: a subject a player had already met on an earlier day.</p><p style="font-size:14px;margin:0">' +
      (rp ? rp + ' repeat-topic answers (' + pc(ratio(rp, rp + fr)) + ' of all): ' + pc(ratio(rok, rp)) + ' right v ' + pc(ratio(fok, fr)) + ' on new topics. Of those missed the first time, ' + pc(ratio(learned, missedFirst)) + ' were right the second time.' : 'None yet.') +
      '</p><p class="note" style="margin:4px 0 0">Since 30 Nov the scheduler keeps the same subject at least 21 days apart, so this should stay low.</p>';
    // when people play
    const hrs = Array(24).fill(0); P.forEach(p => doneDays(p).forEach(d => { const t = p.days[d].fin; if (t) hrs[new Date(t).getHours()]++; }));
    const mx = Math.max(1, ...hrs);
    if (hrs.some(Boolean)) h += '<p class="note" style="margin:14px 0 4px"><b>When people finish</b> (your time)</p><div style="display:flex;align-items:flex-end;gap:2px;height:60px">' + hrs.map((c, i) => '<div title="' + hourLabel(i) + ': ' + c + '" style="flex:1;height:' + Math.max(1, 56 * c / mx) + 'px;background:var(--sun);opacity:' + (c ? .85 : .15) + ';border-radius:2px 2px 0 0"></div>').join("") + '</div><div style="display:flex;justify-content:space-between" class="note"><span>midnight</span><span>noon</span><span>11pm</span></div>';
    h += '<p class="note" style="margin-top:12px">Tap a name to open that player\'s page.</p>';
    return h;
  }
