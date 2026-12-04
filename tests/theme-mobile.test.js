'use strict';
/* Thème clair / sombre et mobile d'abord : bascule réelle (attribut, localStorage, meta theme-color), aucune couleur sombre codée en dur hors blocs « dark »,
   règles mobiles clés présentes (en-tête 52 px, zéro débordement, onglets défilants, tactile). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { bootApp, available } = require('./helpers/boot-app');
const css = fs.readFileSync(path.join(__dirname, '..', 'docs', 'style.css'), 'utf8');

test('style.css : aucune surface sombre codée en dur hors des blocs [data-theme=dark] (tout passe par les variables)', () => {
  const scrubbed = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[^{}]*data-theme=dark[^{}]*\{[^}]*\}/g, '').replace(/var\([^)]*\)/g, 'var()');
  const banned = ['#140e1c', '#1a1325', '#221a30', '#2a2139', '#170f21', '#1b1426', '#1e1629', 'rgba(20,14,28', 'rgba(8,4,14', 'rgba(8,5,14', 'rgba(5,3,12'];
  banned.forEach(c => assert.ok(!scrubbed.toLowerCase().includes(c), 'couleur sombre codée en dur : ' + c));
  assert.match(css, /:root\[data-theme=light\]\{[^}]*--bg:#f4f1f8[^}]*--card:#ffffff[^}]*--ink:#2a1f36/, 'palette claire complète');
});

test('style.css : règles mobile-first (en-tête 52 px, aucun débordement, ruban d’onglets, tactile instantané, barre basse)', () => {
  const m = /@media\(max-width:768px\)\{([\s\S]*?)\n\}\n@media\(min-width:769px\)/.exec(css); assert.ok(m, 'bloc mobile v20');
  const b = m[1];
  assert.match(b, /#top\{[^}]*flex-wrap:nowrap[^}]*height:calc\(52px/); assert.match(b, /html,body\{overflow-x:hidden\}/);
  assert.match(b, /#x18tabs \.tabs[^{]*\{[^}]*overflow-x:auto[^}]*scrollbar-width:none[^}]*white-space:nowrap/);
  assert.match(b, /table-layout:fixed/); assert.match(b, /width:52%/); assert.match(b, /main\{padding-bottom:84px\}/); assert.match(b, /min-height:48px/);
  assert.match(css, /touch-action:manipulation/); assert.match(css, /-webkit-tap-highlight-color:transparent/); assert.match(css, /button:active[^{]*\{transform:scale\(\.97\)\}/);
  assert.ok(!/transition:all/.test(css.slice(css.indexOf('v20 : mobile'))), 'pas de transition « all » dans le bloc mobile');
});

test('bouton de thème : bascule dark ⇄ light, persistance localStorage, balise theme-color, libellé explicite', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit } = A;
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    const th = () => w.document.documentElement.dataset.theme, meta = () => w.document.querySelector('meta[name=theme-color]').getAttribute('content');
    if (th() !== 'dark') $('#theme').click(); assert.equal(th(), 'dark'); assert.equal(meta(), '#140e1c'); assert.match($('#theme').title, /Mode clair/);
    $('#theme').click(); assert.equal(th(), 'light'); assert.equal(w.localStorage.getItem('lumina.theme'), 'light'); assert.equal(meta(), '#f4f1f8'); assert.match($('#theme').title, /Mode sombre/);
    $('#theme').click(); assert.equal(th(), 'dark'); assert.equal(w.localStorage.getItem('lumina.theme'), 'dark');
    /* menu « Réglages & Affichage » : le libellé suit le thème et le bouton agit */
    w.eval('render()'); assert.ok($('#x20disp'), 'bouton du tiroir'); $('#x20disp').click(); assert.ok($('#x19m'));
    assert.match($('#x19m [data-x19m=theme]').textContent, /Mode clair/); $('#x19m [data-x19m=theme]').click(); assert.equal(th(), 'light');
    assert.ok($('#x20title') && $('#x20title').textContent.length > 0, 'titre court de la vue');
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});
