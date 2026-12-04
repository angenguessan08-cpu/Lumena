'use strict';
/* « Zéro friction » : un utilisateur externe (fichier inconnu) importe, modifie son fichier (montants + nouvelle colonne), clique sur
   « Recharger / Mettre à jour » : profil d'import reconnu, aucune doublon, aucune ancienne valeur, toutes les vues à jour.
   + assistant de démarrage (3 choix) et modèle Excel téléchargeable. Ignoré sans jsdom. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '..', 'docs', 'import-parser.js'));
const { XLSX, sheetFromRows } = require('./make-workbook');
const { bootApp, available } = require('./helpers/boot-app');

const toBuf = wb => XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true });
const fakeFile = (name, buf) => ({ name, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) });

/* fichier d'un utilisateur quelconque ; v.ref = colonne « Référence » ajoutée à la 2e version */
function book(v) {
  const wb = XLSX.utils.book_new(), y = new Date().getFullYear();
  const head = ['Date', 'Libellé', 'Rubrique', 'Montant', 'Mode de paiement'].concat(v.ref ? ['Référence'] : []);
  const row = (d, l, r, m, mp, ref) => [d, l, r, m, mp].concat(v.ref ? [ref] : []);
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['Journal de caisse'], [], head,
    row(`${y}-02-03`, 'Achat tissu', 'Fournitures atelier', -v.tissu, 'Mobile Money', 'R-001'),
    row(`${y}-02-04`, 'Vente robe', 'Ventes boutique', 80000, 'Espèces', 'R-002')].concat(v.extra ? [row(`${y}-02-05`, 'Transport', 'Déplacements', -7000, 'Espèces', 'R-003')] : [])), 'Caisse');
  XLSX.utils.book_append_sheet(wb, sheetFromRows([['Catégorie', 'Prévu (moy.)'], ['Fournitures atelier', v.bud], ['Ventes boutique', 100000], ['Déplacements', 0]]), 'Budget');
  return toBuf(wb);
}

test('profil d’import mémorisé par signature de colonnes (parseur)', async () => {
  const a = await P.parseFile(book({ tissu: 1, bud: 1 }), 'a.xlsx', { XLSX }), b = await P.parseFile(book({ tissu: 9, bud: 5, extra: 1 }), 'b.xlsx', { XLSX });
  assert.equal(P.sheetSignature(a.sheets[0]), P.sheetSignature(b.sheets[0]), 'mêmes en-têtes ⇒ même signature (même avec des lignes en plus)');
  const c = await P.parseFile(book({ tissu: 9, bud: 5, ref: 1 }), 'c.xlsx', { XLSX });
  assert.notEqual(P.sheetSignature(a.sheets[0]), P.sheetSignature(c.sheets[0]), 'une colonne ajoutée change la signature');
});

