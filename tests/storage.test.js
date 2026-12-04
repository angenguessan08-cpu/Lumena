'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const S = require(path.join(__dirname, '..', 'docs', 'storage.js'));

/* faux localStorage à quota (en caractères) */
function fakeLS(quota) {
  const m = new Map(), size = () => [...m].reduce((a, [k, v]) => a + k.length + v.length, 0);
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { const old = m.has(k) ? m.get(k).length + k.length : 0; if (size() - old + k.length + String(v).length > quota) { const e = new Error('Quota'); e.name = 'QuotaExceededError'; throw e; } m.set(k, String(v)); },
    removeItem: k => m.delete(k), _m: m
  };
}
const fakeIDB = (init = []) => { const m = new Map(init); return { put: async (k, v) => { m.set(k, v); }, del: async k => { m.delete(k); }, entries: async () => [...m], _m: m }; };
const KEY = 'lumina.data.u1';

test('petites données : localStorage seul', async () => {
  const ls = fakeLS(1000), idb = fakeIDB(), st = S.createStore({ ls, idb });
  await st.ready;
  assert.equal(st.save(KEY, '{"a":1}').where, 'ls'); assert.equal(st.load(KEY), '{"a":1}'); assert.equal(idb._m.size, 0);
});

test('au-delà du quota : bascule IndexedDB, lecture synchrone intacte, témoin léger dans localStorage', async () => {
  const ls = fakeLS(2000), idb = fakeIDB(), st = S.createStore({ ls, idb });
  await st.ready;
  const big = JSON.stringify({ finances: Array.from({ length: 500 }, (_, i) => ({ id: i, libelle: 'x'.repeat(20) })) });
  assert.ok(big.length > 2000);
  assert.equal(st.save(KEY, big).where, 'idb');
  assert.ok(st.isStub(ls.getItem(KEY)) && ls.getItem(KEY).length < 100);
  assert.equal(st.load(KEY), big);
  await st.flush(); assert.equal(idb._m.get(KEY), big);
});

test('redémarrage : les données débordées sont rechargées depuis IndexedDB avant l’ouverture de session', async () => {
  const ls = fakeLS(2000), idb = fakeIDB(), s1 = S.createStore({ ls, idb }); await s1.ready;
  const big = 'y'.repeat(5000); s1.save(KEY, JSON.stringify({ t: big })); await s1.flush();
  const s2 = S.createStore({ ls, idb });
  await s2.ready;
  assert.equal(JSON.parse(s2.load(KEY)).t, big);
});

test('retour dans localStorage quand de la place se libère ; IndexedDB nettoyé', async () => {
  const ls = fakeLS(2000), idb = fakeIDB(), st = S.createStore({ ls, idb }); await st.ready;
  st.save(KEY, 'z'.repeat(5000)); await st.flush(); assert.equal(idb._m.size, 1);
  assert.equal(st.save(KEY, '{"petit":1}').where, 'ls'); await st.flush();
  assert.equal(ls.getItem(KEY), '{"petit":1}'); assert.equal(idb._m.size, 0);
});

test('témoin sans données IndexedDB : lecture null (jamais de données inventées)', async () => {
  const ls = fakeLS(2000); ls.setItem(KEY, S.stubOf(99));
  const st = S.createStore({ ls, idb: fakeIDB() }); await st.ready;
  assert.equal(st.load(KEY), null);
});

test('IndexedDB en panne : pas d’exception, erreur consignée dans state.errors', async () => {
  const ls = fakeLS(100), idb = { put: async () => { throw new Error('refusé'); }, del: async () => {}, entries: async () => [] };
  const st = S.createStore({ ls, idb }); await st.ready;
  assert.doesNotThrow(() => st.save(KEY, 'w'.repeat(500)));
  await st.flush(); assert.ok(st.state.errors.some(e => e.startsWith('idb-put')));
});
