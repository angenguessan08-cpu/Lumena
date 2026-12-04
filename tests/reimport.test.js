'use strict';
/* Non-régression « réimport » : l'utilisateur modifie son Excel (budgets moyens mensuels, épargne, enveloppes, saisie, investissements),
   supprime / remplace les données dans l'application et réimporte. Aucune ancienne valeur ne doit subsister, aucune vue ne doit l'afficher.
   Partie 1 : moteur pur (toujours exécutée). Partie 2 : application complète dans jsdom (ignorée si jsdom absent). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '..', 'docs', 'import-parser.js'));
const B = require(path.join(__dirname, '..', 'docs', 'backup.js'));
const { XLSX, sheetFromRows, F, MOIS } = require('./make-workbook');
const { bootApp, available } = require('./helpers/boot-app');

const ENVS = ['Achat Véhicule', 'Frais Usage Véhicule', 'Dotation & Régul. Terrain', 'Mise en Valeur Terrain', 'Réserve Imprévu'];
/* v1 = fichier initial ; v2 = le même fichier après modification des montants (valeurs en cache à jour, comme après un enregistrement Excel) */
const V1 = { loyer: 150000, salaire: 600000, precaution: 60000, bourse: 40000, bourseEnfant: 30000, env: [100000, 35000, 50000, 45000, 25000], txLoyer: 150000, txBE: 30000, invAct: 500000, invVal: 520000 };
const V2 = { loyer: 175000, salaire: 650000, precaution: 80000, bourse: 55000, bourseEnfant: 33000, env: [120000, 38000, 52000, 47000, 29000], txLoyer: 175000, txBE: 33000, invAct: 560000, invVal: 610000 };

function book(v) {
  const rows = [['Salaire', 'Revenu', v.salaire], ['Loyer', 'Dépense Fixe', v.loyer], ['Épargne de précaution', 'Épargne', v.precaution], ['Investissement bourse', 'Épargne', v.bourse], ['Bourse Enfant', 'Épargne', v.bourseEnfant], ...ENVS.map((n, i) => [n, 'Projet', v.env[i]])];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['TABLEAU DE BORD'], [], ['Indicateur', 'Valeur'], ['Loyer prévu', F("INDEX('📊 Budget'!N:N,MATCH(\"Loyer\",'📊 Budget'!A:A,0))", v.loyer)]]), '🏠 Dashboard');
  const bud = [['BUDGET MENSUEL'], ['Budgets moyens mensuels'], [], [], [], ['Catégorie', 'Nature', ...MOIS, 'Prévu (moy.)']];
  rows.forEach(([n, nat, m], i) => bud.push([n, nat, ...MOIS.map(() => m), F(`IFERROR(AVERAGE(C${7 + i}:N${7 + i}),0)`, m)]));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(bud), '📊 Budget');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['SAISIE'], [], [], ['Date', 'Type', 'Catégorie', 'Libellé', 'Montant', 'Statut'],
    ['2027-01-05', 'Revenu', 'Salaire', 'Salaire janvier', v.salaire, '✅ Payé'], ['2027-01-06', 'Dépense Fixe', 'Loyer', 'Loyer janvier', v.txLoyer, '✅ Payé'],
    ['2027-01-08', 'Épargne', 'Bourse Enfant', 'Versement bourse', v.txBE, '✅ Payé'], ['2027-01-09', 'Dépense Variable', 'Alimentation', 'Courses', 20000, '✅ Payé'], ['2027-01-09', 'Dépense Variable', 'Alimentation', 'Courses', 20000, '✅ Payé']]), '📝 Saisie');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['Actif', 'Type', 'Montant investi', 'Valeur actuelle', 'Date'], ['BRVM ETF', 'Actions', v.invAct, v.invVal, '2027-01-02']]), '📈 Investissements');
  return P.parseFile(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true }), 'BUDGET_MENSUEL.xlsx', { XLSX });
}
const recOf = res => P.mergeRecords(res.sheets.map(s => P.buildRecords(s, P.mapSheet(s).cols, {})));
const freshDb = () => ({ seeded: 1, profile: { nom: 'Awa' }, categories: [], finances: [] });
const CTX = (mode, n) => ({ mode, file: 'BUDGET_MENSUEL.xlsx', uid: (() => { let i = 0; return () => 'id' + n + '_' + (++i); })() });
const byName = (DB, n) => DB.categories.find(c => c.nom === n);
const OLD = [V1.loyer, V1.salaire, V1.precaution, V1.bourse, V1.bourseEnfant, ...V1.env, V1.invAct, V1.invVal];
const stale = DB => OLD.filter(o => !Object.values(V2).flat().includes(o) && JSON.stringify({ c: DB.categories, f: DB.finances, i: DB.investissements, b: DB.budgets, o: DB.objectifs }).match(new RegExp('[:\\[,]' + o + '[,}\\]]')));

