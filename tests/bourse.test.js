'use strict';
/* Bourse & dividendes : classeur « type LUMENA » avec la bourse sous toutes ses formes (Saisie, 🏦 Épargne à plusieurs tableaux, Budget, Feuil1 avec #VALUE!).
   Cause des pertes constatées : dividendes CIE / SODECI écartés par la règle « électricité », tableaux d'un même onglet jamais lus (objectifs au-dessus
   d'un tableau mensuel), cellules en erreur = lignes rejetées, « Dividente » / « Epargne de Bourse » non rattachés aux catégories attendues. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '..', 'docs', 'import-parser.js'));
const { XLSX, sheetFromRows, MOIS } = require('./make-workbook');

const ERR = { t: 'e', v: 15, w: '#VALUE!' };   /* #VALUE! */
async function book() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['SAISIE 2027'], [], [], ['Date', 'Type', 'Catégorie', 'Libellé', 'Montant', 'Statut'],
    ['2027-01-08', 'Épargne', 'Investissement bourse', 'Bourse Enfant', 30000, '✅ Payé'],
    ['2027-03-10', 'Revenu', 'Investissement bourse', 'Dividente CIE', 42000, '✅ Payé'],
    ['2027-03-11', 'Revenu', 'Investissement bourse', 'Dividente ECOBANK', 18000, '✅ Payé'],
    ['2027-03-12', 'Revenu', 'Investissement bourse', 'Dividende NSIA', 12000, '✅ Payé'],
    ['2027-03-13', 'Revenu', 'Investissement bourse', 'DIVIDENTE SIB', 9000, '✅ Payé'],
    ['2027-03-14', 'Revenu', 'Investissement BOURSE', 'Dividente Sonatel', 55000, '✅ Payé'],
    ['2027-04-02', 'Revenu', 'Dividente', 'Dividente Nestlé', 7000, '✅ Payé'],
    ['2027-04-03', 'Revenu', 'Dividente', 'Dividente SODECI', 6000, '✅ Payé'],
    ['2027-05-04', 'Épargne', 'Épargne', 'Epargne de Bourse', 25000, '✅ Payé'],
    ['2027-05-05', 'Épargne', 'Dividente', 'Dividente réinvestie SIB', 5000, '✅ Payé'],
    ['2027-01-07', 'Dépense Fixe', 'Logement et énergie', 'Facture CIE électricité', 21000, '✅ Payé']]), '📝 Saisie');
  /* « 🏦 Épargne » : objectifs (en-tête à 2 mots-clés) PUIS tableaux mensuels (plus de mots-clés) : un seul en-tête ne suffit pas */
  const mensuel = (rows) => [['Catégorie', 'Prévu Mensuel', ...MOIS], ...rows.map(([n, p]) => [n, p, ...MOIS.map(() => p)])];
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['ÉPARGNE 2027'], [], [], ['Objectif', 'Cible (FCFA)', 'Épargné à ce jour', 'Reste à épargner'],
    ['Épargne de précaution', 3000000, 1200000, 1800000], ['Bourse Enfant', 1500000, 350000, 1150000], ['Épargne de projet', 2000000, 500000, 1500000], [],
    ['Suivi mensuel — épargne'], ...mensuel([['Bourse', 40000], ['Dividente', 15000]]), [],
    ['Suivi mensuel — revenus'], ...mensuel([['Investissement bourse', 20000], ['Dividente', 10000]])]), '🏦 Épargne');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['BUDGET MENSUEL 2027'], [], [], [], [], ['Catégorie', 'Nature', ...MOIS, 'Prévu (moy.)'],
    ['Investissement bourse', 'Épargne / Invest.', ...MOIS.map(() => 40000), { t: 'n', f: 'AVERAGE(C7:N7)', v: 40000 }],
    ['Dividente', 'Revenu', ...MOIS.map(() => 12000), { t: 'n', f: 'AVERAGE(C8:N8)', v: 12000 }]]), '📊 Budget');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['Libellé', ...MOIS],
    ['Epargne pour Bourse Rente Noah', ...MOIS.map(() => 10000)], ['Epargne pour Bourse Croissance', ERR, ...MOIS.slice(1).map(() => 5000)],
    ['DIVIDENTE', ...MOIS.map(() => 3000)], ['Bourse', ERR, ERR, ...MOIS.slice(2).map(() => 8000)], ['Bourse Rente Noah', ...MOIS.map(() => 4000)], ['Bourse Croissance', ERR]]), 'Feuil1');
  return P.parseFile(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true }), 'BUDGET_BOURSE.xlsx', { XLSX });
}
const recordsOf = res => P.mergeRecords(res.sheets.map(s => P.buildRecords(s, P.mapSheet(s).cols, {})));
const byName = (res, n) => res.sheets.find(s => s.name === n);

