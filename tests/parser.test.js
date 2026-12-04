'use strict';
/* Lancer : node --test tests/   (aucune installation requise) */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '..', 'docs', 'import-parser.js'));
const { buildBuffer, N_SAISIE, XLSX } = require('./make-workbook');
const { zipWrite } = require('./zip-util');

let parsed;
const load = async () => parsed || (parsed = await P.parseFile(await buildBuffer(), 'base.xlsx', { XLSX }));
const sheet = (r, n) => r.sheets.find(s => s.name === n);
const planOf = r => r.sheets.map(s => ({ s, m: P.mapSheet(s) }));
const buildAll = (r, over) => P.mergeRecords(planOf(r).map(({ s, m }) => P.buildRecords(s, m.cols, { rowOverrides: over })));
const emptyDB = () => ({ finances: [], categories: [], objectifs: [], investissements: [], budgets: {} });
let n = 0; const uid = () => 'id' + (++n);

/* ---------------- utilitaires ---------------- */
test('toNumber : formats français, devises, parenthèses', () => {
  const t = P.util.toNumber;
  assert.equal(t('1 234,50'), 1234.5); assert.equal(t('1 234 567'), 1234567); assert.equal(t('12 500 FCFA'), 12500);
  assert.equal(t('(300)'), -300); assert.equal(t('1.234,56'), 1234.56); assert.equal(t('1,234.56'), 1234.56);
  assert.equal(t('abc'), null); assert.equal(t(''), null); assert.equal(t(42), 42);
});
test('toDate : formats courants et série Excel', () => {
  const d = P.util.toDate;
  assert.equal(d('25/12/2025'), '2025-12-25'); assert.equal(d('2025-03-04'), '2025-03-04'); assert.equal(d('3/13/2025'), '2025-03-13');
  assert.equal(d(45658), '2025-01-01'); assert.equal(d('bonjour'), '');
  assert.equal(d(new Date(2025, 5, 15, 0, 0, 0)), '2025-06-15');
});

/* ---------------- Excel : toutes les feuilles, sans troncature ---------------- */
test('lit 100 % des onglets (cachés/emoji/espaces compris) et toutes les lignes', async () => {
  const r = await load();
  assert.deepEqual(r.sheets.map(s => s.name), ['🏠 Dashboard', 'Budget', 'Budget N+1', 'Plan pluriannuel', 'Saisie', 'Épargne', '📂 Catégories']);
  const sa = sheet(r, 'Saisie');
  /* plage <dimension> faussée à A1:B3 dans le fichier : les 1 500 écritures + la ligne Total doivent être là */
  assert.equal(sa.rows.length, N_SAISIE + 1);
  assert.equal(sa.metadata.headerRow, 4);
  assert.deepEqual(sa.headers, ['Date', 'Type', 'Catégorie', 'Libellé', 'Montant', 'Statut']);
  assert.equal(sa.rows[N_SAISIE - 1][3], 'Opération ' + (N_SAISIE - 1));
  assert.equal(sa.metadata.rowNumbers.at(-1), 4 + N_SAISIE + 1);
});

test('en-tête décalé détecté, titres conservés, année de référence extraite', async () => {
  const r = await load(), b = sheet(r, 'Budget');
  assert.equal(b.metadata.headerRow, 9);
  assert.equal(b.headers[0], 'Catégorie');
  assert.equal(b.headers.length, 16);
  assert.ok(b.metadata.preamble.some(p => p.cells.join(' ').includes('BUDGET ANNUEL 2025')));
  assert.equal(b.metadata.year, 2025);
  assert.equal(sheet(r, 'Budget N+1').metadata.year, 2026);
  assert.equal(sheet(r, 'Plan pluriannuel').metadata.year, 2027);
});

test('valeurs calculées (cache des formules) lues, pas le texte des formules', async () => {
  const r = await load(), b = sheet(r, 'Budget');
  const iPrevu = b.headers.indexOf('Prévu (moy.)');
  const sal = b.rows.find(x => x[0] === 'Salaire');
  assert.strictEqual(sal[iPrevu], 400000);
  assert.strictEqual(typeof sal[iPrevu], 'number');
  assert.strictEqual(b.rows.find(x => x[0] === 'Loyer')[b.headers.indexOf('Total annuel')], 120000 * 12);
  assert.equal(sheet(r, '🏠 Dashboard').rows[0][1], 4500000);
});

test('formule sans valeur en cache : signalée « non calculée », jamais recalculée', async () => {
  const r = await load(), e = sheet(r, 'Épargne');
  assert.deepEqual(e.metadata.notComputed.cells, ['C5']);
  assert.equal(e.rows[1][2], '');                       /* pas de valeur inventée */
  assert.ok(r.warnings.some(w => w.includes('Épargne') && w.includes('non calculée')));
});