function assertV2(DB) {
  assert.equal(byName(DB, 'Loyer').budget, V2.loyer);
  assert.equal(byName(DB, 'Épargne de précaution').budget, V2.precaution);
  assert.equal(byName(DB, 'Investissement bourse').budget, V2.bourse);
  assert.equal(byName(DB, 'Bourse Enfant').budget, V2.bourseEnfant);
  ENVS.forEach((n, i) => assert.equal(byName(DB, n).budget, V2.env[i], n));
  const f = (lib) => DB.finances.filter(x => x.libelle === lib);
  assert.deepEqual(f('Loyer janvier').map(x => x.montant), [V2.txLoyer]);
  assert.deepEqual(f('Versement bourse').map(x => x.montant), [V2.txBE]);
  assert.deepEqual(f('Salaire janvier').map(x => x.montant), [V2.salaire]);
  assert.equal(f('Courses').length, 2, 'deux lignes identiques du fichier = deux écritures');
  assert.equal(DB.investissements.length, 1); assert.equal(DB.investissements[0].investi, V2.invAct); assert.equal(DB.investissements[0].valeur, V2.invVal);
  assert.equal(DB.finances.length, 5);
  assert.deepEqual(stale(DB), [], 'aucune ancienne valeur ne subsiste');
}

test('mode « Mise à jour » : les montants modifiés écrasent les anciens (budgets, épargne, enveloppes, saisie, investissements) sans doublon', async () => {
  const DB = freshDb();
  P.applyImport(DB, recOf(await book(V1)), CTX('update', 1));
  assert.equal(byName(DB, 'Loyer').budget, V1.loyer); assert.equal(DB.finances.length, 5);
  const r = P.applyImport(DB, recOf(await book(V2)), CTX('update', 2));
  assertV2(DB);
  assert.equal(r.summary.txUpd, 3); assert.equal(r.summary.invUpd, 1);
  assert.equal(r.summary.tx, 0, 'aucune écriture ajoutée : les lignes modifiées sont mises à jour, pas dupliquées');
  /* annuler la mise à jour rétablit exactement l'état v1 */
  assert.ok(P.undoBatch(DB, r.batch));
  assert.equal(byName(DB, 'Loyer').budget, V1.loyer); assert.deepEqual(DB.finances.filter(x => x.libelle === 'Loyer janvier').map(x => x.montant), [V1.txLoyer]);
  assert.equal(DB.investissements[0].valeur, V1.invVal); assert.equal(byName(DB, 'Mise en Valeur Terrain').budget, V1.env[3]);
});

test('réimporter deux fois le même fichier en « Mise à jour » : idempotent', async () => {
  const DB = freshDb(), rec = recOf(await book(V2));
  P.applyImport(DB, rec, CTX('update', 1)); const snap = JSON.stringify(DB.finances.map(x => [x.date, x.cat, x.montant]));
  const r = P.applyImport(DB, recOf(await book(V2)), CTX('update', 2));
  assert.equal(r.summary.txUpd + r.summary.invUpd + r.summary.tx + r.summary.inv, 0);
  assert.equal(JSON.stringify(DB.finances.map(x => [x.date, x.cat, x.montant])), snap);
});