test('« 🏦 Épargne » : chaque tableau de l’onglet est lu (objectifs + tableaux mensuels), numéros de ligne d’origine conservés', async () => {
  const res = await book(), names = res.sheets.map(s => s.name);
  assert.ok(names.includes('🏦 Épargne') && names.includes('🏦 Épargne › tableau 2') && names.includes('🏦 Épargne › tableau 3'), names.join(' | '));
  const obj = byName(res, '🏦 Épargne'), m2 = byName(res, '🏦 Épargne › tableau 2');
  assert.equal(P.mapSheet(obj).preset, 'obj'); assert.equal(P.mapSheet(m2).preset, 'plan');
  assert.equal(obj.metadata.headerRow, 4); assert.ok(m2.metadata.headerRow > 9);
  assert.equal(res.sheets.filter(s => s.name.startsWith('📝')).length, 1, 'les onglets à un seul tableau ne sont pas découpés');
});

test('objectif « Bourse Enfant » (cible 1 500 000) lu aux côtés d’Épargne de précaution et d’Épargne de projet', async () => {
  const rec = recordsOf(await book());
  const be = rec.obj.find(o => o.nom === 'Bourse Enfant');
  assert.ok(be, JSON.stringify(rec.obj.map(o => o.nom))); assert.equal(be.cible, 1500000); assert.equal(be.deja, 350000);
  ['Épargne de précaution', 'Épargne de projet'].forEach(n => assert.ok(rec.obj.some(o => o.nom === n), n));
  const DB = { categories: [], finances: [], objectifs: [] }; P.applyImport(DB, rec, { uid: (() => { let i = 0; return () => 'u' + ++i; })() });
  const g = DB.objectifs.find(o => o.nom === 'Bourse Enfant'); assert.equal(g.cible, 1500000); assert.equal(g.deja, 350000); assert.equal(g.mot, 'enfant');
});

test('dividendes : « Dividente » / « Dividende » / « DIVIDENTE » ⇒ catégorie Dividendes (Revenu), y compris CIE et SODECI (ne sont pas de l’électricité)', async () => {
  const rec = recordsOf(await book()), divs = rec.tx.filter(t => t.cat === 'Dividendes');
  assert.deepEqual(divs.map(t => t.libelle).sort(), ['DIVIDENTE SIB', 'Dividende NSIA', 'Dividente CIE', 'Dividente ECOBANK', 'Dividente Nestlé', 'Dividente SODECI', 'Dividente Sonatel']);
  divs.forEach(t => assert.equal(t.type, 'Revenu', t.libelle));
  assert.equal(divs.reduce((a, t) => a + t.montant, 0), 42000 + 18000 + 12000 + 9000 + 55000 + 7000 + 6000);
  assert.ok(!rec.skipped.some(s => /lectricit/.test(s.reason) && /Saisie/.test(s.sheet) && s.row === 6), 'le dividende CIE n’est pas écarté');
  assert.ok(!rec.tx.some(t => /Facture CIE/.test(t.libelle)), 'la vraie dépense d’électricité reste exclue');
});

