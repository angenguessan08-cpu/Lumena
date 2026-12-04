'use strict';
/* Moteur d'import adaptatif : (a) enveloppes avec budget moyen mensuel et 0 écriture affichées tout de suite dans « Projets & Enveloppes »,
   (b) fichier utilisateur totalement différent avec colonnes inconnues → champs personnalisés auto-créés, (c) réimport après changement de montants :
   toutes les vues sont rafraîchies, sans donnée fantôme. Les parties « page » sont ignorées sans jsdom (npm i --no-save jsdom). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '..', 'docs', 'import-parser.js'));
const { XLSX, sheetFromRows, MOIS } = require('./make-workbook');
const { bootApp, available } = require('./helpers/boot-app');

const uidGen = () => { let i = 0; return () => 'u' + ++i; };
const recOf = res => P.mergeRecords(res.sheets.map(s => { const m = P.mapSheet(s); return P.buildRecords(s, m.cols, {}); }));
const toBuf = wb => XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true });

/* Classeur type LUMENA : onglet « ⚙ Catégories » (liste de référence, en-tête décalé, emoji) — les enveloppes n'ont AUCUNE écriture */
async function envBook(budgets) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['⚙ CATÉGORIES & BUDGETS'], [], [], ['Catégorie', 'Nature', 'Groupe', 'Prévu (moy.)'],
    ['Achat Véhicule', 'Dépense Occasionnelle', 'Projets & Enveloppes', budgets.av],
    ['Frais Usage Véhicule', 'Dépense Occasionnelle', 'Projets & Enveloppes', 90000],
    ['Dotation & Régul. Terrain', 'Dépense Occasionnelle', 'Projets & Enveloppes', 60000],
    ['Mise en Valeur Terrain', 'Dépense Occasionnelle', 'Projets & Enveloppes', { t: 'e', v: 42, w: '#N/A' }],
    ['Réserve Imprévu', 'Dépense Occasionnelle', 'Projets & Enveloppes', 30000],
    ['Mon projet perso', 'Dépense Occasionnelle', 'Projets & Enveloppes', ''],
    ['Total', '', '', 400000]]), '⚙ Catégories');
  return P.parseFile(toBuf(wb), 'CLASSEUR.xlsx', { XLSX });
}

test('(a) liste de référence sans écriture : enveloppes + budget moyen mensuel créés, même à 0 réalisé ; pas de ligne de total', async () => {
  const rec = recOf(await envBook({ av: 150000 }));
  const names = rec.cat.map(c => c.nom);
  ['Achat Véhicule', 'Frais Usage Véhicule', 'Dotation & Régul. Terrain', 'Mise en Valeur Terrain', 'Réserve Imprévu', 'Mon projet perso'].forEach(n => assert.ok(names.includes(n), n + ' — ' + names.join('|')));
  assert.ok(!names.some(n => /^total/i.test(n)));
  const DB = { categories: [], finances: [] }; P.applyImport(DB, rec, { uid: uidGen(), file: 'CLASSEUR.xlsx', mode: 'update' });
  const c = n => DB.categories.find(x => x.nom === n);
  assert.equal(c('Achat Véhicule').budget, 150000); assert.equal(c('Achat Véhicule').groupe, 'Projets & Enveloppes'); assert.equal(c('Frais Usage Véhicule').budget, 90000);
  assert.equal(c('Mise en Valeur Terrain').budget, 0, '#N/A → 0 sans bloquer la ligne'); assert.ok(c('Mon projet perso'), 'catégorie sans aucun montant créée');
  assert.equal(DB.finances.length, 0);
});

