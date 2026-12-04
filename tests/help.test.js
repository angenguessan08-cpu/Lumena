'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const H = require(path.join(__dirname, '..', 'docs', 'help-content.js'));
const DOCS = path.join(__dirname, '..', 'docs');

test('mode d’emploi : les 5 sections requises, chacune en FR et EN, non vides', () => {
  assert.deepEqual(H.sections.map(s => s.id), ['quickstart', 'import', 'rules', 'sandbox', 'backup']);
  H.sections.forEach(s => { ['title', 'body'].forEach(k => { assert.ok(s[k].fr.length > 20, s.id + ' ' + k + ' fr'); assert.ok(s[k].en.length > 20, s.id + ' ' + k + ' en'); }); });
});
test('HTML des sections : balises équilibrées, aucun script ni gestionnaire', () => {
  H.sections.forEach(s => ['fr', 'en'].forEach(l => {
    const b = s.body[l];
    assert.ok(!/<script|on[a-z]+=|javascript:/i.test(b));
    ['ol', 'ul', 'li', 'p', 'b'].forEach(t => assert.equal((b.match(new RegExp('<' + t + '[ >]', 'g')) || []).length, (b.match(new RegExp('</' + t + '>', 'g')) || []).length, s.id + ' ' + l + ' <' + t + '>'));
  }));
});
test('contenu métier : budgets moyens mensuels, 5 enveloppes, KYC simulé, sauvegarde chiffrée', () => {
  const all = l => H.sections.map(s => s.body[l]).join(' ');
  assert.match(all('fr'), /moyen/); assert.match(all('fr'), /jamais un total annuel/);
  ['Achat Véhicule', 'Frais Usage Véhicule', 'Dotation &amp; Régul. Terrain', 'Mise en Valeur Terrain', 'Réserve Imprévu'].forEach(n => assert.ok(all('fr').includes(n), n));
  assert.match(all('fr'), /Simulation pédagogique/); assert.match(all('en'), /Educational simulation/);
  assert.match(all('fr'), /AES-256-GCM/); assert.match(all('fr'), /Hors-ligne/);
});
test('infobulles : Importation Excel, budgets moyens mensuels, validation KYC (+ sauvegarde), en 2 phrases max', () => {
  ['import', 'budgetmoyen', 'kyc', 'backup'].forEach(k => {
    assert.ok(H.tips[k], k);
    ['fr', 'en'].forEach(l => { const t = H.tips[k][l]; assert.ok(t.length > 20 && t.length < 260, k + l); assert.ok((t.match(/[.!?](\s|$)/g) || []).length <= 2, k + l + ' trop long'); });
  });
});
test('visite guidée : cibles existantes (#nav, #topadd, #help, entrées de menu), textes FR et EN', () => {
  const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
  const nav = ['app.js', 'modules15.js'].map(f => fs.readFileSync(path.join(DOCS, f), 'utf8')).join('\n');
  assert.ok(H.tour.length >= 5);
  H.tour.forEach(s => {
    ['title', 'text'].forEach(k => { assert.ok(s[k].fr && s[k].en); });
    const id = /^#([\w-]+)$/.exec(s.sel), go = /^\[data-go="([\w-]+)"\]$/.exec(s.sel);
    if (id) assert.ok(html.includes('id="' + id[1] + '"') || fs.readFileSync(path.join(DOCS, 'modules19.js'), 'utf8').includes("'" + id[1] + "'"), s.sel);   /* #x19set : créé par modules19.js */
    else { assert.ok(go, s.sel); assert.ok(nav.includes("'" + go[1] + "'"), 'entrée de menu absente : ' + go[1]); }
  });
  ['#nav', '#topadd', '[data-go="dash"]', '[data-go="explorateur15"]', '[data-go="objectifs"]'].forEach(sel => assert.ok(H.tour.some(s => s.sel === sel), sel));
});