test('flux d’investissement : Investissement bourse / Epargne de Bourse / dividende réinvesti (type Épargne) ⇒ catégorie « Investissement bourse »', async () => {
  const rec = recordsOf(await book()), flux = rec.tx.filter(t => t.type === 'Épargne');
  assert.deepEqual(flux.map(t => t.libelle).sort(), ['Bourse Enfant', 'Dividente réinvestie SIB', 'Epargne de Bourse']);
  flux.forEach(t => assert.equal(t.cat, 'Investissement bourse', t.libelle));
  const DB = { categories: [], finances: [] }; P.applyImport(DB, rec, { uid: (() => { let i = 0; return () => 'u' + ++i; })() });
  const cat = n => DB.categories.find(c => c.nom === n);
  assert.deepEqual([cat('Investissement bourse').type, cat('Investissement bourse').groupe], ['Épargne', 'Investissement Bourse']);
  assert.deepEqual([cat('Dividendes').type, cat('Dividendes').groupe], ['Revenu', 'Revenus']);
});

test('budgets moyens mensuels : Investissement bourse (Épargne / Invest.) et Dividente (Revenu → Dividendes) depuis 📊 Budget', async () => {
  const rec = recordsOf(await book());
  const fromBudget = rec.cat.filter(c => c.sheet === '📊 Budget');
  const ib = fromBudget.find(c => c.nom === 'Investissement bourse'), dv = fromBudget.find(c => c.nom === 'Dividendes');
  assert.equal(ib.budget, 40000); assert.equal(ib.type, 'Épargne'); assert.equal(dv.budget, 12000); assert.equal(dv.type, 'Revenu'); assert.equal(dv.groupe, 'Revenus');
  assert.ok(rec.savingsRows.some(r => r.nom === 'Investissement bourse' && r.kind === 'bourse'));
  assert.ok(!rec.savingsRows.some(r => r.nom === 'Dividendes'), 'un dividende est un revenu, pas une ligne d’épargne');
  /* tableaux mensuels de « 🏦 Épargne » : Bourse et Dividente avec leur Prévu Mensuel */
  assert.equal(rec.cat.find(c => c.sheet.startsWith('🏦 Épargne') && c.nom === 'Bourse').budget, 40000);
  assert.equal(rec.cat.find(c => c.sheet.startsWith('🏦 Épargne') && c.nom === 'Dividendes').budget, 15000);
});

test('#VALUE! : lu comme 0 avec avertissement informatif, jamais de ligne perdue (Feuil1)', async () => {
  const res = await book();
  assert.ok(res.warnings.some(w => /Feuil1/.test(w) && /#VALUE!/.test(w) && /comme 0/.test(w) && /pas bloqué/.test(w)), res.warnings.join(' / '));
  const f1 = byName(res, 'Feuil1'); assert.equal(f1.metadata.errors.count, 4);
  const rec = recordsOf(res), f = rec.cat.filter(c => c.sheet === 'Feuil1').map(c => c.nom);
  ['Epargne pour Bourse Rente Noah', 'Epargne pour Bourse Croissance', 'Dividendes', 'Bourse', 'Bourse Rente Noah', 'Bourse Croissance'].forEach(n => assert.ok(f.includes(n), n + ' | ' + f));
  const bc = rec.cat.find(c => c.sheet === 'Feuil1' && c.nom === 'Bourse Croissance');
  assert.equal(bc.budget, null, 'ligne dont tous les montants sont en erreur : importée, sans écraser un budget existant');
  assert.ok(rec.plan.find(p => p.sheet === 'Feuil1' && p.nom === 'Bourse').months.slice(0, 2).every(v => v === 0), 'cellules en erreur = 0 dans le plan mensuel');
  const DB = { categories: [{ id: 'x', nom: 'Bourse Croissance', type: 'Épargne', groupe: 'Investissement Bourse', budget: 7777 }], finances: [] };
  P.applyImport(DB, rec, { uid: (() => { let i = 0; return () => 'u' + ++i; })() });
  assert.equal(DB.categories.find(c => c.nom === 'Bourse Croissance').budget, 7777);
});

test('compteur « Bourse & Dividendes » avant validation', async () => {
  const bs = P.bourseSummary(recordsOf(await book()));
  assert.equal(bs.dividendes, 7); assert.equal(bs.montantDividendes, 149000);
  assert.ok(bs.flux >= 3 && bs.budgets >= 8 && bs.objectifs >= 1, JSON.stringify(bs));
  assert.equal(bs.total, bs.dividendes + bs.flux + bs.budgets + bs.objectifs);
});