test('ancien mode « fusion » (sans mise à jour) : budgets mis à jour mais les écritures modifiées restent en l’état (c’était la cause des anciennes valeurs)', async () => {
  const DB = freshDb();
  P.applyImport(DB, recOf(await book(V1)), CTX('merge', 1));
  P.applyImport(DB, recOf(await book(V2)), CTX('merge', 2));
  assert.equal(byName(DB, 'Loyer').budget, V2.loyer);
  assert.ok(DB.finances.filter(x => x.libelle === 'Loyer janvier').length === 2, 'fusion : ancienne ET nouvelle écriture coexistent');
});

test('remplacement : purge complète puis import = uniquement les nouvelles valeurs, un seul lot, marqueurs de migration conservés', async () => {
  const DB = freshDb();
  P.applyImport(DB, recOf(await book(V1)), CTX('update', 1));
  DB.epargne = { year: '2027', solde: 999 }; DB.projets = [{ id: 'p1', titre: 'ancien' }]; DB.budgets = { 2030: { Loyer: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] } }; DB.mig9Undo = { vieux: 1 };
  DB.profile.epargneSolde = 4242; DB.profile.budget = 777;
  const fresh = B.purgeDb(DB); B.replaceDb(DB, fresh);
  assert.deepEqual(Object.keys(DB).sort(), ['mig11', 'mig7', 'mig8', 'mig9', 'profile', 'seed2', 'seed3', 'seed4', 'seeded'].sort());
  assert.equal(DB.seed4, 1); assert.equal(DB.profile.nom, 'Awa'); assert.equal(DB.profile.epargneSolde, 0); assert.equal(DB.profile.budget, undefined);
  P.applyImport(DB, recOf(await book(V2)), CTX('update', 2));
  assertV2(DB); assert.equal(DB.imp15.length, 1); assert.equal(DB.epargne, undefined); assert.equal(DB.projets, undefined);
});

