'use strict';
/* Classeur « type LUMENA » : onglets à emoji, formules INDEX/MATCH + SUMIFS (valeurs en cache), en-têtes décalés,
   les 5 Projets & Enveloppes, Épargne, Bourse Enfant, et une ligne d'électricité qui doit être écartée.
   (Le vrai fichier BUDGET_MENSUEL_2027_2041_COMPLET.xlsx n'est pas dans le dépôt : structure reconstituée d'après le cahier des charges.) */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '..', 'docs', 'import-parser.js'));
const { XLSX, sheetFromRows, F, MOIS } = require('./make-workbook');

const ENVS = ['Achat Véhicule', 'Frais Usage Véhicule', 'Dotation & Régul. Terrain', 'Mise en Valeur Terrain', 'Réserve Imprévu'];
const BUDGET = [   /* [catégorie, nature, prévu moyen mensuel] */
  ['Salaire', 'Revenu', 600000], ['Loyer', 'Dépense Fixe', 150000], ['Alimentation', 'Dépense Variable', 90000], ['Électricité CIE', 'Dépense Fixe', 20000],
  ['Épargne de précaution', 'Épargne', 60000], ['Investissement bourse', 'Épargne', 40000], ['Bourse Enfant', 'Épargne', 30000],
  ['Achat Véhicule', 'Projet', 100000], ['Frais Usage Véhicule', 'Projet', 35000], ['Dotation & Régul. Terrain', 'Projet', 50000], ['Mise en Valeur Terrain', 'Projet', 45000], ['Réserve Imprévu', 'Projet', 25000]
];

async function lumenaBook() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['TABLEAU DE BORD 2027'], [], ['Indicateur', 'Valeur'],
    ['Revenus du mois', F('SUMIFS(\'📝 Saisie\'!E:E,\'📝 Saisie\'!B:B,"Revenu")', 600000)],
    ['Loyer prévu', F("INDEX('📊 Budget'!N:N,MATCH(\"Loyer\",'📊 Budget'!A:A,0))", 150000)]]), '🏠 Dashboard');
  const bud = [['BUDGET MENSUEL 2027'], ['Budgets moyens mensuels — aucun budget annuel'], [], ['Filtre :', 'Tous'], [], ['Catégorie', 'Nature', ...MOIS, 'Prévu (moy.)']];
  BUDGET.forEach(([n, nat, v], i) => bud.push([n, nat, ...MOIS.map(() => v), F(`IFERROR(AVERAGE(C${7 + i}:N${7 + i}),0)`, v)]));
  bud.push(['Total', '', ...MOIS.map(() => 1245000), F('SUM(O7:O18)', 1245000)]);
  XLSX.utils.book_append_sheet(wb, sheetFromRows(bud), '📊 Budget');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['BUDGET N+1 — COMPARATIF 2028'], [], ['Catégorie', 'Prévu (moy.) 2027', 'Prévu (moy.) 2028', 'Écart'],
    ['Loyer', 150000, 160000, F('C4-B4', 10000)], ['Épargne de précaution', 60000, 70000, F('C5-B5', 10000)]]), '📅 Budget N+1 (Comparatif)');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['PLAN 2027-2035 — KORHOGO'], [], ['Catégorie', ...Array.from({ length: 9 }, (_, i) => 2027 + i)],
    ['Mise en Valeur Terrain', ...Array.from({ length: 9 }, () => 540000)]]), '🚀 Plan 2027-2035 (Korhogo)');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['SAISIE 2027'], [], [], ['Date', 'Type', 'Catégorie', 'Libellé', 'Montant', 'Statut'],
    ['2027-01-05', 'Revenu', 'Salaire', 'Salaire janvier', 600000, '✅ Payé'], ['2027-01-06', 'Dépense Fixe', 'Loyer', 'Loyer janvier', 150000, '✅ Payé'],
    ['2027-01-07', 'Dépense Fixe', 'Électricité CIE', 'Facture CIE', 21000, '✅ Payé'], ['2027-01-08', 'Épargne', 'Bourse Enfant', 'Versement bourse', 30000, '✅ Payé']]), '📝 Saisie');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['Catégorie', 'Type', 'Groupe', 'Budget cible'], ['Santé', 'Dépense Variable', 'Besoins', 35000]]), '⚙ Catégories');
  return P.parseFile(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true }), 'BUDGET_MENSUEL_TEST.xlsx', { XLSX });
}
const recordsOf = (res, opts) => P.mergeRecords(res.sheets.map(s => P.buildRecords(s, P.mapSheet(s).cols, opts)));

test('100 % des onglets (emojis, parenthèses, tirets) lus ; en-têtes décalés ; formules INDEX/MATCH + SUMIFS en valeurs', async () => {
  const res = await lumenaBook();
  assert.deepEqual(res.sheets.map(s => s.name), ['🏠 Dashboard', '📊 Budget', '📅 Budget N+1 (Comparatif)', '🚀 Plan 2027-2035 (Korhogo)', '📝 Saisie', '⚙ Catégories']);
  const b = res.sheets[1]; assert.equal(b.metadata.headerRow, 6); assert.equal(b.rows.length, BUDGET.length + 1);
  const dash = res.sheets[0];
  assert.deepEqual(dash.rows.map(r => r[1]), [600000, 150000]);          /* valeurs en cache de SUMIFS / INDEX-MATCH */
  assert.equal(res.sheets[4].metadata.headerRow, 4);
});

