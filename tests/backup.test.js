'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const B = require(path.join(__dirname, '..', 'docs', 'backup.js'));
const P = require(path.join(__dirname, '..', 'docs', 'import-parser.js'));
const { XLSX } = require('./make-workbook');

const sampleDB = () => ({
  profile: { nom: 'Awa', lang: 'fr' },
  categories: [{ id: 'c1', nom: 'Loyer', type: 'Dépense Fixe', groupe: 'Besoins', budget: 120000 }, { id: 'c2', nom: 'Réserve Imprévu', type: 'Dépense Occasionnelle', groupe: 'Projets & Enveloppes', budget: 25000 }, { id: 'c3', nom: 'Épargne de précaution', type: 'Épargne', groupe: 'Épargne', budget: 50000 }],
  finances: [{ id: 'f1', date: '2026-01-05', type: 'Dépense Fixe', cat: 'Loyer', libelle: 'Loyer janvier', montant: 120000, statut: '✅ Payé', note: '' }, { id: 'f2', date: '2026-01-31', type: 'Épargne', cat: 'Épargne de précaution', libelle: 'Versement', montant: 50000, statut: '✅ Payé', note: 'é accentué, "guillemets"' }],
  objectifs: [{ id: 'o1', nom: 'Bourse Enfant', cible: 1200000, depuis: '2026-01-01', cat: '' }],
  investissements: [{ id: 'i1', actif: 'Action SIB', type: 'Actions', investi: 300000, valeur: 340000, dividendes: 12000, date: '2025-06-10' }],
  budgets: { '2027': { 'Réserve Imprévu': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(x => x * 1000) } },
  projets: [{ id: 'p1', nom: 'Terrain', statut: 'En cours' }], notes: [{ id: 'n1', titre: 'Idée' }]
});

test('JSON chiffré : aller-retour sans perte ; mauvais mot de passe et altération refusés', async () => {
  const DB = sampleDB(), snap = B.buildSnapshot({ DB, user: { nom: 'Awa', role: 'admin' }, version: 'test' });
  const file = await B.encryptBackup(snap, 'motdepasse-solide');
  const txt = JSON.stringify(file);
  assert.ok(!txt.includes('Loyer') && !txt.includes('Awa'));                 /* rien en clair */
  const back = await B.decryptBackup(txt, 'motdepasse-solide');
  assert.deepEqual(back.db, snap.db); assert.equal(back.counts.finances, 2);
  await assert.rejects(B.decryptBackup(txt, 'mauvais-mot-de-passe'), /incorrect ou fichier altéré/);
  const tampered = JSON.parse(txt); tampered.ct = tampered.ct.slice(0, -8) + 'AAAAAAAA';
  await assert.rejects(B.decryptBackup(tampered, 'motdepasse-solide'), /incorrect ou fichier altéré/);
  await assert.rejects(B.decryptBackup('{"x":1}', 'a'), /pas une sauvegarde LUMINA/);
  await assert.rejects(B.encryptBackup(snap, 'court'), /8 caractères/);
});

test('aucun secret exporté ; l’historique d’annulation n’est pas sauvegardé', () => {
  const snap = B.buildSnapshot({ DB: { ...sampleDB(), imp15: [{ id: 'x' }] } });
  assert.ok(!JSON.stringify(snap).includes('sk-'));
  assert.equal(snap.db.imp15, undefined);
});

test('restauration : état identique, copie de l’état précédent pour annuler, sauvegarde invalide refusée', async () => {
  const src = sampleDB(), snap = await B.decryptBackup(await B.encryptBackup(B.buildSnapshot({ DB: src }), 'motdepasse-solide'), 'motdepasse-solide');
  const live = { finances: [{ id: 'x' }], autre: 1 };
  const before = B.restoreInto(live, snap);
  assert.deepEqual(live, src); assert.deepEqual(before, { finances: [{ id: 'x' }], autre: 1 });
  B.replaceDb(live, before); assert.deepEqual(live, { finances: [{ id: 'x' }], autre: 1 });    /* annulation */
  assert.throws(() => B.restoreInto({}, { app: 'LUMINA', db: { finances: 'oops' } }), /doit être une liste/);
  assert.throws(() => B.restoreInto({}, { app: 'autre', db: {} }), /invalide/);
});

test('export Excel : relu par l’explorateur, les données financières sont restituées à l’identique', async () => {
  const DB = sampleDB();
  const buf = XLSX.write(B.buildWorkbook(XLSX, DB), { type: 'buffer', bookType: 'xlsx' });
  const res = await P.parseFile(buf, 'export.xlsx', { XLSX });
  assert.deepEqual(res.sheets.map(s => s.name), ['Catégories', 'Saisie', 'Objectifs', 'Investissements', 'Plan mensuel 2027']);
  const rec = P.mergeRecords(res.sheets.map(s => P.buildRecords(s, P.mapSheet(s).cols)));
  const out = { finances: [], categories: [], objectifs: [], investissements: [], budgets: {} };
  P.applyImport(out, rec, { file: 'export.xlsx' });
  const pick = (a, ks) => a.map(o => Object.fromEntries(ks.map(k => [k, o[k]])));
  const byNom = (a, b) => a.nom.localeCompare(b.nom);
  assert.deepEqual(pick(out.categories, ['nom', 'budget']).sort(byNom), pick(DB.categories, ['nom', 'budget']).sort(byNom));
  assert.deepEqual(pick(out.finances, ['date', 'cat', 'libelle', 'montant']), pick(DB.finances, ['date', 'cat', 'libelle', 'montant']));
  assert.deepEqual(pick(out.objectifs, ['nom', 'cible']), [{ nom: 'Bourse Enfant', cible: 1200000 }]);
  assert.deepEqual(pick(out.investissements, ['actif', 'investi', 'valeur', 'dividendes', 'date']), [{ actif: 'Action SIB', investi: 300000, valeur: 340000, dividendes: 12000, date: '2025-06-10' }]);
  assert.deepEqual(out.budgets['2027']['Réserve Imprévu'], DB.budgets['2027']['Réserve Imprévu']);
  assert.equal(out.categories.find(c => c.nom === 'Réserve Imprévu').groupe, 'Projets & Enveloppes');
});
