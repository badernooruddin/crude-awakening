<script>
// Company build: the game's database is the internal score store (server/server.mjs API), and
// players are identified by the company sign-in in front of the site (no external services).
// Provides a small Firestore-style "fs" so the organiser dashboard code (gh_admin.js, gh_insights.js)
// runs unchanged. Live updates are polled; the player's own record is updated on the page as it is written.
(function(){
  const API = (window.CA_API || "api").replace(/\/$/, "");
  const POLL = {players: 15000, schedule: 60000, flags: 30000, doc: 60000};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const err = (code, message) => Object.assign(new Error(message || code), {code});
  async function call(method, url, body){
    let r;
    try {
      r = await fetch(API + url, {method, credentials: "same-origin", cache: "no-store",
        headers: body === undefined ? {} : {"content-type": "application/json"}, body: body === undefined ? undefined : JSON.stringify(body)});
    } catch (e) { throw err("unavailable", "network"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw err(j.code || (r.status === 401 ? "unauthenticated" : r.status === 403 ? "permission-denied" : r.status === 404 ? "not-found" : "unavailable"), j.error);
    return j;
  }
  const enc = s => encodeURIComponent(s);
  const split = p => { const i = p.indexOf("/"); return [p.slice(0, i), p.slice(i + 1)]; };
  const snapDoc = (id, j) => ({id, exists: !!(j && j.exists), data: () => (j && j.exists ? j.data : undefined)});
  const snapCol = j => { const docs = (j.docs || []).map(x => ({id: x.id, data: () => x.data})); return {docs, empty: !docs.length, size: docs.length}; };
  // Poll a read; call ok() only when the result changed (like a Firestore listener).
  function watch(read, ms, ok, bad){
    let last = null, stop = false, fails = 0;
    (async function loop(){
      while (!stop) {
        if (!document.hidden || last === null) {
          try { const j = await read(); const s = JSON.stringify(j); fails = 0; if (s !== last) { last = s; ok(j); } }
          catch (e) { if (++fails === 3 && bad) bad(e); }
        }
        await sleep(ms);
      }
    })();
    return () => { stop = true; };
  }
  const docRef = p => {
    const [col, id] = split(p);
    const u = "/doc/" + enc(col) + "/" + enc(id);
    return {
      id, parent: {id: col},
      get: async () => snapDoc(id, await call("GET", u)),
      set: (data, o) => call("PUT", u + (o && o.merge ? "?merge=1" : ""), data),
      update: data => call("PATCH", u, data),
      delete: () => call("DELETE", u),
      onSnapshot: (ok, bad) => watch(() => call("GET", u), POLL.doc, j => ok(snapDoc(id, j)), bad)
    };
  };
  const colRef = col => {
    const u = "/col/" + enc(col);
    const ref = {
      id: col,
      // the organiser dashboard reads players in full (every answer); the server gives that to organisers only
      get: async () => snapCol(await call("GET", u + (col === "players" ? "?full=1" : ""))),
      add: async data => { const j = await call("POST", u, data); return docRef(col + "/" + j.id); },
      limit: () => ref,
      onSnapshot: (ok, bad) => watch(() => call("GET", u), POLL[col] || 30000, j => ok(snapCol(j)), bad)
    };
    return ref;
  };
  const fs = {doc: docRef, collection: colRef};

  const logErr = (stage, e) => { try { fs.collection("errs").add({stage: String(stage).slice(0, 40), code: String(e && e.code || "").slice(0, 60), msg: String(e && e.message || e).slice(0, 200), ua: navigator.userAgent.slice(0, 200), at: Date.now()}).catch(() => {}); } catch (x) {} };
  window.addEventListener("error", e => logErr("window", e.error || e.message));
  window.addEventListener("unhandledrejection", e => logErr("promise", e.reason));
  const retry = async (stage, fn) => {
    for (let i = 0; ; i++) {
      try { return await fn(); }
      catch (e) {
        const c = e && e.code || "";
        if (i >= 3 || !/unavailable/.test(c)) { logErr(stage, e); throw e; }
        await sleep(600 * (i + 1));
      }
    }
  };
  // The player's own record: a write shows on the page at once (as it did with the trial's live database) rather
  // than at the next poll, and a poll that was already on its way when the player answered can't roll the page back.
  // Without this, a player who had just joined or finished would see the old state for up to 15 seconds.
  const OWN = {doc: null, writes: 0, lastDone: 0, server: [], emit: null};
  const clone = x => JSON.parse(JSON.stringify(x));
  const isMap = v => v && typeof v === "object" && !Array.isArray(v);
  const deepMerge = (t, s) => { Object.keys(s).forEach(k => { if (isMap(s[k]) && isMap(t[k])) deepMerge(t[k], s[k]); else t[k] = s[k]; }); return t; };   // same rule as the server
  function emitPlayers(){
    if (!OWN.emit) return;
    const docs = OWN.server.filter(x => x.id !== ME.uid).map(x => ({id: x.id, data: () => x.data}));
    if (OWN.doc) docs.push({id: ME.uid, data: () => OWN.doc});
    OWN.emit({docs});
  }
  function watchPlayers(ok, bad){
    OWN.emit = ok;
    let fails = 0, last = null;
    (async function loop(){
      for (;;) {
        if (!document.hidden || last === null) {
          const t0 = Date.now();
          try {
            // records arrive compact (recent days, plus totals for older ones); scores before Day 1 are left out once the game is open
            const j = await call("GET", "/col/players?since=" + (todayKey() < LAUNCH ? "" : LAUNCH)); fails = 0;
            OWN.server = (j.docs || []).map(x => ({id: x.id, data: expandPlayer(x.data)}));
            // take the server's copy of the own record only if no write of ours was under way during this poll
            if (!OWN.writes && t0 > OWN.lastDone) { const m = OWN.server.find(x => x.id === ME.uid); OWN.doc = m ? m.data : null; }
            const s = JSON.stringify([OWN.server.filter(x => x.id !== ME.uid), OWN.doc]);
            if (s !== last) { last = s; emitPlayers(); }
          } catch (e) { if (++fails === 3 && bad) bad(e); }
        }
        await sleep(POLL.players);
      }
    })();
    return () => {};
  }
  async function writeOwn(merge, data, send){
    OWN.doc = merge && OWN.doc ? deepMerge(clone(OWN.doc), clone(data)) : clone(data);
    OWN.writes++; emitPlayers();
    try { return await send(); }
    finally {
      OWN.writes--; OWN.lastDone = Date.now();
      // a finished set or a changed "hide" setting moves the day's totals: fetch them now, not at the next poll
      if (statsPoke && data && ("hide" in data || Object.values(data.days || {}).some(d => d && d.done))) statsPoke();
    }
  }
  const own = ref => ref.parent.id === "players" && ME && ref.id === ME.uid;
  const wrapDoc = ref => ({
    set: data => own(ref) ? writeOwn(false, data, () => retry("set players", () => ref.set(data))) : retry("set " + ref.parent.id, () => ref.set(data)),
    // the game's update = deep merge
    update: patch => own(ref) ? writeOwn(true, patch, () => retry("update players", () => ref.set(patch, {merge: true}))) : retry("update " + ref.parent.id, () => ref.set(patch, {merge: true})),
    delete: () => ref.delete(),
    onSnapshot: (ok, bad) => ref.onSnapshot(ok, bad)
  });
  const teamFix = x => x;   // the Vitol build has no teams (kept so the organiser dashboard code runs unchanged)
  const wrapCol = ref => ({
    add: data => ref.add(data),
    onSnapshot: (ok, bad) => ref.id === "players" ? watchPlayers(ok, bad) : ref.onSnapshot(s => ok({docs: s.docs.map(x => ({id: x.id, data: () => x.data()}))}), bad)
  });
  // Day totals worked out by the server, including players who hide their result: {day, n, avg, rank?, of?}
  let statsPoke = null;
  function watchStats(dayFn, ok){
    let last = null;
    (async function loop(){
      for (;;) {
        if (!document.hidden || last === null) {
          try { const j = await call("GET", "/stats/" + enc(dayFn())); const s = JSON.stringify(j); if (s !== last) { last = s; ok(j); } } catch (e) {}
        }
        await new Promise(r => { const t = setTimeout(r, 20000); statsPoke = () => { clearTimeout(t); r(); }; });
      }
    })();
  }
  // Question batches are static files next to the page (docs/bank/*.json), written by the scheduled question job,
  // with the retired list (skip.json), the category tags (tags.json), the difficulty setting (settings.json) and
  // the sets already published (sets.json). The day's set comes from all of them, so EVERY file must load:
  // a browser that missed one could build a different set from everyone else's. Any failure rejects and the
  // load is tried again.
  const getJson = (u, o) => fetch(u, o).then(r => { if (!r.ok) throw err("unavailable", u + " " + r.status); return r.json(); });
  const repoBank = async () => {
    const [skip, tags, ix, sets, settings] = await Promise.all(["skip", "tags", "index", "sets", "settings"].map(f => getJson("bank/" + f + ".json", {cache: "no-cache"})));
    const list = await Promise.all((ix.batches || []).map(f => getJson("bank/" + f)));
    if (list.some(b => !(b && b.id && b.added && Array.isArray(b.items)))) throw err("unavailable", "bad batch file");
    setSkips(skip && skip.skip); setTags(tags); setSets(sets); setSettings(settings);
    return list;
  };
  let bankOk = null, bankBad = null, bankBusy = false;
  async function loadBank(){
    if (bankBusy || !bankOk) return;
    bankBusy = true;
    for (let i = 0; ; i++) {
      try {
        const list = await repoBank();
        bankBusy = false;
        return bankOk({docs: list.map(b => ({id: b.id, data: () => ({added: b.added, items: b.items})}))});
      } catch (e) {
        if (i === 2) { logErr("bank", e); if (bankBad) bankBad(e); }
        await sleep(Math.min(30000, 2000 * (i + 1)));
      }
    }
  }
  window.CA_RELOAD_BANK = loadBank;   // the page calls this when the London day changes
  const bankCol = () => ({
    add: () => Promise.reject(err("permission-denied")),
    onSnapshot: (ok, bad) => { bankOk = ok; bankBad = bad; loadBank(); return () => {}; }
  });
  const db = {doc: p => wrapDoc(fs.doc(p)), collection: p => p === "bank" ? bankCol() : wrapCol(fs.collection(p)), stats: watchStats};

  let OWNER = false, ME = null;
  const isOwner = () => OWNER;
  window.FBDB = {
    start: async () => {
      for (let i = 0; !ME; i++) {
        try { ME = await call("GET", "/me"); }
        catch (e) { if (e.code === "unauthenticated" || i >= 3) { logErr("signin", e); throw e; } await sleep(1000 * (i + 1)); }
      }
      OWNER = !!ME.admin;
      window.CA_ME = ME;   // {uid, name, admin}: name comes from the company sign-in when available
      watchNotice();
      paintOrg();
      return {db, uid: ME.uid, owner: OWNER};
    }
  };
  function paintOrg(){
    const el = document.getElementById("orgfoot"); if (!el) return;
    el.innerHTML = OWNER ? '<a href="#" id="admopen"><b>Organiser dashboard</b></a>' : "";
  }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  function dialog(html){
    let o = document.getElementById("lnk"); if (o) o.remove();
    o = document.createElement("div"); o.id = "lnk";
    o.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:80;display:flex;align-items:center;justify-content:center;padding:16px";
    o.innerHTML = '<div class="card" style="max-width:420px;width:100%;margin:0">' + html + '<button class="btn sec" id="lnkclose" style="margin-top:12px">Close</button></div>';
    document.body.appendChild(o); return o;
  }
  // Players sign in with their company account, so duplicate players can't arise; merging isn't needed.
  function openMerge(){ dialog('<b>Merge duplicate players</b><p class="note">Not needed: every player signs in with their company account, so each person has one record.</p>'); }
/*ADMIN*/
  document.addEventListener("click", e => {
    const t = e.target && e.target.closest ? (e.target.closest("[id]") || e.target) : e.target;
    if (t && t.id === "lnkclose") { const o = document.getElementById("lnk"); if (o) o.remove(); }
    if (t && t.id === "mrgopen") { e.preventDefault(); openMerge(); }
    if (t && t.id === "admopen") { e.preventDefault(); openAdmin(); }
  });
})();
</script>
