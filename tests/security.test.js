'use strict';
/* Contrôles statiques : CSP stricte côté scripts, aucun script / gestionnaire inline, cohérence index.html ⇄ service worker ⇄ fichiers. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const DOCS = path.join(__dirname, '..', 'docs');
const read = f => fs.readFileSync(path.join(DOCS, f), 'utf8');
const html = read('index.html');
const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)[1];
const dir = n => { const m = new RegExp('(?:^|;)\\s*' + n + '\\s+([^;]+)').exec(csp); return m ? m[1].trim().split(/\s+/) : null; };
const appJs = fs.readdirSync(DOCS).filter(f => /\.js$/.test(f) && !/^i18n_dict/.test(f));

test('CSP : scripts strictement « self » (ni unsafe-inline, ni unsafe-eval), objets et frames interdits', () => {
  assert.deepEqual(dir('script-src'), ["'self'"]);
  assert.ok(!/unsafe-eval/.test(csp));
  assert.deepEqual(dir('object-src'), ["'none'"]); assert.deepEqual(dir('frame-src'), ["'none'"]);
  assert.deepEqual(dir('base-uri'), ["'self'"]); assert.deepEqual(dir('form-action'), ["'self'"]);
  assert.deepEqual(dir('default-src'), ["'self'"]);
});

test('CSP : style-src garde unsafe-inline (documenté : ~250 attributs style= générés par le JS) mais jamais pour les scripts', () => {
  assert.ok(dir('style-src').includes("'unsafe-inline'"));
  const generated = appJs.map(f => (read(f).match(/style=\\?"/g) || []).length).reduce((a, b) => a + b, 0);
  assert.ok(generated > 100, 'si ce nombre tombe à 0, style-src peut être durci');
});

test('CSP : connect-src couvre exactement les hôtes externes appelés par le code', () => {
  const hosts = new Set();
  appJs.forEach(f => { for (const m of read(f).matchAll(/fetch\(\s*[`'"](https?:\/\/[^/`'"]+)/g)) hosts.add(m[1]); });
  assert.ok(hosts.size >= 1);
  const allowed = dir('connect-src');
  hosts.forEach(h => assert.ok(allowed.includes(h), 'hôte non autorisé par la CSP : ' + h));
  allowed.filter(a => a.startsWith('https://')).forEach(a => assert.ok([...hosts].includes(a) || appJs.some(f => read(f).includes(a)), 'hôte CSP inutile : ' + a));
});

test('index.html : aucun <script> inline, aucun gestionnaire on*= , tous les scripts « defer » sauf les 2 amorces', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  scripts.forEach(([, attrs, body]) => { assert.match(attrs, /\bsrc="/, 'script inline interdit'); assert.equal(body.trim(), ''); });
  assert.ok(!/\son[a-z]+\s*=/i.test(html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '')));
  const sync = scripts.filter(([, a]) => !/\bdefer\b/.test(a)).map(([, a]) => /src="([^"]+)"/.exec(a)[1]);
  assert.deepEqual(sync, ['keys-migrate.js', 'theme-init.js']);
});

test('aucun gestionnaire inline (onclick=…) ni javascript: ni eval dans le code de l’application', () => {
  appJs.forEach(f => {
    const s = read(f);
    assert.ok(!/<[a-z][^<>]*\son[a-z]+\s*=\s*["'\\]/i.test(s), 'gestionnaire inline dans ' + f);
    assert.ok(!/javascript:/i.test(s.replace(/\/\*[\s\S]*?\*\//g, '')), 'javascript: dans ' + f);
    if (!/^(import-parser)\.js$/.test(f)) assert.ok(!/\beval\s*\(|new Function\(/.test(s), 'eval/Function dans ' + f);
  });
});

test('tous les scripts de index.html existent et sont précachés par le service worker', () => {
  const srcs = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]);
  const sw = read('service-worker.js'), shell = sw.slice(sw.indexOf('const SHELL'), sw.indexOf('];', sw.indexOf('const SHELL')));
  srcs.forEach(s => { assert.ok(fs.existsSync(path.join(DOCS, s)), 'fichier manquant : ' + s); assert.ok(shell.includes("'" + s + "'"), 'non précaché : ' + s); });
  ['vendor/xlsx.full.min.js', 'vendor/pdfjs/pdf.min.js', 'vendor/pdfjs/pdf.worker.min.js', 'style.css'].forEach(f => { assert.ok(fs.existsSync(path.join(DOCS, f))); assert.ok(shell.includes("'" + f + "'"), 'non précaché : ' + f); });
  assert.match(sw, /VERSION = 'lumina-v(3[6-9]|[4-9]\d)'/);
});

test('barre supérieure : tous les boutons ont une infobulle (title), dont le bouton d’aide #help', () => {
  ['topadd', 'refresh', 'bell', 'help', 'theme', 'tu', 'lo'].forEach(id => {
    const m = new RegExp('<button id="' + id + '"[^>]*>').exec(html); assert.ok(m, '#' + id + ' absent');
    assert.match(m[0], /\btitle="[^"]+"/, '#' + id + ' sans title'); assert.match(m[0], /aria-label="[^"]+"/);
  });
});

test('modules v15–v17 : aucune insertion HTML non échappée de valeur utilisateur évidente (variables dynamiques → esc())', () => {
  ['modules15.js', 'modules16.js', 'modules17.js', 'modules18.js', 'modules19.js'].forEach(f => {
    const s = read(f);
    /* toute interpolation ${...} dans un attribut value="…" doit passer par esc() ou un nombre */
    for (const m of s.matchAll(/value="\$\{([^}]+)\}"/g)) assert.ok(/esc\(|\.year|^p\.year/.test(m[1]) || /^p\.year$/.test(m[1].trim()), f + ' : value non échappé : ' + m[1]);
  });
});