test('budgets moyens mensuels repris tels quels (jamais divisés par 12) ; pas de budget annuel', async () => {
  const res = await lumenaBook(), DB = { finances: [], categories: [], objectifs: [], investissements: [], budgets: {} };
  P.applyImport(DB, recordsOf(res), { file: 'x.xlsx' });
  const c = n => DB.categories.find(x => x.nom === n);
  assert.equal(c('Loyer').budget, 150000); assert.equal(c('Alimentation').budget, 90000); assert.equal(c('Salaire').budget, 600000);
  assert.equal(c('Santé').budget, 35000);
  assert.ok(Object.values(DB.budgets).every(y => Object.values(y).every(m => m.length === 12)));
});

test('les 5 Projets & Enveloppes sont reconnus par leur nom et séparés dans leur groupe', async () => {
  const res = await lumenaBook(), rec = recordsOf(res), DB = { finances: [], categories: [], objectifs: [], investissements: [], budgets: {} };
  const env = rec.savingsRows.filter(r => r.kind === 'enveloppe' && r.sheet === '📊 Budget');
  assert.deepEqual(env.map(r => r.enveloppe).sort(), [...ENVS].sort());
  P.applyImport(DB, rec, { file: 'x.xlsx' });
  ENVS.forEach(n => { const c = DB.categories.find(x => x.nom === n); assert.ok(c, n); assert.equal(c.groupe, 'Projets & Enveloppes'); assert.equal(c.enveloppe, n); assert.equal(c.type, 'Dépense Occasionnelle'); });
  assert.equal(DB.categories.find(c => c.nom === 'Réserve Imprévu').budget, 25000);
});

test('Épargne, Investissement bourse et Bourse Enfant : séparés des enveloppes et des dépenses', async () => {
  const res = await lumenaBook(), rec = recordsOf(res), DB = { finances: [], categories: [], objectifs: [], investissements: [], budgets: {} };
  const kinds = Object.fromEntries(rec.savingsRows.filter(r => r.sheet === '📊 Budget').map(r => [r.nom, r.kind]));
  assert.equal(kinds['Épargne de précaution'], 'epargne'); assert.equal(kinds['Investissement bourse'], 'bourse'); assert.equal(kinds['Bourse Enfant'], 'bourse-enfant');
  P.applyImport(DB, rec, { file: 'x.xlsx' });
  const c = n => DB.categories.find(x => x.nom === n);
  assert.deepEqual([c('Épargne de précaution').type, c('Épargne de précaution').groupe], ['Épargne', 'Épargne']);
  assert.deepEqual([c('Investissement bourse').type, c('Investissement bourse').groupe], ['Épargne', 'Investissement Bourse']);
  assert.deepEqual([c('Bourse Enfant').type, c('Bourse Enfant').groupe], ['Épargne', 'Épargne']);      /* bourse d'enfant ≠ investissement bourse */
  const tx = DB.finances.find(f => f.libelle === 'Versement bourse'); assert.equal(tx.type, 'Épargne');
});

test('règle « aucune dépense d’électricité » : écartée par défaut (catégorie ET écriture), autorisable', async () => {
  const res = await lumenaBook(), rec = recordsOf(res);
  assert.ok(!rec.cat.some(c => /electricite|électricité/i.test(c.nom)));
  assert.ok(!rec.tx.some(t => /CIE|lectricit/i.test(t.cat + t.libelle)));
  assert.ok(rec.skipped.filter(s => /électricité/.test(s.reason)).length >= 2);
  const allowed = recordsOf(res, { allowElectricity: true });
  assert.ok(allowed.cat.some(c => /lectricit/i.test(c.nom)));
});

test('« Budget N+1 (Comparatif) » et plan par années : jamais importés d’office (budget actuel intact, signalés à assigner)', async () => {
  const res = await lumenaBook();
  const cmp = res.sheets[2], plan = res.sheets[3];
  const mc = P.mapSheet(cmp), mp = P.mapSheet(plan);
  assert.equal(mc.preset, 'skip'); assert.match(mc.note, /à assigner à la main/); assert.deepEqual(mc.cols, {});
  assert.equal(mp.preset, 'skip'); assert.deepEqual(mp.cols, {});
  const DB = { finances: [], categories: [], objectifs: [], investissements: [], budgets: {} };
  P.applyImport(DB, recordsOf(res), { file: 'x.xlsx' });
  assert.equal(DB.categories.find(c => c.nom === 'Loyer').budget, 150000);              /* pas 160000 (2028) */
  assert.equal(DB.categories.find(c => c.nom === 'Épargne de précaution').budget, 60000);
});
