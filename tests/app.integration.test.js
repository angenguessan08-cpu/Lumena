'use strict';
/* Intégration : l'application COMPLÈTE dans jsdom (ignorée si jsdom n'est pas installé : npm i --no-save jsdom).
   Couvre : premier lancement (Admin) ➔ assistant ➔ profil Relecteur Conformité ➔ visite guidée ➔ navigation sans erreur JS
   ➔ cycle bac à sable KYC + Mobile Money ➔ mode d'emploi ➔ export / restauration d'une sauvegarde chiffrée. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, available } = require('./helpers/boot-app');

test('application complète : premier lancement, bac à sable KYC, mode d’emploi, sauvegarde', { skip: !available && 'jsdom non installé', timeout: 90000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go, fire } = A;
  try {
    /* ---- 1. création du compte principal (premier compte = Admin) ---- */
    await waitFor(() => $('#af'), 'écran de création de compte');
    type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'ouverture de session');
    assert.equal(w.eval('ME.role'), 'admin');

    /* ---- 1b. l'assistant historique « Bienvenue » s'affiche d'abord : on le passe (« Plus tard ») ---- */
    await A.sleep(300); if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'fermeture de l’assistant historique'); }

    /* ---- 2. assistant de premier lancement : profil Relecteur Conformité (bac à sable local) ---- */
    await waitFor(() => $('#x16wz'), 'assistant de premier lancement');
    $('#x16wz [data-w=next]').click();
    await waitFor(() => $('#x16wzf'), 'étape bac à sable');
    const f = $('#x16wzf'); type(f.querySelector('[name=nom]'), 'Koffi Relecteur'); type(f.querySelector('[name=pw]'), 'relecteur1'); submit(f);
    await waitFor(() => !$('#x16wzf') && /Profil Relecteur créé/.test($('#x16wz').textContent), 'création du relecteur');
    assert.deepEqual(JSON.parse(w.eval('JSON.stringify(users().map(u=>u.role).sort())')), ['admin', 'compliance']);
    $('#x16wz [data-w=next]').click(); await waitFor(() => $('#x16wz [data-w=tour]'), 'étape finale');

    /* ---- 3. visite guidée : 6 étapes, navigation clavier, mémorisation ---- */
    $('#x16wz [data-w=tour]').click();
    await waitFor(() => $('#x17tour'), 'visite guidée');
    assert.match($('#x17tour .x17tcard').textContent, /1 \/ 6/);
    $('#x17tour .x17tfoot button:last-child').click(); assert.match($('#x17tour .x17tcard').textContent, /2 \/ 6/);
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await waitFor(() => !$('#x17tour'), 'fermeture de la visite');
    assert.ok(w.localStorage.getItem('lumina.tour17.' + w.eval('ME.id')));

    /* ---- 4. navigation : chaque nouvelle page se rend sans erreur JS ---- */
    await go('aide17'); assert.match($('#main').textContent, /Mode d’emploi/);
    assert.equal(w.document.querySelectorAll('#x17secs details').length, 5);
    type('#x17q', 'KYC'); assert.ok(w.document.querySelectorAll('#x17secs details').length < 5);
    assert.ok(/Bac à sable/.test($('#x17secs').textContent));
    type('#x17q', 'zzzintrouvable'); assert.match($('#x17secs').textContent, /Aucun résultat/); type('#x17q', '');
    w.eval("LANG='en'"); w.eval('render()'); assert.match($('#main').textContent, /User guide/); assert.match($('#x17secs').textContent, /Quick start \(5 steps\)/);   /* bilingue FR / EN */
    w.eval("LANG='fr'"); w.eval('render()'); assert.match($('#main').textContent, /Mode d’emploi/);
    await go('categories'); const tip = $('.x17tip'); assert.ok(tip, 'infobulle « budget moyen mensuel »'); tip.click();
    assert.match($('#x17pop').textContent, /MOYEN par mois/); tip.click(); assert.ok(!$('#x17pop'));
    await go('explorateur15'); assert.match($('#main').textContent, /Explorateur de fichiers/);
    await go('sauvegarde16'); assert.match($('#main').textContent, /Sauvegarde/);
    $('#help').click(); assert.equal(w.document.querySelectorAll('#x17menu button').length, 3); $('#help').click();
    assert.equal($('#topadd').title.length > 5, true); assert.ok($('#help').title);

    /* ---- 5. cycle bac à sable : Admin soumet ➔ Relecteur valide ➔ dépôt / retrait simulés ---- */
    await go('sandbox16'); assert.match($('#main').textContent, /SIMULATION/);
    const kyc = $('[data-x16=kycform]');
    type(kyc.querySelector('[name=fullName]'), 'Awa Konan'); type(kyc.querySelector('[name=birthDate]'), '1990-04-12');
    type(kyc.querySelector('[name=idNumber]'), 'C0012345'); type(kyc.querySelector('[name=phone]'), '+2250700000001'); submit(kyc);
    await waitFor(() => /en attente de revue/.test($('#main').textContent), 'dossier en attente');
    assert.ok(!$('[data-x16=approve]'), 'un administrateur ne voit aucun bouton d’approbation');
    const adminId = w.eval('ME.id');

    w.eval("openSession(users().find(u=>u.role==='compliance'))");                       /* bascule vers le relecteur */
    await go('sandbox16').catch(() => {}); w.eval('render()');
    await waitFor(() => $('[data-x16=approve]'), 'file d’attente du relecteur');
    $('[data-x16=approve]').click();
    await waitFor(() => /Aucun dossier en attente/.test($('#main').textContent), 'dossier approuvé');

    w.eval("openSession(users().find(u=>u.id==='" + adminId + "'))"); w.eval('render()');       /* retour sur l'administrateur */
    await waitFor(() => $('[data-x16=moveform]'), 'portefeuille simulé');
    assert.match($('#main').textContent, /Validé par/); assert.match($('#main').textContent, /Koffi Relecteur/);
    let mv = $('[data-x16=moveform]'); type(mv.querySelector('[name=kind]'), 'deposit'); type(mv.querySelector('[name=phone]'), '+2250700000001'); type(mv.querySelector('[name=amount]'), '100000'); submit(mv);
    await waitFor(() => /100\s?000\s?FCFA/.test($('#main h2:nth-of-type(1)') ? $('#main').textContent : ''), 'solde après dépôt');
    mv = $('[data-x16=moveform]'); type(mv.querySelector('[name=kind]'), 'withdraw'); type(mv.querySelector('[name=amount]'), '40000'); type(mv.querySelector('[name=phone]'), '+2250500000002'); submit(mv);
    await waitFor(() => w.LuminaSandbox && JSON.parse(w.localStorage.getItem('lumina.sandbox')).accounts[adminId].wallet.balance === 59600, 'solde après retrait');
    const S = JSON.parse(w.localStorage.getItem('lumina.sandbox'));
    assert.deepEqual(S.audit.map(a => a.action), ['PROFIL_RELECTEUR_CREE', 'KYC_SOUMIS', 'KYC_APPROUVE', 'DEPOT_OK', 'RETRAIT_OK']);
    assert.equal(w.LuminaSandbox.verifyAudit(S).ok, true); assert.match($('#main').textContent, /intégrité vérifiée/);

    /* ---- 6. sauvegarde chiffrée : export ➔ modification ➔ restauration sans perte ---- */
    w.eval("DB.finances = [{id:'f1',date:'2027-01-05',type:'Dépense Fixe',cat:'Loyer',libelle:'Loyer',montant:150000,statut:'✅ Payé',note:''}]; DB.budgets={'2028':{Loyer:[1,2,3,4,5,6,7,8,9,10,11,12]}}; save();");
    const snapshot = JSON.parse(w.eval('JSON.stringify(DB)'));
    await go('sauvegarde16');
    type('#bkp1', 'sauvegarde-secrete'); type('#bkp2', 'sauvegarde-secrete'); $('[data-x16=export]').click();
    await waitFor(() => A.captured.downloads.length && /lumina-sauvegarde-.*\.json$/.test(A.captured.downloads.at(-1).name), 'téléchargement de la sauvegarde');
    const fileTxt = await A.blobText(A.captured.blobs.at(-1));
    assert.ok(!fileTxt.includes('Dépense Fixe') && !fileTxt.includes('Awa Admin') && !fileTxt.includes('Loyer janvier'), 'rien en clair'); assert.equal(JSON.parse(fileTxt).format, 'lumina-backup');
    w.eval("DB.finances = []; DB.budgets = {}; DB.extra = 'à perdre'; save();");
    const inp = $('#bkf'); Object.defineProperty(inp, 'files', { value: [{ name: 'b.json', text: async () => fileTxt }] });
    type('#bkpr', 'mauvais'); $('[data-x16=restore]').click(); await A.sleep(400);
    assert.equal(w.eval('DB.finances.length'), 0, 'mauvais mot de passe : rien restauré');
    type('#bkpr', 'sauvegarde-secrete'); $('[data-x16=restore]').click();
    await waitFor(() => w.eval('DB.finances.length') === 1, 'restauration');
    const restored = JSON.parse(w.eval('JSON.stringify(DB)'));
    delete restored.imp15; delete snapshot.imp15;
    assert.deepEqual(restored, snapshot);                                                         /* sans perte, et DB.extra disparu */
    assert.equal(w.eval('DB.extra'), undefined);

    /* ---- 7. aucune erreur JS pendant tout le parcours ---- */
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});
