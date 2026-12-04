/* =====================================================================
   LUMINA — stockage : localStorage d'abord, repli automatique sur IndexedDB au-delà du quota (~5 Mo)
   Module PUR (adaptateurs injectés) : navigateur + Node (tests avec faux localStorage à quota).
   - Les lectures restent SYNCHRONES (l'appli n'est pas modifiée) : les données « débordées » sont préchargées en mémoire
     depuis IndexedDB (promesse `ready`, attendue avant l'ouverture de session) ; localStorage ne garde qu'un petit témoin.
   - Chaque écriture refait d'abord une tentative dans localStorage : si de la place se libère, les données y reviennent.
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LuminaStorage = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STUB_RE = /^\{"__idb":1/;
  const stubOf = bytes => '{"__idb":1,"bytes":' + bytes + ',"at":' + Date.now() + '}';

  function createStore({ ls, idb, prefix }) {
    prefix = prefix || 'lumina.data.';
    const mem = new Map(), pending = new Set(), st = { notified: false, lastWhere: 'ls', errors: [] };
    const track = p => { pending.add(p); p.finally(() => pending.delete(p)); return p; };
    const ready = (async () => {
      try { const all = await idb.entries(); all.forEach(([k, v]) => { if (k.startsWith(prefix)) mem.set(k, v); }); }
      catch (e) { st.errors.push('idb-read: ' + (e && e.message)); }
    })();
    const isStub = raw => typeof raw === 'string' && STUB_RE.test(raw);

    function load(key) {
      const raw = ls.getItem(key);
      if (isStub(raw)) return mem.has(key) ? mem.get(key) : null;     /* null : données hors-ligne introuvables (IndexedDB vide) */
      return raw;
    }
    function save(key, str) {
      try {
        ls.setItem(key, str);
        if (mem.has(key)) { mem.delete(key); track(idb.del(key).catch(e => st.errors.push('idb-del: ' + (e && e.message)))); }
        st.lastWhere = 'ls'; return { where: 'ls', bytes: str.length };
      } catch (e) { /* quota dépassé : bascule sur IndexedDB */ }
      mem.set(key, str);
      let persisted = true;
      track(idb.put(key, str).catch(e => { persisted = false; st.errors.push('idb-put: ' + (e && e.message)); }));
      try { ls.removeItem(key); ls.setItem(key, stubOf(str.length)); }
      catch (e) { st.errors.push('stub: ' + (e && e.message)); }
      st.lastWhere = 'idb';
      return { where: 'idb', bytes: str.length };
    }
    const flush = () => Promise.all([...pending]);
    return { ready, load, save, flush, state: st, isStub, _mem: mem };
  }

  /* adaptateur IndexedDB (navigateur) */
  function idbAdapter(name) {
    const open = () => new Promise((ok, ko) => {
      const r = indexedDB.open(name || 'lumina', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
    const run = (mode, fn) => open().then(db => new Promise((ok, ko) => { const tx = db.transaction('kv', mode), out = fn(tx.objectStore('kv')); tx.oncomplete = () => { db.close(); ok(out && out.result); }; tx.onerror = tx.onabort = () => { db.close(); ko(tx.error); }; }));
    return {
      put: (k, v) => run('readwrite', s => s.put(v, k)),
      del: k => run('readwrite', s => s.delete(k)),
      entries: () => open().then(db => new Promise((ok, ko) => {
        const out = [], c = db.transaction('kv').objectStore('kv').openCursor();
        c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } else { db.close(); ok(out); } };
        c.onerror = () => { db.close(); ko(c.error); };
      }))
    };
  }
  return { createStore, idbAdapter, stubOf };
});
