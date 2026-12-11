<script>
// Company build: the game's database is the internal score store (server/server.mjs API), and
// players are identified by the company sign-in in front of the site (no external services).
// Provides a small Firestore-style "fs" so the organiser dashboard code (gh_admin.js, gh_insights.js)
// runs unchanged. Live updates are polled.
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
      get: async () => snapCol(await call("GET", u)),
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
  const wrapDoc = ref => ({
    set: data => retry("set " + ref.parent.id, () => ref.set(data)),
    update: patch => retry("update " + ref.parent.id, () => ref.set(patch, {merge: true})),   // game's update = deep merge
    delete: () => ref.delete(),
    onSnapshot: (ok, bad) => ref.onSnapshot(ok, bad)
  });
  // Team renamed: "Commercial" is now "Biz Dev" (older player records may still store the old name)
  const teamFix = x => (x && x.dept === "Commercial" ? Object.assign({}, x, {dept: "Biz Dev"}) : x);
  window.GH_TEAMFIX = teamFix;
  const wrapCol = ref => ({
    add: data => ref.add(data),
    onSnapshot: (ok, bad) => ref.onSnapshot(s => ok({docs: s.docs.map(x => ({id: x.id, data: () => (ref.id === "players" ? teamFix(x.data()) : x.data())}))}), bad)
  });
  // Question batches are static files next to the page (docs/bank/*.json), written by the scheduled question job.
  const repoSkip = () => fetch("bank/skip.json", {cache: "no-cache"}).then(r => r.ok ? r.json() : {}).then(j => setSkips(j && j.skip)).catch(() => {});
  const repoBank = () => repoSkip().then(() => fetch("bank/index.json", {cache: "no-cache"})).then(r => r.ok ? r.json() : {batches: []})
    .then(ix => Promise.all((ix.batches || []).map(f => fetch("bank/" + f).then(r => r.ok ? r.json() : null).catch(() => null))))
    .then(list => list.filter(b => b && b.id && b.added && Array.isArray(b.items))).catch(() => []);
  const bankCol = () => ({
    add: () => Promise.reject(err("permission-denied")),
    onSnapshot: ok => { repoBank().then(list => ok({docs: list.map(b => ({id: b.id, data: () => ({added: b.added, items: b.items})}))})); return () => {}; }
  });
  const db = {doc: p => wrapDoc(fs.doc(p)), collection: p => p === "bank" ? bankCol() : wrapCol(fs.collection(p))};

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