test('(a) page « Projets & Enveloppes » : budget affiché, 0 réalisé, plus de « Pas encore dans vos catégories » ; création manuelle et icônes de ligne', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A; const $$ = s => [...w.document.querySelectorAll(s)];
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    w.eval("LANG='fr'");
    const rec = recOf(await envBook({ av: 150000 }));
    w.eval(`FileImportParser.applyImport(DB, JSON.parse(${JSON.stringify(JSON.stringify(rec))}), { uid, file: 'CLASSEUR.xlsx', mode: 'update' }); save(); refreshAllViews();`);
    await go('env18'); const txt = $('#main').textContent;
    ['Achat Véhicule', 'Frais Usage Véhicule', 'Dotation & Régul. Terrain', 'Mise en Valeur Terrain', 'Réserve Imprévu', 'Mon projet perso'].forEach(n => assert.ok(txt.includes(n), n));
    assert.match(txt, /150\s?000/); assert.match(txt, /90\s?000/); assert.doesNotMatch(txt, /Pas encore dans vos catégories/);
    const rowAV = $$('#main tbody tr').find(tr => /Achat Véhicule/.test(tr.textContent)); assert.match(rowAV.textContent, /150\s?000/); assert.match(rowAV.textContent, /\b0\b/);
    /* règle des 3 niveaux : 1 action primaire en haut à droite, icônes avec infobulle sur les lignes */
    assert.ok($$('#main .head .acts button').some(b => /Créer une enveloppe/.test(b.textContent)));
    const icons = [...rowAV.querySelectorAll('button')]; assert.equal(icons.length, 3); icons.forEach(b => assert.ok(b.title && b.getAttribute('aria-label')));
    /* enveloppe absente → bouton « Créer » */
    w.eval("DB.categories=DB.categories.filter(c=>c.nom!=='Réserve Imprévu');save()"); w.eval('render()');
    const mk = $('[data-x19=mkenv][data-n]'); assert.ok(mk && /Pas encore dans vos catégories/.test($('#main').textContent)); mk.click();
    await waitFor(() => !/Pas encore dans vos catégories/.test($('#main').textContent), 'création de l’enveloppe');
    assert.ok(w.eval("DB.categories.some(c=>c.nom==='Réserve Imprévu'&&c.groupe==='Projets & Enveloppes')"));
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});

/* (b) fichier d'un tout autre utilisateur : ni catégories ni colonnes de LUMENA */
async function otherBook() {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['Journal de caisse de la boutique'], [], ['Date', 'Libellé', 'Rubrique', 'Montant', 'Mode de paiement', 'Compte bancaire', 'Bénéficiaire', 'Numéro de reçu', 'Total'],
    ['2027-02-03', 'Achat tissu', 'Fournitures atelier', -45000, 'Mobile Money', 'Compte courant', 'Fournisseur Koné', 'R-001', 1],
    ['2027-02-04', 'Vente robe', 'Ventes boutique', 80000, 'Espèces', 'Caisse', 'Cliente Aya', 'R-002', 2],
    ['2027-02-05', 'Transport', 'Déplacements', -7000, '', 'Compte courant', '', '', 3]]), 'Caisse');
  return P.parseFile(toBuf(wb), 'BOUTIQUE.xlsx', { XLSX });
}

test('(b) colonnes inconnues : proposées comme champs personnalisés, créées à l’import, valeurs rattachées aux écritures, annulables', async () => {
  const res = await otherBook(), sh = res.sheets[0], m = P.mapSheet(sh);
  const unknown = sh.headers.map((h, i) => [h, i]).filter(([h, i]) => !m.cols[i] && /paiement|compte|b[ée]n[ée]ficiaire|re[cç]u/i.test(h));
  assert.equal(unknown.length, 4, 'les 4 colonnes inconnues ne sont pas assignées par défaut : ' + JSON.stringify(m.cols));
  const cols = Object.assign({}, m.cols); unknown.forEach(([h, i]) => { cols[i] = 'xf:' + h; });   /* ce que fait l'Explorateur (option « Créer automatiquement… ») */
  const rec = P.buildRecords(sh, cols, {});
  assert.deepEqual(rec.fields.map(f => f.label).sort(), ['Bénéficiaire', 'Compte bancaire', 'Mode de paiement', 'Numéro de reçu']);
  assert.equal(rec.tx.length, 3); assert.deepEqual(rec.fields.map(f => f.scope), ['finances', 'finances', 'finances', 'finances']);
  const DB = { categories: [], finances: [] }; const r = P.applyImport(DB, rec, { uid: uidGen(), file: 'BOUTIQUE.xlsx', mode: 'update' });
  assert.equal(DB.customFields.length, 4); assert.equal(r.summary.fields, 4);
  const k = DB.customFields.find(f => f.label === 'Mode de paiement').key; assert.match(k, /^cf_mode_de_paiement$/);
  assert.equal(DB.finances.find(f => f.libelle === 'Vente robe')[k], 'Espèces'); assert.equal(DB.finances.find(f => f.libelle === 'Transport')[k], undefined, 'cellule vide : pas de valeur');
  /* un second import n'en crée pas de doublon */
  P.applyImport(DB, rec, { uid: uidGen(), file: 'BOUTIQUE.xlsx', mode: 'update' }); assert.equal(DB.customFields.length, 4);
  assert.ok(DB.categories.some(c => c.nom === 'Fournitures atelier') && DB.categories.some(c => c.nom === 'Ventes boutique'), 'catégories inconnues créées automatiquement');
  /* annulation du premier lot : champs et valeurs retirés */
  const DB2 = { categories: [], finances: [] }; const r2 = P.applyImport(DB2, rec, { uid: uidGen(), file: 'B.xlsx', mode: 'update' }); P.undoBatch(DB2, r2.batch);
  assert.equal(DB2.customFields.length, 0); assert.equal(DB2.finances.length, 0);
});