/* ---------------- assignation automatique ---------------- */
test('Budget : « Prévu (moy.) » → budget moyen mensuel ; total annuel jamais utilisé', async () => {
  const r = await load(), b = sheet(r, 'Budget'), m = P.mapSheet(b);
  assert.equal(m.cols[b.headers.indexOf('Prévu (moy.)')], 'cat.budget');
  assert.equal(m.cols[b.headers.indexOf('Total annuel')], undefined);
  assert.equal(m.cols[b.headers.indexOf('Janv')], 'plan.m1');
  assert.equal(m.cols[0], 'cat.nom');
});
test('Budget N+1 / plan pluriannuel : plan de leur année, sans toucher au budget moyen actuel', async () => {
  const r = await load();
  const m = P.mapSheet(sheet(r, 'Budget N+1'));
  assert.ok(!Object.values(m.cols).includes('cat.budget'));
  assert.equal(m.cols[2], 'plan.m1');
});
test('Épargne → objectifs ; Saisie → écritures ; Dashboard → synthèse ignorée ; Catégories → budget', async () => {
  const r = await load();
  assert.equal(P.mapSheet(sheet(r, 'Épargne')).preset, 'obj');
  assert.equal(P.mapSheet(sheet(r, 'Saisie')).preset, 'tx');
  const d = P.mapSheet(sheet(r, '🏠 Dashboard')); assert.equal(d.preset, 'skip'); assert.ok(d.synth);
  const c = sheet(r, '📂 Catégories'), mc = P.mapSheet(c);
  assert.equal(mc.preset, 'cat'); assert.equal(mc.cols[c.headers.indexOf('Budget cible')], 'cat.budget');
});
test('onglet d’épargne sans en-tête Objectif/Cible : proposé « à vérifier » (jamais ignoré)', () => {
  const s = P.buildSheet('Épargne bourse', [['Poste', 'Montant'], ['Bourse enfant', 150000], ['Précaution', 300000]]);
  const m = P.mapSheet(s);
  assert.equal(m.preset, 'obj'); assert.equal(m.review, true);
});

/* ---------------- enregistrements + persistance ---------------- */
test('enregistrements : lignes Épargne / Investissement bourse mises en évidence, totaux exclus', async () => {
  const r = await load(), rec = buildAll(r);
  const names = rec.savingsRows.map(x => x.nom);
  assert.ok(names.includes('Épargne de précaution')); assert.ok(names.includes('Investissement bourse'));
  assert.ok(!rec.cat.some(c => /^total/i.test(c.nom)));
  assert.ok(rec.skipped.some(s => /total/.test(s.reason)));
  assert.equal(rec.tx.length, N_SAISIE);                /* la ligne Total de Saisie est exclue */
});

test('import complet : budgets moyens mensuels, plans, objectifs, écritures', async () => {
  const r = await load(), rec = buildAll(r), DB = emptyDB();
  const { summary } = P.applyImport(DB, rec, { uid, file: 'base.xlsx' });
  const cat = nom => DB.categories.find(c => c.nom === nom);
  assert.equal(cat('Salaire').budget, 400000);                          /* Prévu (moy.) = moyenne mensuelle, pas annuel */
  assert.equal(cat('Loyer').budget, 120000);
  assert.equal(cat('Épargne de précaution').budget, 50000);             /* N+1 (60 000) ne l'écrase pas */
  assert.equal(cat('Épargne de précaution').type, 'Épargne'); assert.equal(cat('Épargne de précaution').groupe, 'Épargne');
  assert.equal(cat('Investissement bourse').groupe, 'Investissement Bourse');
  assert.equal(cat('Santé').budget, 35000);
  assert.deepEqual(DB.budgets['2026']['Épargne de précaution'], Array(12).fill(60000));
  assert.deepEqual(DB.budgets['2027']['Investissement bourse'].slice(0, 3), [20000, 21000, 22000]);
  assert.equal(DB.budgets['2025']['Salaire'].length, 12);
  assert.deepEqual(DB.objectifs.map(o => [o.nom, o.cible]), [['Fonds d’urgence', 1800000], ['Projet terrain', 5000000], ['Bourse Enfant', 1200000]]);
  assert.equal(DB.finances.length, N_SAISIE); assert.equal(summary.tx, N_SAISIE);
  assert.ok(DB.finances.every(f => /^\d{4}-\d{2}-\d{2}$/.test(f.date) && f.montant > 0 && f.imp15));
  assert.ok(DB.finances.some(f => f.type === 'Épargne') && DB.finances.some(f => f.type === 'Revenu'));
});

