'use strict';
/* Navigation en 5 pôles (docs/modules18.js) : menu, onglets, Espace Organisation, interrupteurs, actions rapides, raccourcis,
   barre basse mobile, nouvelles vues (Dividendes, 5 Enveloppes), et chaque page de chaque onglet se rend sans erreur JS.
   Ignoré si jsdom n'est pas installé (npm i --no-save jsdom). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootApp, available } = require('./helpers/boot-app');

const ALL_VIEWS = ['dash', 'budget', 'recapcat', 'budgetia', 'finances', 'compare', 'budgetan', 'budgettri', 'scen13', 'categories', 'objectifs', 'epargne', 'plan15', 'bourse', 'investissements', 'div18', 'micro',
  'env18', 'projets', 'bilanproj', 'explorateur15', 'champs18', 'sauvegarde16', 'historique', 'importer', 'aide17', 'apropos', 'contact', 'planning', 'taches', 'contacts', 'notes', 'actus', 'journal', 'sante', 'traitements', 'nutrition', 'humeur', 'coffre', 'ia', 'reglages', 'sandbox16'];

test('navigation en 5 pôles : menu, onglets, Espace Organisation, actions rapides, raccourcis, vues Dividendes / Enveloppes', { skip: !available && 'jsdom non installé', timeout: 120000 }, async () => {
  const A = await bootApp(); const { w, errors, waitFor, $, type, submit, go, fire } = A;
  const $$ = s => [...w.document.querySelectorAll(s)];
  try {
    await waitFor(() => $('#af'), 'création de compte'); type('#an', 'Awa Admin'); type('#ap', 'motdepasse1'); type('#ac', 'motdepasse1'); submit($('#af'));
    await waitFor(() => !w.document.body.classList.contains('locked'), 'session'); await A.sleep(300);
    if ($('#onbx')) { $('#onbx').click(); await waitFor(() => !$('#onb'), 'assistant historique'); }
    if ($('#x16wz')) { $('#x16wz [data-w=skip], #x16wz [data-w=close]')?.click(); $('#x16wz')?.remove(); }
    w.eval("LANG='fr'"); w.eval('render()');

    /* 1. cinq pôles seulement + un menu repliable fermé par défaut */
    const poles = $$('#nav > a[data-go]').map(a => a.dataset.go);
    assert.deepEqual(poles, ['dash', 'budget', 'objectifs', 'explorateur15', 'aide17']);
    assert.ok($('#x18org') && !$('#x18org').open, 'Espace Organisation fermé par défaut');
    assert.match($('#x18org summary').textContent, /Espace Organisation \(Optionnel\)/);
    assert.deepEqual($$('#x18org a[data-go]').map(a => a.dataset.go).sort(), ['actus', 'coffre', 'contacts', 'humeur', 'ia', 'journal', 'nutrition', 'notes', 'planning', 'sante', 'taches', 'traitements'].sort());
    assert.equal($('#x18bnav').querySelectorAll('a').length, 5, 'barre basse mobile : 5 icônes');

    /* 2. onglets internes et pôle actif */
    await go('finances');
    assert.deepEqual($$('#x18tabs .tabs a').map(a => a.dataset.go), ['budget', 'finances', 'compare', 'categories']);
    assert.equal($('#x18tabs .tabs a.on').dataset.go, 'finances'); assert.equal($('#nav > a.on').dataset.go, 'budget');
    await go('budgetan');   /* sous-vue du « Comparatif pluriannuel » */
    assert.equal($('#x18tabs .tabs a.on').dataset.go, 'compare'); assert.deepEqual($$('#x18tabs .x18chips a').map(a => a.dataset.go), ['compare', 'budgetan', 'budgettri', 'scen13']);
    await go('bourse'); assert.equal($('#nav > a.on').dataset.go, 'objectifs'); assert.equal($('#x18tabs .tabs a.on').dataset.go, 'bourse');
    assert.ok($$('#x18tabs .x18chips a').some(a => a.dataset.go === 'div18'), 'Dividendes dans Bourse & Dividendes');
    assert.ok(!$$('#x18tabs .x18chips a').some(a => a.dataset.go === 'collectif'), 'Fonds collectif seulement si activé');
    await go('importer'); assert.equal($('#nav > a.on').dataset.go, 'explorateur15');
    await go('planning'); assert.ok($('#x18org').open, 'le menu Organisation s’ouvre sur une page qu’il contient'); assert.equal($('#nav > a.on'), null);

    /* 3. interrupteurs : masquer une rubrique ne supprime aucune donnée */
    w.eval("DB.contacts=[{id:'c1',nom:'Koffi'}];save()");
    await go('reglages'); const tog = $('[data-x18=tog][data-k=contacts]'); assert.ok(tog && tog.checked);
    tog.checked = false; fire(tog, 'change');
    assert.ok(!$$('#x18org a[data-go]').some(a => a.dataset.go === 'contacts'), 'Contacts masqué'); assert.equal(w.eval("list('contacts').length"), 1, 'donnée intacte');
    tog.checked = true; fire(tog, 'change'); assert.ok($$('#x18org a[data-go]').some(a => a.dataset.go === 'contacts'));

    /* 4. actions rapides + raccourcis I / E (jamais pendant une saisie) */
    assert.ok($('#x18qi') && $('#x18qe') && /\(N\)/.test($('#topadd').title));
    $('#x18qi').click(); await waitFor(() => w.eval('view') === 'explorateur15', 'bouton Importer');
    w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'e', bubbles: true, cancelable: true })); await waitFor(() => w.eval('view') === 'objectifs', 'raccourci E');
    w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'i', bubbles: true, cancelable: true })); await waitFor(() => w.eval('view') === 'explorateur15', 'raccourci I');
    await go('reglages'); const inp = w.document.createElement('input'); w.document.body.appendChild(inp); inp.focus();
    inp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'e', bubbles: true, cancelable: true })); await A.sleep(100); assert.equal(w.eval('view'), 'reglages', 'pas de raccourci dans un champ'); inp.remove();
    let clicks = 0; $('#topadd').addEventListener('click', () => clicks++); w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'n', bubbles: true, cancelable: true })); assert.equal(clicks, 1, 'raccourci N = Ajout rapide');

    /* 5. menu du compte */
    $('#tu').click(); assert.ok($('#x18um')); assert.deepEqual($$('#x18um > a').map(a => a.dataset.go), ['reglages', 'sandbox16', 'admin']); $('#tu').click(); assert.ok(!$('#x18um'));

    /* 6. tableau de bord : boutons + tuile Bourse & Dividendes */
    w.eval(`DB.finances=[{id:'d1',date:'${new Date().getFullYear()}-02-10',type:'Revenu',cat:'Dividendes',libelle:'Dividente CIE',montant:42000,statut:'✅ Payé'},
      {id:'d2',date:'${new Date().getFullYear()}-02-11',type:'Épargne',cat:'Investissement bourse',libelle:'Versement',montant:30000,statut:'✅ Payé'}];
      DB.categories=[{id:'k1',nom:'Dividendes',type:'Revenu',groupe:'Revenus',budget:0},{id:'k2',nom:'Investissement bourse',type:'Épargne',groupe:'Investissement Bourse',budget:0},{id:'k3',nom:'Achat Véhicule',type:'Dépense Occasionnelle',groupe:'Projets & Enveloppes',budget:100000,enveloppe:'Achat Véhicule'}];save()`);
    await go('dash'); assert.ok($$('.qa button').some(b => /Nouvelle saisie/.test(b.textContent)) && $$('.qa button').some(b => /Importer Excel/.test(b.textContent)));
    const tile = $('.x18click'); assert.ok(tile && /Bourse & Dividendes/.test(tile.textContent) && /42\s?000/.test(tile.textContent)); tile.click(); await waitFor(() => w.eval('view') === 'div18', 'tuile → dividendes');

    /* 7. vues Dividendes et 5 Enveloppes */
    assert.match($('#main').textContent, /Dividendes perçus/); assert.match($('#main').textContent, /42\s?000/); assert.match($('#main').textContent, /Dividente CIE/);
    await go('env18'); const txt = $('#main').textContent;
    ['Achat Véhicule', 'Frais Usage Véhicule', 'Dotation & Régul. Terrain', 'Mise en Valeur Terrain', 'Réserve Imprévu'].forEach(n => assert.ok(txt.includes(n), n));
    assert.match(txt, /100\s?000/); assert.match(txt, /Pas encore dans vos catégories/);

    /* 8. chaque page de chaque onglet / menu se rend sans erreur JS */
    for (const v of ALL_VIEWS) { await go(v); assert.ok($('#main').children.length > 0, 'page vide : ' + v); assert.ok($('#nav') && $('#x18tabs') !== null); }
    w.eval("LANG='en'"); w.eval('render()'); assert.match($('#nav').textContent, /Budget & Transactions/); w.eval("LANG='fr'");
    assert.deepEqual(errors, []);
  } finally { A.close(); }
});