test('(b) explorateur + application : champs auto-créés visibles dans le formulaire, le tableau et la page « Champs personnalisés » (+ ajout manuel)', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A; const $$ = s => [...w.document.querySelectorAll(s)];
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    w.eval("LANG='fr'");
    const res = await otherBook(), sh = res.sheets[0], m = P.mapSheet(sh), cols = Object.assign({}, m.cols);
    sh.headers.forEach((h, i) => { if (!cols[i] && /paiement|compte|b[ée]n[ée]ficiaire|re[cç]u/i.test(h)) cols[i] = 'xf:' + h; });
    const rec = P.buildRecords(sh, cols, {});
    w.eval(`FileImportParser.applyImport(DB, JSON.parse(${JSON.stringify(JSON.stringify(rec))}), { uid, file: 'BOUTIQUE.xlsx', mode: 'update' }); save(); refreshAllViews();`);
    await go('champs18'); assert.match($('#main').textContent, /Mode de paiement/); assert.match($('#main').textContent, /Numéro de reçu/);
    assert.deepEqual($$('#x18tabs .tabs a').map(a => a.dataset.go), ['explorateur15', 'champs18', 'sauvegarde16', 'importer']);
    assert.ok($$('#main button').some(b => /Ajouter un champ/.test(b.textContent)));
    type('#x19cfn', 'Taux appliqué'); submit($('#x19cf')); await waitFor(() => /Taux appliqué/.test($('#main').textContent), 'ajout manuel');
    assert.equal(w.eval("DB.customFields.length"), 5);
    assert.ok(w.eval("MODULES.finances.fields.some(f=>f.l==='Mode de paiement')") && w.eval("MODULES.finances.cols.some(c=>c.l==='Bénéficiaire')") && w.eval("MODULES.finances.fields.some(f=>f.l==='Taux appliqué')"));
    w.eval("DB.finances.push({id:'cur1',date:today(),type:'Dépense Variable',cat:'Transport',libelle:'Course du jour',montant:1500,statut:'✅ Payé',cf_mode_de_paiement:'Espèces'});save()");
    await go('finances'); assert.ok($$('#main thead th').some(th => /Mode de paiement/.test(th.textContent)), 'colonne visible dans le tableau');
    w.eval('openForm("finances")'); assert.ok($$('.modal label, #modal label, dialog label, form label').some(l => /Mode de paiement/.test(l.textContent)), 'champ visible dans le formulaire');
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});

/* (c) réimport après changement de montants */
async function monthBook(v) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['Date', 'Type', 'Catégorie', 'Libellé', 'Montant', 'Statut'],
    [`${new Date().getFullYear()}-01-05`, 'Dépense Variable', 'Achat Véhicule', 'Acompte voiture', v.tx, '✅ Payé']]), 'Saisie');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['Catégorie', 'Nature', 'Prévu (moy.)'], ['Achat Véhicule', 'Dépense Occasionnelle', v.bud]]), 'Budget');
  return P.parseFile(toBuf(wb), 'SUIVI.xlsx', { XLSX });
}