test('utilisateur externe : import, modification du fichier (+ colonne), « Recharger / Mettre à jour », puis remplacement', { skip: !available && 'jsdom non installé', timeout: 180000 }, async () => {
  const A = await bootApp(); const { w, errors, captured, waitFor, $, type, submit, go } = A; const $$ = s => [...w.document.querySelectorAll(s)];
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    w.eval("LANG='fr'");

    /* 1. assistant de démarrage : 3 choix, modèle Excel téléchargé et relisible */
    await go('dash'); w.eval('render()');
    assert.ok($('#x19wel'), 'assistant affiché sur une base vierge');
    assert.deepEqual($$('#x19wel [data-x19^=wel-]').map(b => b.dataset.x19).filter(k => k !== 'wel-skip'), ['wel-import', 'wel-tpl', 'wel-blank']);
    const nb = captured.blobs.length; $('[data-x19=wel-tpl]').click(); await waitFor(() => captured.blobs.length > nb, 'modèle téléchargé');
    const tplBuf = Buffer.from(await new Promise((ok, ko) => { const r = new w.FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsArrayBuffer(captured.blobs[captured.blobs.length - 1]); }));
    const tpl = await P.parseFile(tplBuf, 'LUMINA-modele.xlsx', { XLSX });
    ['Saisie', 'Budget', 'Épargne & Bourse', 'Projets'].forEach(n => assert.ok(tpl.sheets.some(s => s.name === n), 'onglet modèle : ' + n));
    assert.ok(captured.downloads.some(d => d.name === 'LUMINA-modele.xlsx'));
    const rt = P.mergeRecords(tpl.sheets.map(s => P.buildRecords(s, P.mapSheet(s).cols, {})));
    assert.ok(rt.cat.some(c => c.nom === 'Achat Véhicule' && c.budget === null), 'le modèle se réimporte : enveloppes créées même à 0');

    /* 2. première importation du fichier inconnu */
    const load = async (name, buf) => { await go('explorateur15'); const inp = $('input[type=file][data-x15=file]'); Object.defineProperty(inp, 'files', { value: [fakeFile(name, buf)], configurable: true }); inp.dispatchEvent(new w.Event('change', { bubbles: true })); await waitFor(() => $$('.x15tab').length >= 2, 'lecture ' + name, 8000); };
    await load('BOUTIQUE.xlsx', book({ tissu: 45000, bud: 60000 }));
    assert.equal($('#x19recog'), null, 'première fois : format inconnu');
    $('[data-x15=go]').click(); await waitFor(() => w.eval("list('finances').length") === 2, 'import 1');
    assert.equal(w.eval("DB.customFields.map(f=>f.label).join()"), 'Mode de paiement');
    assert.equal(w.eval("DB.lastImport.file"), 'BOUTIQUE.xlsx'); assert.ok(w.eval("DB.importProfiles.length") >= 1, 'profil mémorisé');
    assert.equal(w.eval("list('categories').find(c=>c.nom==='Fournitures atelier').budget"), 60000);
    assert.match($('#x19src').textContent, /BOUTIQUE\.xlsx/); assert.ok($('#x19src [data-x19=reload]'), 'bouton Recharger / Mettre à jour');

    /* 3. l'utilisateur modifie son fichier (montant, budget, ligne ajoutée) et le recharge depuis la barre « Source de données » */
    const v2 = book({ tissu: 52000, bud: 75000, extra: 1 });
    let picker = null; const clk = w.HTMLInputElement.prototype.click; w.HTMLInputElement.prototype.click = function () { if (this.type === 'file') picker = this; else clk.call(this); };
    $('#x19src [data-x19=reload]').click(); assert.ok(picker, 'sélecteur de fichier ouvert en 1 clic');
    Object.defineProperty(picker, 'files', { value: [fakeFile('BOUTIQUE.xlsx', v2)] }); picker.dispatchEvent(new w.Event('change'));
    await waitFor(() => w.eval('view') === 'explorateur15' && $('#x19recog'), 'format reconnu', 8000);
    assert.match($('#x19recog').textContent, /Format reconnu/); assert.match($('[data-x15=go]').textContent, /Synchroniser/); assert.match($('[data-x15=replace]').textContent, /Remplacer intégralement/);
    $('[data-x15=go]').click(); await waitFor(() => w.eval("list('finances').length") === 3, 'synchronisation');
    const fin = JSON.parse(w.eval("JSON.stringify(list('finances').map(f=>[f.libelle,f.montant]))"));
    assert.deepEqual(fin.sort(), [['Achat tissu', 52000], ['Transport', 7000], ['Vente robe', 80000]], 'montant mis à jour, ligne ajoutée, aucun doublon');
    assert.equal(w.eval("list('categories').find(c=>c.nom==='Fournitures atelier').budget"), 75000);
    assert.equal(w.eval("list('categories').filter(c=>c.nom==='Fournitures atelier').length"), 1);
    /* saisie manuelle faite dans l'application : conservée par « Synchroniser » */
    w.eval("DB.finances.push({id:'man1',date:today(),type:'Dépense Variable',cat:'Déplacements',libelle:'Saisie manuelle',montant:1234,statut:'✅ Payé'});save()");

    /* 4. nouvelle colonne « Référence » ⇒ nouveau champ personnalisé, saisie manuelle toujours là, toutes les vues à jour */
    await load('BOUTIQUE.xlsx', book({ tissu: 52000, bud: 90000, extra: 1, ref: 1 }));
    $('[data-x15=go]').click(); await waitFor(() => w.eval("DB.customFields.length") === 2, 'champ Référence');
    assert.equal(w.eval("list('finances').length"), 4, 'écritures du fichier inchangées + 1 saisie manuelle conservée');
    assert.equal(w.eval("list('finances').find(f=>f.libelle==='Vente robe').cf_reference"), 'R-002');
    await go('categories'); assert.match($('#main').textContent, /90\s?000/); assert.doesNotMatch($('#main').textContent, /75\s?000/);
    await go('champs18'); assert.match($('#main').textContent, /Référence/);
    await go('dash'); assert.match($('#x19src').textContent, /BOUTIQUE\.xlsx/);

    /* 5. « Remplacer intégralement » : plus aucun résidu */
    await load('BOUTIQUE.xlsx', book({ tissu: 1000, bud: 5 }));
    $('[data-x15=replace]').click(); await waitFor(() => w.eval("list('finances').length") === 2, 'remplacement');
    assert.equal(w.eval("list('finances').some(f=>f.libelle==='Saisie manuelle'||f.libelle==='Transport')"), false);
    assert.equal(w.eval("DB.customFields.map(f=>f.label).join()"), 'Mode de paiement'); assert.equal(w.eval("list('finances').find(f=>f.libelle==='Achat tissu').montant"), 1000);
    assert.equal(w.eval("DB.lastImport.mode"), 'replace');
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});

test('« Commencer vierge » : catégories essentielles sans donnée fictive', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go } = A;
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant'); }
    if ($('#x16wz')) $('#x16wz').remove();
    await go('dash'); w.eval('render()'); $('[data-x19=wel-blank]').click();
    await waitFor(() => !$('#x19wel'), 'assistant fermé');
    assert.equal(w.eval("list('finances').length"), 0); ['Salaire', 'Loyer', 'Investissement bourse'].forEach(n => assert.ok(w.eval(`list('categories').some(c=>c.nom==='${n}')`), n));
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});
