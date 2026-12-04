'use strict';
/* Test de fumée de l'interface (modules15.js) dans jsdom. Ignoré si jsdom n'est pas installé :
   npm i --no-save jsdom   puis   node --test */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
let JSDOM = null; try { ({ JSDOM } = require('jsdom')); } catch (e) { /* jsdom absent */ }
const { buildBuffer, XLSX, N_SAISIE } = require('./make-workbook');
const docs = f => fs.readFileSync(path.join(__dirname, '..', 'docs', f), 'utf8');

test('explorateur : onglets, défilement complet, recherche, import, annulation', { skip: !JSDOM && 'jsdom non installé' }, async () => {
  const w = new JSDOM('<!doctype html><body><main id="main"></main></body>', { runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w.eval(`window.esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    window.IC={};window.ic=n=>'['+n+']';window.PAGES={};window.NAV=[['importer','upload','x']];window.toasts=[];window.toast=(t,u)=>{toasts.push(t)};
    window.save=()=>{};window.render=()=>{PAGES.explorateur15(document.getElementById('main'))};
    window.DB={finances:[],categories:[],objectifs:[],investissements:[],budgets:{}};window.view='explorateur15';
    window.uid=()=>Math.random().toString(36).slice(2,9);window.confirm=()=>true;`);
  w.loadSheetJS = async () => XLSX;
  w.eval(docs('import-parser.js')); w.eval(docs('modules15.js'));
  const main = w.document.getElementById('main'); w.PAGES.explorateur15(main);
  assert.ok(w.NAV.some(n => n[0] === 'explorateur15'));
  const buf = await buildBuffer(), inp = main.querySelector('input[type=file]');
  Object.defineProperty(inp, 'files', { value: [{ name: 'base.xlsx', arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) }] });
  inp.dispatchEvent(new w.Event('change', { bubbles: true }));
  await new Promise(r => setTimeout(r, 1500));
  const tabs = [...main.querySelectorAll('.x15tab')].map(t => t.textContent);
  assert.equal(tabs.length, 7); assert.ok(tabs.some(t => t.includes('Épargne')) && tabs.some(t => t.includes('Budget N+1')));
  [...main.querySelectorAll('.x15tab')].find(t => t.textContent.includes('Saisie')).click();
  const sc = w.document.getElementById('x15sc');
  Object.defineProperty(sc, 'scrollHeight', { value: 1e5, configurable: true }); Object.defineProperty(sc, 'clientHeight', { value: 500, configurable: true });
  for (let i = 0; i < 10; i++) { sc.scrollTop = 99999; sc.dispatchEvent(new w.Event("scroll")); }
  assert.equal(w.document.getElementById('x15tb').rows.length, N_SAISIE + 1);          /* 100 % des lignes atteignables */
  const q = w.document.getElementById('x15q'); q.value = 'Opération 1499'; q.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(w.document.getElementById('x15tb').rows.length, 1);
  assert.ok(main.querySelectorAll('select[data-x15=ov]').length >= 2);                    /* lignes d'épargne assignables */
  main.querySelector('[data-x15=go]').click();
  const DB = w.DB; assert.equal(DB.finances.length, N_SAISIE); assert.equal(DB.categories.find(c => c.nom === 'Salaire').budget, 400000);
  main.querySelector('[data-x15=undo]').click();
  assert.equal(DB.finances.length, 0); assert.equal(DB.categories.length, 0);
});