test('(c) réimport (Mettre à jour) après changement de montants : budget, écriture et toutes les vues suivent, aucune donnée fantôme', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A;
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    w.eval("LANG='fr'");
    const imp = async v => { const rec = recOf(await monthBook(v)); return w.eval(`(()=>{FileImportParser.applyImport(DB, JSON.parse(${JSON.stringify(JSON.stringify(rec))}), {uid,file:'SUIVI.xlsx',mode:'update'});save();refreshAllViews();return 1})()`); };
    await imp({ tx: 100000, bud: 120000 });
    await go('env18'); assert.match($('#main').textContent, /120\s?000/); assert.match($('#main').textContent, /100\s?000/);
    await imp({ tx: 250000, bud: 175000 });
    assert.equal(w.eval("list('finances').filter(f=>f.libelle==='Acompte voiture').length"), 1, 'mise à jour, pas de doublon');
    await go('env18'); const t = $('#main').textContent;
    assert.match(t, /175\s?000/); assert.match(t, /250\s?000/); assert.doesNotMatch(t, /120\s?000/, 'ancien budget disparu'); assert.doesNotMatch(t, /\b100\s?000\b/, 'ancien montant disparu');
    await go('categories'); assert.match($('#main').textContent, /175\s?000/); assert.doesNotMatch($('#main').textContent, /120\s?000/);
    await go('dash'); assert.ok($('#main').children.length > 0);
    assert.equal(w.eval("list('categories').filter(c=>c.nom==='Achat Véhicule').length"), 1);
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});

test('Investissements : seuls les vrais achats bourse sont listés (« Offrande action de grâce » exclue), triés par date, avec modifier / supprimer annulable', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A; const $$ = s => [...w.document.querySelectorAll(s)];
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    w.eval(`DB.finances=[{id:'b2',date:'2026-05-02',type:'Épargne',cat:'Investissement bourse',libelle:'Achat SIB',montant:50000,statut:'✅ Payé'},
      {id:'b1',date:'2026-01-10',type:'Épargne',cat:'Investissement bourse',libelle:'Achat Sonatel',montant:30000,statut:'✅ Payé'},
      {id:'x1',date:'2026-12-01',type:'Dépense Variable',cat:'Famille',libelle:'Offrande action de grâce',montant:10000,statut:'✅ Payé'}];save()`);
    await go('investissements'); const txt = $('#main').textContent;
    assert.ok(txt.includes('Achat SIB') && txt.includes('Achat Sonatel')); assert.ok(!txt.includes('Offrande action de grâce'), 'faux positif écarté');
    assert.ok(txt.indexOf('Achat Sonatel') < txt.indexOf('Achat SIB'), 'dates croissantes');
    /* filtres « Du / Au » : la liste suit la période, et des bornes inversées ne vident pas la page */
    const fr = $('[data-dr=from]'), to = $('[data-dr=to]'); type(fr, '2026-03-01'); type(to, '2026-12-31');
    assert.ok(!$('#main').textContent.includes('Achat Sonatel') && $('#main').textContent.includes('Achat SIB'), 'Du 01/03/2026 : janvier exclu');
    type(fr, '2026-12-31'); type(to, '2026-03-01'); assert.ok($('#main').textContent.includes('Achat SIB'), 'bornes inversées corrigées');
    type(fr, ''); type(to, ''); assert.ok($('#main').textContent.includes('Achat Sonatel'));
    const del = $('button[data-act=del][data-id=b1]'); assert.ok(del && del.title); del.click(); await waitFor(() => w.eval("list('finances').length") === 2, 'suppression');
    const ub = $('#toast button'); assert.ok(ub, 'bouton Annuler du message'); ub.click(); assert.equal(w.eval("list('finances').length"), 3, 'retour en arrière');
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});

