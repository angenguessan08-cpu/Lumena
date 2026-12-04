'use strict';
/* =====================================================================
   LUMINA v19 — champs personnalisés, barre supérieure à 4 actions, création manuelle d'enveloppes
   - DB.customFields = [{id,key:'cf_xxx',label,scope:'finances'|'categories',type:'text'}] : créés à l'import (colonnes inconnues,
     voir import-parser.js) ou à la main (page « Champs personnalisés »). Les valeurs sont des propriétés « cf_xxx » des écritures /
     catégories ; elles apparaissent dans le formulaire, le tableau (donc dans la recherche et les filtres) et l'export.
   - Barre supérieure : + Nouvelle écriture · Importer un fichier · Alertes · ⚙ Paramètres. Thème, sauvegarde, guide, actualisation,
     annulation, zoom, compte et déconnexion sont regroupés dans le menu ⚙ (les boutons d'origine restent dans le DOM, masqués,
     et sont simplement déclenchés par le menu : aucune autre fonctionnalité n'est modifiée).
   - Tout est local, texte toujours échappé, aucun gestionnaire inline.
   ===================================================================== */
(function () {
  const byId = id => document.getElementById(id);
  const T = (fr, en) => (typeof LANG !== 'undefined' && LANG === 'en') ? en : fr;
  const SCOPES = { finances: ['Écritures', 'Entries'], categories: ['Catégories', 'Categories'] };
  const slug = l => 'cf_' + (String(l).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'champ');

  /* ---------- 1. champs personnalisés → formulaires et tableaux ---------- */
  const base = {};   /* copie des champs / colonnes d'origine (sans personnalisés) */
  function applyCustomFields() {
    if (typeof MODULES === 'undefined') return;
    const cf = (typeof DB !== 'undefined' && DB && Array.isArray(DB.customFields)) ? DB.customFields : [];
    Object.keys(SCOPES).forEach(sc => {
      const m = MODULES[sc]; if (!m) return;
      if (!base[sc]) base[sc] = { fields: m.fields.filter(f => !f.cf), cols: m.cols.filter(c => !c.cf) };
      const mine = cf.filter(f => f.scope === sc);
      m.fields = base[sc].fields.concat(mine.map(f => ({ k: f.key, l: f.label, cf: 1 })));
      m.cols = base[sc].cols.concat(mine.map(f => ({ k: f.key, l: f.label, cf: 1, f: i => esc(i[f.key] == null ? '' : String(i[f.key])) })));
    });
  }
  window.applyCustomFields = applyCustomFields;
  const prevRender = render;
  render = function () { try { applyCustomFields(); } catch (e) { console.error('LUMINA v19 :', e); } prevRender.apply(this, arguments); try { decorate(); } catch (e) { console.error('LUMINA v19 :', e); } };

  function addField(label, scope) {
    label = String(label || '').trim(); if (!label) { toast(T('Donnez un nom au champ.', 'Give the field a name.')); return false; }
    DB.customFields = DB.customFields || [];
    const key = slug(label);
    if (DB.customFields.some(f => f.key === key && f.scope === scope)) { toast(T('Ce champ existe déjà.', 'This field already exists.')); return false; }
    DB.customFields.push({ id: uid(), key, label, scope, type: 'text', created: new Date().toISOString() }); save(); return true;
  }
  function removeField(id) {
    const f = (DB.customFields || []).find(x => x.id === id); if (!f) return;
    if (!confirm(T('Supprimer le champ « ' + f.label + ' » et ses valeurs ?', 'Delete the field "' + f.label + '" and its values?'))) return;
    (DB[f.scope] || []).forEach(o => { delete o[f.key]; });
    DB.customFields = DB.customFields.filter(x => x.id !== id); save();
  }
  function renameField(id) {
    const f = (DB.customFields || []).find(x => x.id === id); if (!f) return;
    const n = prompt(T('Nouveau nom du champ', 'New field name'), f.label); if (n && n.trim()) { f.label = n.trim(); save(); }
  }
  const countUsed = f => (DB[f.scope] || []).filter(o => o[f.key] !== undefined && o[f.key] !== '').length;

  if (!NAV.some(x => x[0] === 'champs18')) NAV.push(['champs18', 'grid', 'Champs personnalisés']);
  PAGES.champs18 = function (el) {
    const cf = DB.customFields || [];
    el.innerHTML = `<div class="head"><h1>${ic('grid')} ${esc(T('Champs personnalisés', 'Custom fields'))}</h1><div class="acts"><button class="ghost" data-go="explorateur15">${ic('upload')} ${esc(T('Importer un fichier', 'Import a file'))}</button></div></div>
    <div class="card"><p class="mute small" style="margin:0 0 10px">${esc(T('Les colonnes inconnues de vos fichiers (Mode de paiement, Compte bancaire, Bénéficiaire, Numéro de reçu, Taux…) deviennent des champs personnalisés : visibles dans le formulaire, les tableaux, la recherche et l’export. Vous pouvez aussi en créer à la main.', 'Unknown columns in your files (payment method, bank account, beneficiary, receipt number, rate…) become custom fields: visible in forms, tables, search and export. You can also create fields by hand.'))}</p>
    <form class="acts" id="x19cf" style="margin-bottom:12px"><input id="x19cfn" placeholder="${esc(T('Nom du champ (ex : Mode de paiement)', 'Field name (e.g. Payment method)'))}" maxlength="60" style="max-width:300px" aria-label="${esc(T('Nom du champ', 'Field name'))}"><select id="x19cfs" aria-label="${esc(T('Rattaché à', 'Attached to'))}">${Object.keys(SCOPES).map(k => `<option value="${esc(k)}">${esc(T(SCOPES[k][0], SCOPES[k][1]))}</option>`).join('')}</select><button type="submit">${ic('plus')} ${esc(T('Ajouter un champ', 'Add a field'))}</button></form>
    ${cf.length ? `<div class="tw"><table><thead><tr><th>${esc(T('Champ', 'Field'))}</th><th>${esc(T('Rattaché à', 'Attached to'))}</th><th class="num">${esc(T('Valeurs renseignées', 'Filled values'))}</th><th></th></tr></thead><tbody>${cf.map(f => `<tr><td><b>${esc(f.label)}</b></td><td>${esc(T((SCOPES[f.scope] || [f.scope])[0], (SCOPES[f.scope] || [f.scope, f.scope])[1]))}</td><td class="num">${countUsed(f)}</td><td class="num x19ra"><button class="ghost icon" data-x19="rnf" data-id="${esc(f.id)}" title="${esc(T('Renommer', 'Rename'))}" aria-label="${esc(T('Renommer', 'Rename'))}">${ic('edit')}</button><button class="ghost icon" data-x19="delf" data-id="${esc(f.id)}" title="${esc(T('Supprimer le champ', 'Delete the field'))}" aria-label="${esc(T('Supprimer le champ', 'Delete the field'))}">${ic('trash')}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="mute">${esc(T('Aucun champ personnalisé pour l’instant. Importez un fichier avec des colonnes supplémentaires, ou ajoutez-en un ci-dessus.', 'No custom field yet. Import a file with extra columns, or add one above.'))}</p>`}</div>`;
  };

  /* ---------- 2. barre supérieure : 4 actions + menu ⚙ ---------- */
  const MENU = [
    ['theme', 'sun', '☀️ Mode clair', '☀️ Light mode', () => byId('theme') && byId('theme').click()],
    ['zout', null, 'A−  Réduire le texte', 'A−  Smaller text', () => byId('zout') && byId('zout').click()],
    ['zin', null, 'A+  Agrandir le texte', 'A+  Larger text', () => byId('zin') && byId('zin').click()],
    ['backup', 'save', 'Exporter mes données / Sauvegarde', 'Export my data / Backup', () => go('sauvegarde16')],
    ['guide', 'book', 'Mode d’emploi', 'User guide', () => go('aide17')],
    ['tour', 'target', 'Visite guidée', 'Guided tour', () => typeof startTour === 'function' && startTour(true)],
    ['refresh', 'refresh', 'Actualiser les données', 'Refresh data', () => typeof refreshData === 'function' && refreshData()],
    ['undo', 'undo', 'Annuler la dernière modification', 'Undo last change', () => byId('undo') && byId('undo').click()],
    ['fields', 'grid', 'Champs personnalisés', 'Custom fields', () => go('champs18')],
    ['install', 'upload', 'Installer l’application', 'Install the app', () => byId('install') && byId('install').click()],
    ['account', 'users', 'Mon compte & réglages', 'My account & settings', () => byId('tu') && byId('tu').click()],
    ['logout', 'logout', 'Se déconnecter', 'Sign out', () => byId('lo') && byId('lo').click()]
  ];
  function titleOf() {
    const n = (typeof NAV !== 'undefined' && NAV.find(x => x[0] === view)); const tab = document.querySelector('#x18tabs .tabs a.on');
    return (tab && tab.textContent.trim()) || (n && n.length > 2 && String(n[2]).replace(/^[^\wÀ-ÿ]+/, '')) || 'LUMENA';
  }
  function mobileChrome() {
    if (typeof ME === 'undefined' || !ME) return;
    const top = byId('top'); if (!top) return;
    const add = byId('topadd'); if (add && !add.querySelector('.lbl-m')) add.innerHTML = ic('plus') + ' <span class="lbl-d">' + esc(T('Ajout rapide', 'Quick add')) + '</span><span class="lbl-m">' + esc(T('Ajouter', 'Add')) + '</span>';
    let tt = byId('x20title'); if (!tt) { tt = document.createElement('div'); tt.id = 'x20title'; const mn = byId('menu'); (mn || top.firstChild).after(tt); }
    tt.textContent = titleOf();
    const nav = byId('nav'); if (nav && !byId('x20disp')) nav.insertAdjacentHTML('beforeend', `<button type="button" id="x20disp" class="ghost" data-x19="disp">${ic('settings')} ${esc(T('Réglages & Affichage', 'Settings & Display'))}</button>`);
    const th = byId('theme'); if (th) { const light = document.documentElement.dataset.theme === 'light'; th.title = light ? T('🌙 Mode sombre', '🌙 Dark mode') : T('☀️ Mode clair', '☀️ Light mode'); th.setAttribute('aria-label', th.title); }
  }
  function decorate() { sourceBar(); welcome(); news(); mobileChrome(); }
  function closeMenu() { const m = byId('x19m'); if (m) m.remove(); const s = byId('x19set'); if (s) s.setAttribute('aria-expanded', 'false'); }
  function openMenu() {
    closeMenu(); const s = byId('x19set') || byId('x20disp'); if (!s) return;
    const m = document.createElement('div'); m.id = 'x19m'; m.setAttribute('role', 'menu');
    const light = document.documentElement.dataset.theme === 'light';
    m.innerHTML = MENU.filter(([k]) => (k !== 'install' || byId('install')) && ((k !== 'zout' && k !== 'zin') || byId(k))).map(([k, ic_, fr, en]) => { if (k === 'theme') { fr = light ? '🌙 Mode sombre' : '☀️ Mode clair'; en = light ? '🌙 Dark mode' : '☀️ Light mode'; } return `<button type="button" role="menuitem" class="ghost" data-x19m="${k}">${ic_ ? ic(ic_) : ''} ${esc(T(fr, en))}</button>`; }).join('');
    document.body.appendChild(m); s.setAttribute('aria-expanded', 'true');
    const r = s.getBoundingClientRect(); m.style.top = (r.bottom + 6) + 'px'; m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
  }


  /* ---------- 5. barre « Source de données » + rechargement en 1 clic ---------- */
  function sourceBar() {
    let b = byId('x19src');
    if (typeof ME === 'undefined' || !ME) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'x19src'; const t = byId('x18tabs') || byId('top'); t.after(b); }
    const li = DB && DB.lastImport;
    const when = li ? new Date(li.at).toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
    b.innerHTML = `<span class="x19nav"><button type="button" class="ghost icon" data-x19="back" title="${esc(T('Page précédente', 'Previous page'))}" aria-label="${esc(T('Page précédente', 'Previous page'))}">←</button><button type="button" class="ghost icon" data-x19="fwd" title="${esc(T('Page suivante', 'Next page'))}" aria-label="${esc(T('Page suivante', 'Next page'))}">→</button></span><span class="mute small">${ic('file')} ${li ? esc(T('Dernier import : ', 'Last import: ')) + '<b>' + esc(li.file) + '</b> · ' + esc(when) : esc(T('Aucun fichier importé pour l’instant', 'No file imported yet'))}</span><button type="button" class="ghost" data-x19="reload" aria-label="${esc(T('Recharger / Mettre à jour', 'Reload / Update'))}" title="${esc(T('Choisissez la version modifiée de votre fichier : vos colonnes sont reconnues, puis un clic suffit pour mettre à jour', 'Pick the modified version of your file: your columns are recognised, then one click updates everything'))}">${ic('refresh')} <span class="lbl-d">${esc(T(li ? 'Recharger / Mettre à jour' : 'Importer un fichier', li ? 'Reload / Update' : 'Import a file'))}</span><span class="lbl-m">${esc(T(li ? 'Recharger' : 'Importer', li ? 'Reload' : 'Import'))}</span></button>`;
  }
  function pickFile() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.xls,.xlsm,.xlsb,.ods,.csv,.tsv,.txt,.pdf,.docx'; i.style.display = 'none';
    i.addEventListener('change', () => { const f = i.files && i.files[0]; i.remove(); if (!f) return; go('explorateur15'); if (window.x15Load) window.x15Load(f); });
    document.body.appendChild(i); i.click();
  }

  /* ---------- 6. assistant de démarrage (base vierge) + modèle Excel ---------- */
  const ESSENTIALS = [['Salaire', 'Revenu', 'Revenus'], ['Dividendes', 'Revenu', 'Revenus'], ['Loyer', 'Dépense Fixe', 'Besoins'], ['Alimentation', 'Dépense Variable', 'Besoins'], ['Transport', 'Dépense Variable', 'Besoins'], ['Loisirs', 'Dépense Variable', 'Envies'], ['Épargne', 'Épargne', 'Épargne'], ['Investissement bourse', 'Épargne', 'Investissement Bourse']];
  function startBlank() {
    DB.categories = DB.categories || [];
    const have = new Set(DB.categories.map(c => String(c.nom).toLowerCase()));
    ESSENTIALS.forEach(([nom, type, groupe]) => { if (!have.has(nom.toLowerCase())) DB.categories.push({ id: uid(), created: new Date().toISOString(), nom, type, groupe, budget: 0, contenu: 'Catégorie de départ' }); });
    DB.welcomeDone = 1; save(); toast(T('✔ Catégories essentielles prêtes : saisissez votre première écriture.', '✔ Essential categories ready: add your first entry.')); render();
  }
  async function downloadTemplate() {
    try {
      const X = await loadSheetJS();
      const wb = X.utils.book_new(), add = (n, rows, w) => { const ws = X.utils.aoa_to_sheet(rows); if (w) ws['!cols'] = w.map(x => ({ wch: x })); X.utils.book_append_sheet(wb, ws, n); };
      add('Saisie', [['Date', 'Type', 'Catégorie', 'Libellé', 'Montant', 'Statut', 'Mode de paiement']], [12, 20, 24, 30, 14, 12, 18]);
      add('Budget', [['Catégorie', 'Nature', 'Groupe', 'Prévu (moy.)']].concat(ESSENTIALS.map(([n, t, g]) => [n, t, g, 0])), [26, 22, 24, 14]);
      add('Épargne & Bourse', [['Objectif', 'Cible (FCFA)', 'Épargné à ce jour'], ['Épargne de précaution', 0, 0], ['Bourse', 0, 0]], [30, 16, 18]);
      add('Projets', [['Catégorie', 'Nature', 'Groupe', 'Prévu (moy.)']].concat(['Achat Véhicule', 'Frais Usage Véhicule', 'Dotation & Régul. Terrain', 'Mise en Valeur Terrain', 'Réserve Imprévu'].map(n => [n, 'Dépense Occasionnelle', 'Projets & Enveloppes', 0])), [28, 22, 24, 14]);
      add('Mode d’emploi', [['Remplissez les onglets, enregistrez (Ctrl+S) puis, dans LUMINA : Import & Rechargement ➜ choisissez ce fichier ➜ Synchroniser & Mettre à jour.'], ['« Prévu (moy.) » = budget MOYEN PAR MOIS (jamais un total annuel).'], ['Ajoutez librement des colonnes (Compte, Référence, Bénéficiaire…) : elles deviennent des champs personnalisés.'], ['Dates au format AAAA-MM-JJ. Type : Revenu, Dépense Fixe, Dépense Variable, Épargne…']], [110]);
      const out = X.write(wb, { type: 'array', bookType: 'xlsx' }), url = URL.createObjectURL(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a'); a.href = url; a.download = 'LUMINA-modele.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(T('✔ Modèle téléchargé : remplissez-le puis réimportez-le.', '✔ Template downloaded: fill it in then import it back.'));
    } catch (e) { toast('⚠ ' + (e && e.message || e)); }
  }
  function welcome() {
    if (typeof ME === 'undefined' || !ME || view !== 'dash' || !DB || DB.welcomeDone || (DB.finances || []).length || (DB.imp15 || []).length) return;
    const m = byId('main'); if (!m || byId('x19wel')) return;
    m.insertAdjacentHTML('afterbegin', `<div class="card" id="x19wel"><h2>${ic('rocket')} ${esc(T('Bienvenue — comment voulez-vous démarrer ?', 'Welcome — how do you want to start?'))}</h2>
    <div class="x19welg"><button type="button" data-x19="wel-import"><b>📂 ${esc(T('Importer mon propre fichier', 'Import my own file'))}</b><span>${esc(T('Excel, CSV, PDF ou Word : vos catégories, budgets moyens mensuels et champs sont créés en un clic.', 'Excel, CSV, PDF or Word: your categories, average monthly budgets and fields are created in one click.'))}</span></button>
    <button type="button" data-x19="wel-tpl"><b>✨ ${esc(T('Partir d’un modèle Excel prêt à l’emploi', 'Start from a ready-made Excel template'))}</b><span>${esc(T('Télécharge un fichier à remplir sur votre ordinateur (Saisie, Budget, Épargne & Bourse, Projets), puis réimportez-le.', 'Downloads a file to fill in on your computer (Entries, Budget, Savings & Stocks, Projects), then import it back.'))}</span></button>
    <button type="button" data-x19="wel-blank"><b>✍️ ${esc(T('Commencer vierge', 'Start blank'))}</b><span>${esc(T('Catégories essentielles seulement, aucune donnée fictive. Saisie manuelle.', 'Essential categories only, no sample data. Manual entry.'))}</span></button></div>
    <p class="small"><a href="#" data-x19="wel-skip">${esc(T('Plus tard', 'Later'))}</a></p></div>`);
  }


  /* ---------- 7. signalement des mises à jour : bandeau « nouvelle version » + « Nouveautés » (une fois par version) ---------- */
  const RELEASE = '2026-12-04-v47';
  const NEWS = [
    ['🔄 Recharger / Mettre à jour', 'Barre « Dernier import » sous le menu : un clic pour recharger votre fichier modifié ; vos colonnes sont reconnues.', '🔄 Reload / Update', '“Last import” bar under the menu: one click reloads your edited file; your columns are recognised.'],
    ['📥 Import adaptatif', 'Catégories, enveloppes et budgets moyens mensuels créés même sans écriture ; colonnes inconnues = champs personnalisés.', '📥 Adaptive import', 'Categories, envelopes and average monthly budgets created even without entries; unknown columns become custom fields.'],
    ['📈 Investissements', 'Liste de tous vos achats d’actions (dates croissantes) avec modifier / supprimer ; filtres Du / Au corrigés.', '📈 Investments', 'List of all your stock purchases (ascending dates) with edit / delete; Du / Au filters fixed.'],
    ['🚀 Bilan des projets', 'Versements classés par année puis par mois, avec filtres Année et Mois.', '🚀 Project review', 'Payments grouped by year then month, with Year and Month filters.'],
    ['✨ Nouveau départ', 'Écran d’accueil avec modèle Excel prêt à l’emploi, boutons ← → pour naviguer.', '✨ Fresh start', 'Welcome screen with a ready-made Excel template, ← → buttons to navigate.']
  ];
  const seenKey = 'lumina.seenRelease';
  function updateBanner(msg) {
    if (byId('x19upd')) return;
    const b = document.createElement('div'); b.id = 'x19upd'; b.setAttribute('role', 'status');
    b.innerHTML = `<span>${esc(msg || T('🔄 Une nouvelle version de LUMINA est disponible.', '🔄 A new version of LUMINA is available.'))}</span><button type="button" data-x19="upd-go">${esc(T('Mettre à jour', 'Update now'))}</button><button type="button" class="ghost" data-x19="upd-later" aria-label="${esc(T('Plus tard', 'Later'))}">✕</button>`;
    document.body.appendChild(b);
  }
  window.x19UpdateReady = updateBanner;
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) updateBanner(); });
    navigator.serviceWorker.getRegistration().then(reg => {
      if (!reg) return;
      reg.addEventListener('updatefound', () => { const nw = reg.installing; if (nw) nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) updateBanner(); }); });
      const chk = () => { try { reg.update(); } catch (e) { /* hors-ligne */ } };
      setInterval(chk, 30 * 60 * 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) chk(); });
    }).catch(() => {});
  }
  function news() {
    if (typeof ME === 'undefined' || !ME || view !== 'dash' || byId('x19news')) return;
    let seen = null; try { seen = localStorage.getItem(seenKey); } catch (e) { return; }
    if (seen === RELEASE) return;
    const hasData = (DB.finances || []).length || (DB.imp15 || []).length || (DB.categories || []).some(c => c.budget);
    if (!hasData) { try { localStorage.setItem(seenKey, RELEASE); } catch (e) { /* ok */ } return; }   /* nouvel utilisateur : rien à signaler */
    const m = byId('main'); if (!m) return;
    m.insertAdjacentHTML('afterbegin', `<div class="card" id="x19news"><h2>${ic('sparkles')} ${esc(T('Nouveautés de LUMINA', 'What’s new in LUMINA'))}</h2><ul class="x19newsl">${NEWS.map(n => `<li><b>${esc(T(n[0], n[2]))}</b> — ${esc(T(n[1], n[3]))}</li>`).join('')}</ul><p class="acts"><button type="button" data-x19="news-ok">${esc(T('Compris', 'Got it'))}</button><button type="button" class="ghost" data-x19="news-guide">${esc(T('Voir le mode d’emploi', 'Open the user guide'))}</button></p></div>`);
  }


  /* ---------- 8. Espace administrateur : vue d'ensemble, comptes, zone de test (suppression en masse) ---------- */
  const kb = n => (n / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Ko';
  function sizeOf(id) { try { return (localStorage.getItem(dataKey(id)) || '').length + (localStorage.getItem('lumina.hist.' + id) || '').length; } catch (e) { return 0; } }
  function adminExtra() {
    const us = users(), admins = us.filter(u => u.role === 'admin').length, tot = us.reduce((a, u) => a + sizeOf(u.id), 0), others = us.filter(u => u.id !== ME.id);
    return `<div class="card" id="x19adm"><h2>${ic('shield')} Espace administrateur — vue d’ensemble</h2>
    <div class="grid"><div class="stat s1"><small>Comptes</small><b>${us.length}</b></div><div class="stat"><small>Administrateurs</small><b>${admins}</b></div><div class="stat"><small>Utilisateurs</small><b>${us.length - admins}</b></div><div class="stat s3"><small>Stockage total (comptes)</small><b>${kb(tot)}</b></div></div>
    <div class="tw" style="margin-top:10px"><table><thead><tr><th>Compte</th><th>Rôle</th><th>Créé le</th><th class="num">Taille des données</th></tr></thead><tbody>${us.map(u => `<tr><td><b>${esc(u.nom)}</b>${u.id === ME.id ? ' <span class="mute">(vous)</span>' : ''}</td><td>${esc(u.role === 'admin' ? 'Administrateur' : 'Utilisateur')}</td><td>${esc((u.created || '').slice(0, 10))}</td><td class="num">${kb(sizeOf(u.id))}</td></tr>`).join('')}</tbody></table></div>
    <p class="mute small">Par confidentialité, seule la taille des données est visible : le contenu financier de chaque compte reste privé.</p></div>
    <div class="card" id="x19test"><h2>${ic('flask')} Zone de test — supprimer les comptes existants</h2>
    <p class="mute small" style="margin:0 0 8px">Supprime <b>tous les comptes sauf le vôtre</b>, avec leurs données et leur historique, sur cet appareil. Action définitive : utile pour repartir d’un environnement de test propre.</p>
    <button type="button" class="ghost danger" data-x19="purge-others" ${others.length ? '' : 'disabled'} title="${esc(others.length ? 'Supprime ' + others.length + ' compte(s) autre(s) que le vôtre' : 'Aucun autre compte à supprimer')}">${ic('trash')} Supprimer les ${others.length} autre(s) compte(s)</button></div>`;
  }
  if (typeof admin === 'function') {
    const a0 = admin;
    PAGES.admin = function (el) { a0(el); if (typeof isAdmin === 'function' && isAdmin() && el && el.firstElementChild) { const head = el.querySelector('.head'); (head || el.firstElementChild).insertAdjacentHTML('afterend', adminExtra()); } };
  }
  function purgeOthers() {
    if (typeof isAdmin !== 'function' || !isAdmin()) return;
    const us = users(), others = us.filter(u => u.id !== ME.id); if (!others.length) { toast(T('Aucun autre compte.', 'No other account.')); return; }
    const r = prompt(T('Supprimer définitivement ' + others.length + ' compte(s) et toutes leurs données ?\nTapez SUPPRIMER pour confirmer.', 'Permanently delete ' + others.length + ' account(s) and all their data?\nType SUPPRIMER to confirm.'));
    if (r !== 'SUPPRIMER') { toast(T('Suppression annulée.', 'Deletion cancelled.')); return; }
    others.forEach(u => { try { localStorage.removeItem(dataKey(u.id)); localStorage.removeItem('lumina.hist.' + u.id); localStorage.removeItem('lumina.customCategories.' + u.id); } catch (e) { /* ok */ } });
    putUsers(us.filter(u => u.id === ME.id)); toast(T('🗑 ' + others.length + ' compte(s) supprimé(s).', '🗑 ' + others.length + ' account(s) deleted.')); render();
  }

  /* ---------- 3. événements (délégation) ---------- */
  document.addEventListener('click', ev => {
    const t = ev.target; if (!t || !t.closest) return;
    if (t.closest('#x19set') || t.closest('[data-x19=disp]')) { ev.preventDefault(); if (byId('x19m')) closeMenu(); else openMenu(); return; }
    const mi = t.closest('[data-x19m]');
    if (mi) { const it = MENU.find(x => x[0] === mi.dataset.x19m); closeMenu(); document.body.classList.remove('navopen'); if (it) it[4](); return; }
    if (!t.closest('#x19m')) closeMenu();
    const b = t.closest('[data-x19]'); if (!b || !ME) return;
    const k = b.dataset.x19;
    if (k === 'purge-others') { ev.preventDefault(); purgeOthers(); return; }
    if (k === 'upd-go') { ev.preventDefault(); location.reload(); return; }
    if (k === 'upd-later') { ev.preventDefault(); const u = byId('x19upd'); if (u) u.remove(); return; }
    if (k === 'news-ok' || k === 'news-guide') { ev.preventDefault(); try { localStorage.setItem(seenKey, RELEASE); } catch (e) { /* ok */ } const n = byId('x19news'); if (n) n.remove(); if (k === 'news-guide') go('aide17'); return; }
    if (k === 'back') { ev.preventDefault(); history.back(); return; }
    if (k === 'fwd') { ev.preventDefault(); history.forward(); return; }
    if (k === 'reload') { ev.preventDefault(); pickFile(); return; }
    if (k === 'wel-import') { ev.preventDefault(); DB.welcomeDone = 1; save(); go('explorateur15'); return; }
    if (k === 'wel-tpl') { ev.preventDefault(); downloadTemplate(); return; }
    if (k === 'wel-blank') { ev.preventDefault(); startBlank(); return; }
    if (k === 'wel-skip') { ev.preventDefault(); DB.welcomeDone = 1; save(); render(); return; }
    if (k === 'mkenv') {
      ev.preventDefault();
      const n = b.dataset.n;
      if (n) {
        const P = window.FileImportParser;
        if (!(DB.categories || []).some(c => String(c.nom).toLowerCase() === n.toLowerCase())) { (DB.categories = DB.categories || []).push({ id: uid(), created: new Date().toISOString(), nom: n, type: 'Dépense Occasionnelle', groupe: 'Projets & Enveloppes', budget: 0, enveloppe: P && P.envelopeOf ? P.envelopeOf(n) || n : n, contenu: 'Enveloppe créée manuellement' }); save(); }
        toast(T('Enveloppe « ' + n + ' » créée : renseignez son budget moyen mensuel (✏️).', 'Envelope "' + n + '" created: set its average monthly budget (✏️).'));
        render();
      } else openForm('categories', null, { type: 'Dépense Occasionnelle', groupe: 'Projets & Enveloppes' });
    } else if (k === 'delf') { removeField(b.dataset.id); render(); }
    else if (k === 'rnf') { renameField(b.dataset.id); render(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  /* retour visuel immédiat sur les onglets et la barre basse (avant même le rendu de la page) */
  document.addEventListener('pointerdown', e => { const a = e.target.closest && e.target.closest('#x18bnav a[data-go],#x18tabs a[data-go]'); if (!a || a.classList.contains('on')) return; const box = a.closest('#x18bnav,.tabs,.x18chips'); if (box) box.querySelectorAll('.on').forEach(x => x.classList.remove('on')); a.classList.add('on'); }, { passive: true });
  document.addEventListener('submit', ev => {
    if (!ev.target || ev.target.id !== 'x19cf') return;
    ev.preventDefault();
    if (addField(byId('x19cfn').value, byId('x19cfs').value)) render();
  });

  /* ---------- 4. Investissements : liste de TOUS les achats d'actions (écritures + positions), dates croissantes ---------- */
  function purchases() {
    const U = window.FileImportParser && window.FileImportParser.util; if (!U) return [];
    const out = [], u = (typeof UI !== 'undefined' && UI.investissements) || {}, q = String(u.q || '').toLowerCase();
    let lo = u.from || '', hi = u.to || ''; if (lo && hi && lo > hi) [lo, hi] = [hi, lo];
    /* la liste suit la recherche et la période « Du / Au » de la page */
    const keep = o => (!lo || o.date >= lo) && (!hi || o.date <= hi) && (!q || (o.libelle + ' ' + o.src + ' ' + o.date).toLowerCase().includes(q));
    (DB.finances || []).forEach(i => {
      if (!i.date || i.statut === '❌ Annulé' || i.type === 'Revenu') return;
      const txt = (i.cat || '') + ' ' + (i.libelle || '');
      if (U.isDividend(txt) || !U.isBourse(txt)) return;
      out.push({ id: i.id, date: String(i.date).slice(0, 10), libelle: i.libelle || i.cat || '', montant: num(i.montant), src: i.cat || '' });
    });
    (DB.investissements || []).forEach(i => { if (i.date && num(i.investi) > 0 && !out.some(o => o.date === String(i.date).slice(0, 10) && o.montant === num(i.investi))) out.push({ date: String(i.date).slice(0, 10), libelle: i.actif, montant: num(i.investi), src: 'Portefeuille' }); });
    return out.filter(keep).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  if (MODULES.investissements) {
    const t0 = MODULES.investissements.top;
    MODULES.investissements.top = function () {
      const L = purchases(), tot = L.reduce((a, x) => a + x.montant, 0);
      const card = `<div class="card"><h2>${ic('trend')} ${esc(T('Achats d’actions et versements bourse', 'Stock purchases and payments'))}</h2>${L.length ? `<div class="tw" style="max-height:340px;overflow:auto"><table><thead><tr><th>Date ▲</th><th>${esc(T('Libellé', 'Label'))}</th><th>${esc(T('Source', 'Source'))}</th><th class="num">${esc(T('Montant', 'Amount'))}</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.libelle)}</td><td class="mute">${esc(x.src)}</td><td class="num">${fmt(x.montant)}</td><td class="num x19ra">${x.id ? `<button class="ghost icon" data-e="${esc(x.id)}" data-k="finances" title="${esc(T('Modifier cette ligne', 'Edit this line'))}" aria-label="${esc(T('Modifier cette ligne', 'Edit this line'))}">${ic('edit')}</button><button class="ghost icon" data-act="del" data-k="finances" data-id="${esc(x.id)}" title="${esc(T('Retirer cette ligne des achats (supprime l’écriture, annulable)', 'Remove this line (deletes the entry, can be undone)'))}" aria-label="${esc(T('Supprimer cette ligne', 'Delete this line'))}">${ic('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="mute small">${L.length} ${esc(T('ligne(s), toutes années confondues', 'line(s), all years'))} · ${esc(T('Total', 'Total'))} <b>${fmt(tot)}</b></p>` : `<p class="mute">${esc(T('Aucun achat détecté : importez votre classeur (Explorateur) ou saisissez vos versements dans la catégorie « Investissement bourse ».', 'No purchase found: import your workbook or record payments in the “Investissement bourse” category.'))}</p>`}</div>`;
      return card + (t0 ? t0.apply(this, arguments) : '');
    };
  }
})();