test('réimport : aucun doublon ; annulation : base restaurée à l’identique', async () => {
  const r = await load(), DB = emptyDB();
  DB.categories.push({ id: 'c0', nom: 'Loyer', type: 'Dépense Fixe', groupe: 'Besoins', budget: 90000 });
  DB.objectifs.push({ id: 'o0', nom: 'Fonds d’urgence', cible: 1000000 });
  const before = JSON.parse(JSON.stringify(DB));
  const a = P.applyImport(DB, buildAll(r), { uid, file: 'base.xlsx' });
  assert.equal(DB.categories.find(c => c.nom === 'Loyer').budget, 120000);
  assert.equal(DB.objectifs.find(o => o.nom === 'Fonds d’urgence').cible, 1800000);
  const b = P.applyImport(DB, buildAll(r), { uid, file: 'base.xlsx' });
  assert.equal(b.summary.tx, 0); assert.equal(b.summary.txDup, N_SAISIE);
  assert.equal(DB.finances.length, N_SAISIE);
  assert.ok(P.undoBatch(DB, b.batch)); assert.ok(P.undoBatch(DB, a.batch));
  delete DB.imp15; assert.deepEqual(DB, before);
});

test('assignation manuelle d’une ligne d’épargne : objectif / investissement / ignorer', async () => {
  const r = await load(), b = sheet(r, 'Budget'), m = P.mapSheet(b);
  const ri = n => b.rows.findIndex(x => x[0] === n);
  const rec = P.buildRecords(b, m.cols, { rowOverrides: { Budget: { [ri('Épargne de précaution')]: 'obj', [ri('Investissement bourse')]: 'inv', [ri('Projets & Enveloppes')]: 'skip' } } });
  assert.ok(rec.obj.some(o => o.nom === 'Épargne de précaution' && o.cible === 50000));
  assert.ok(rec.inv.some(i => i.actif === 'Investissement bourse' && i.type === 'Actions'));
  assert.ok(!rec.cat.some(c => c.nom === 'Épargne de précaution'));
});

test('feuille non assignée / colonnes ignorées signalées', () => {
  const s = P.buildSheet('Divers', [['Foo', 'Bar'], ['x', 'y'], ['z', 'w']]);
  const m = P.mapSheet(s); assert.equal(m.preset, 'skip'); assert.match(m.note, /non reconnue/);
});

/* ---------------- CSV / DOCX / PDF ---------------- */
test('CSV : délimiteur détecté, en-tête décalé, mapping écritures', async () => {
  const csv = 'Relevé janvier\n\nDate;Libellé;Débit;Crédit\n05/01/2025;Loyer;120 000;\n10/01/2025;Salaire;;400 000\n';
  const r = await P.parseFile(Buffer.from(csv), 'releve.csv', {});
  const s = r.sheets[0], m = P.mapSheet(s); assert.equal(s.metadata.headerRow, 3); assert.equal(m.preset, 'tx');
  const rec = P.buildRecords(s, m.cols);
  assert.deepEqual(rec.tx.map(t => [t.date, t.type, t.montant]), [['2025-01-05', 'Dépense Variable', 120000], ['2025-01-10', 'Revenu', 400000]]);
});

test('DOCX : tableaux Word extraits (sans dépendance)', async () => {
  const cell = t => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
  const row = (...c) => `<w:tr>${c.map(cell).join('')}</w:tr>`;
  const xml = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body><w:p><w:r><w:t>Mon budget</w:t></w:r></w:p><w:tbl>${row('Catégorie', 'Prévu (moy.)')}${row('Loyer', '120 000')}${row('Épargne', '50 000')}</w:tbl></w:body></w:document>`;
  const buf = zipWrite({ '[Content_Types].xml': '<x/>', 'word/document.xml': xml });
  const r = await P.parseFile(buf, 'budget.docx', {});
  const t = r.sheets.find(s => s.name === 'Tableau 1'); assert.ok(t);
  assert.deepEqual(t.headers, ['Catégorie', 'Prévu (moy.)']);
  const rec = P.buildRecords(t, P.mapSheet(t).cols);
  assert.deepEqual(rec.cat.map(c => [c.nom, c.budget]), [['Loyer', 120000], ['Épargne', 50000]]);
});

test('PDF : éléments de texte regroupés en lignes et colonnes', async () => {
  const mk = (s, x, y) => ({ str: s, x, y, w: s.length * 5 });
  const items = [mk('Date', 50, 700), mk('Libellé', 150, 700), mk('Montant', 350, 700),
    mk('05/01/2025', 50, 680), mk('Loyer', 150, 680), mk('120 000', 350, 680), mk('10/01/2025', 50, 660), mk('Salaire', 150, 660), mk('400 000', 352, 660)];
  const g = P.pdfItemsToGrid(items);
  assert.deepEqual(g[0], ['Date', 'Libellé', 'Montant']); assert.deepEqual(g[2], ['10/01/2025', 'Salaire', '400 000']);
  const r = P.pdfPagesToResult([items, []], 'releve.pdf');
  assert.equal(r.sheets.length, 1); assert.ok(r.warnings.some(w => /scanné/.test(w)));
});