test('Bilan des projets : versements classés par année puis par mois, filtres Année / Mois', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A; const $$ = s => [...w.document.querySelectorAll(s)];
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    w.eval("LANG='fr'");
    w.eval(`DB.projets=[{id:'p1',nom:'Terrain Bingerville',statut:'En cours',lien:'Terrain'}];
      DB.finances=[{id:'a',date:'2025-03-10',type:'Dépense Occasionnelle',cat:'Projets',libelle:'Terrain',montant:100000,statut:'✅ Payé'},
      {id:'b',date:'2026-01-15',type:'Dépense Occasionnelle',cat:'Projets',libelle:'Terrain',montant:50000,statut:'✅ Payé'},
      {id:'c',date:'2026-02-15',type:'Dépense Occasionnelle',cat:'Projets',libelle:'Terrain',montant:70000,statut:'✅ Payé'}];save()`);
    await go('bilanproj'); const t = $('#main').textContent;
    assert.ok(t.includes('Versements classés par année et par mois'));
    assert.ok(t.indexOf('2026') < t.indexOf('2025'), 'années décroissantes'); assert.ok(t.indexOf('Février 2026') < t.indexOf('Janvier 2026'), 'mois décroissants');
    type($('select[data-bpg=gy]'), '2026'); assert.ok(!$('#main').textContent.includes('Mars 2025'));
    type($('select[data-bpg=gm]'), '02'); assert.ok($('#main').textContent.includes('Février 2026') && !$('#main').textContent.includes('Janvier 2026'));
    $('button[data-bpg=reset]').click(); assert.ok($('#main').textContent.includes('Mars 2025'));
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});

test('mises à jour signalées : « Nouveautés » une seule fois par version (utilisateur existant), bandeau « nouvelle version »', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A;
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    w.localStorage.removeItem('lumina.seenRelease'); w.eval('render()'); assert.equal($('#x19news'), null, 'nouvel utilisateur : rien à signaler');
    w.eval("DB.finances=[{id:'n1',date:'2026-02-03',type:'Dépense Variable',cat:'X',libelle:'t',montant:5,statut:'✅ Payé'}];save()"); w.localStorage.removeItem('lumina.seenRelease'); w.eval('render()');
    assert.ok($('#x19news') && /Nouveautés/.test($('#x19news').textContent), 'utilisateur existant : nouveautés affichées');
    $('[data-x19=news-ok]').click(); assert.equal($('#x19news'), null); w.eval('render()'); assert.equal($('#x19news'), null, 'une seule fois');
    w.eval('x19UpdateReady()'); assert.ok($('#x19upd') && /Mettre à jour/.test($('#x19upd').textContent)); $('[data-x19=upd-later]').click(); assert.equal($('#x19upd'), null);
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});

test('espace administrateur : vue d’ensemble des comptes + zone de test (suppression des autres comptes, confirmation SUPPRIMER)', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A;
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    w.eval(`putUsers(users().concat([{id:'t1',nom:'Test1',key:'test1',salt:'s',hash:'h',role:'user',created:'2026-01-01'},{id:'t2',nom:'Test2',key:'test2',salt:'s',hash:'h',role:'user',created:'2026-01-02'}]));
      localStorage.setItem(dataKey('t1'),'{"finances":[]}');localStorage.setItem('lumina.hist.t2','[]')`);
    await go('admin'); assert.ok($('#x19adm') && /Espace administrateur/.test($('#x19adm').textContent) && /Test1/.test($('#x19adm').textContent)); assert.ok($('#x19test'));
    assert.match($('#x19test button').textContent, /2 autre/);
    w.prompt = () => 'non'; $('[data-x19=purge-others]').click(); assert.equal(w.eval('users().length'), 3, 'sans confirmation rien n’est supprimé');
    w.prompt = () => 'SUPPRIMER'; $('[data-x19=purge-others]').click();
    assert.equal(w.eval('users().length'), 1); assert.equal(w.eval('users()[0].nom'), 'Awa Admin'); assert.equal(w.localStorage.getItem(w.eval("dataKey('t1')")), null); assert.equal(w.localStorage.getItem('lumina.hist.t2'), null);
    assert.ok($('#x19test button').disabled, 'plus aucun autre compte');
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});