/* ------------------------------------------------------------------------------------------------ application complète */
test('application : purge + réimport, mise à jour, propagation immédiate aux vues, aucune migration de démarrage qui réinjecte l’ancien', { skip: !available && 'jsdom non installé', timeout: 90000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A;
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant historique'); }
    const recJSON = async v => JSON.stringify(recOf(await book(v)));
    const imp = (json, mode) => JSON.parse(w.eval(`(()=>{const r=FileImportParser.applyImport(DB,JSON.parse(${JSON.stringify(json)}),{uid,file:'BUDGET_MENSUEL.xlsx',mode:'${mode}'});save();refreshAllViews();return JSON.stringify(r.summary)})()`));

    /* 0. save() doit rester enveloppée (historique + invalidation des mémos) malgré le stockage étendu */
    const r0 = w.eval('DATA_REV'); w.eval("DB.finances=DB.finances||[];DB.finances.push({id:'zz',date:'2027-01-01',type:'Dépense Variable',cat:'X',libelle:'t',montant:1});save()");
    assert.ok(w.eval('DATA_REV') > r0, 'save() incrémente DATA_REV'); assert.ok(w.eval('HIST.journal.length') > 0, 'save() alimente l’historique');

    /* 1. données initiales (v1), puis un compte « sale » : historique, groupes perso, résidus */
    imp(await recJSON(V1), 'update');
    w.eval("DB.epargne={year:'2027',solde:999};DB.projets=[{id:'pp',titre:'RESIDU'}];ccWrite({groups:['GroupeResidu'],cats:[]});");
    await go('categories'); assert.match($('#main').textContent, /150\s?000/);
    assert.ok(w.localStorage.getItem('lumina.hist.' + w.eval('ME.id')), 'journal d’historique présent');

    /* 2. mise à jour (v2) : les vues affichent les nouveaux montants immédiatement */
    const s2 = imp(await recJSON(V2), 'update'); assert.equal(s2.txUpd, 3);
    assert.equal(w.eval("list('categories').find(c=>c.nom==='Loyer').budget"), V2.loyer);
    await go('categories'); assert.match($('#main').textContent, /175\s?000/); assert.doesNotMatch($('#main').textContent, /(^|\D)150\s?000(\D|$)/);
    assert.deepEqual(JSON.parse(w.eval("JSON.stringify(list('finances').filter(f=>f.libelle==='Loyer janvier').map(f=>f.montant))")), [V2.txLoyer]);   /* la page Finances filtre sur le mois courant : on contrôle la donnée */
    await go('investissements'); assert.match($('#main').textContent, /610\s?000/); assert.doesNotMatch($('#main').textContent, /520\s?000/);

    /* 3. purge : plus rien en stockage, en mémoire, dans l'historique ; marqueurs gardés */
    w.eval('purgeUserData()'); const id = w.eval('ME.id');
    const stored = JSON.parse(w.localStorage.getItem('lumina.data.' + id));
    const MARK = ['seeded', 'seed2', 'seed3', 'seed4', 'mig7', 'mig8', 'mig9', 'mig9Off', 'mig11', 'mig12rel', 'mig13', 'profile'];
    assert.deepEqual(Object.keys(stored).filter(k => !MARK.includes(k)), [], 'après purge : uniquement profil + marqueurs de migration, aucune donnée');
    assert.ok(['seed2', 'seed3', 'seed4', 'mig7'].every(k => stored[k]));
    assert.equal(w.localStorage.getItem('lumina.hist.' + id), null, 'journal d’historique supprimé');
    assert.equal(w.eval('HIST.journal.length'), 0); assert.equal(w.eval("Object.keys(DB).includes('imp15')"), false);
    assert.deepEqual(JSON.parse(w.eval('JSON.stringify(ccMine())')), { groups: [], cats: [] });
    assert.equal(w.eval("list('finances').length"), 0);
    await go('dash'); await go('categories'); assert.doesNotMatch($('#main').textContent, /175\s?000|150\s?000/);
    w.eval('undoLast()');   /* « Annuler la dernière action » ne doit rien ressusciter */
    assert.equal(w.eval("list('finances').length"), 0);

    /* 4. réimport après purge : uniquement v2 ; puis les migrations de démarrage ne réinjectent rien */
    imp(await recJSON(V2), 'update');
    const before = JSON.parse(w.eval('JSON.stringify(DB)'));
    w.eval('migrate4();migrate2();'); const after = JSON.parse(w.eval('JSON.stringify(DB)'));
    const diff = Object.keys({ ...before, ...after }).filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    assert.deepEqual(diff.filter(k => ['finances', 'budgets', 'epargne', 'projets', 'bourse', 'objectifs', 'investissements'].includes(k)), [], 'migrate2/4 ne réinjectent aucune donnée après une purge (clés modifiées : ' + diff + ')');
    /* la taxonomie standard peut ajouter des catégories STRUCTURELLES à budget 0 ; les catégories importées, elles, ne bougent pas */
    before.categories.forEach((c, i) => assert.deepEqual(after.categories[i], c, 'catégorie importée intacte : ' + c.nom));
    after.categories.slice(before.categories.length).forEach(c => assert.equal(c.budget || 0, 0, 'catégorie ajoutée par la taxonomie : budget 0 (' + c.nom + ')'));
    assert.equal(w.eval("list('finances').length"), 5); assert.equal(w.eval("list('categories').find(c=>c.nom==='Loyer').budget"), V2.loyer);

    /* 5. pas de données utilisateur dans le cache du service worker */
    const sw = require('fs').readFileSync(path.join(__dirname, '..', 'docs', 'service-worker.js'), 'utf8');
    assert.match(sw, /lumina-v48/); assert.match(sw, /jamais de données utilisateur dans le cache/);
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});
