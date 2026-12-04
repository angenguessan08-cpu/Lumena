/* =====================================================================
   LUMINA — navigation en 5 pôles (v18)
   Remplace le menu à ~30 entrées : 5 pôles + onglets internes + « Espace Organisation » repliable.
   - Aucun identifiant de page n'est modifié (les liens data-go et les #hash existants fonctionnent) ; aucune donnée n'est touchée.
   - Réglages : interrupteurs d'affichage des rubriques optionnelles (profile.modulesOff).
   - Actions rapides en haut (Saisir · Importer · Épargne & Bourse) + raccourcis N / I / E.
   - Mobile (≤ 760 px) : barre de navigation basse à 5 icônes.
   - Nouvelles vues : « Dividendes » (div18) et « 5 Projets & Enveloppes » (env18), calculées à partir des données existantes.
   ===================================================================== */
(function () {
  'use strict';
  const T = (fr, en) => (typeof LANG !== 'undefined' && LANG !== 'fr') ? en : fr;
  const L = o => T(o.fr, o.en || o.fr);
  const byId = id => document.getElementById(id);

  /* l'ancien regroupement partiel (modules8) est remplacé par celui-ci */
  try { if (typeof NAVG !== 'undefined') NAVG.length = 0; } catch (e) { /* facultatif */ }

  /* ---------- configuration des pôles ---------- */
  const SUBL = {
    budget: { fr: 'Cible vs réel', en: 'Target vs actual' }, recapcat: { fr: 'Récap par catégorie', en: 'Category recap' }, budgetia: { fr: 'Conseils & budget cible', en: 'Advice & target budget' },
    finances: { fr: 'Toutes les opérations', en: 'All entries' },
    compare: { fr: 'Comparaison d’années', en: 'Year comparison' }, budgetan: { fr: 'Plan 12 mois', en: '12-month plan' }, budgettri: { fr: 'Trimestres', en: 'Quarters' }, scen13: { fr: 'Scénarios', en: 'Scenarios' },
    categories: { fr: 'Catégories', en: 'Categories' },
    objectifs: { fr: 'Objectifs d’épargne', en: 'Savings goals' }, epargne: { fr: 'Plan d’épargne', en: 'Savings plan' }, plan15: { fr: 'Plan financier', en: 'Financial plan' },
    bourse: { fr: 'Ordres BRVM', en: 'BRVM orders' }, investissements: { fr: 'Portefeuille', en: 'Portfolio' }, div18: { fr: 'Dividendes', en: 'Dividends' }, micro: { fr: 'Micro-investissement', en: 'Micro-investing' }, collectif: { fr: 'Fonds collectif', en: 'Collective fund' },
    env18: { fr: 'Les 5 enveloppes', en: 'The 5 envelopes' }, projets: { fr: 'Projets', en: 'Projects' }, bilanproj: { fr: 'Bilan des projets', en: 'Project review' },
    explorateur15: { fr: 'Explorateur Excel', en: 'Excel explorer' }, champs18: { fr: 'Champs personnalisés', en: 'Custom fields' }, sauvegarde16: { fr: 'Sauvegarde', en: 'Backup' }, historique: { fr: 'Historique & restauration', en: 'History & restore' }, importer: { fr: 'Texte collé / avancé', en: 'Pasted text / advanced' }, fichier13: { fr: 'Pages de feuilles', en: 'Sheet pages' },
    aide17: { fr: 'Mode d’emploi', en: 'User guide' }, apropos: { fr: 'À propos', en: 'About' }, contact: { fr: 'Contact & support', en: 'Contact & support' }
  };
  const POLES = [
    { id: 'dash', icon: 'home', fr: 'Tableau de bord', en: 'Dashboard', go: 'dash', short: { fr: 'Accueil', en: 'Home' }, tabs: null },
    { id: 'budget', icon: 'wallet', fr: 'Budget & Transactions', en: 'Budget & Transactions', short: { fr: 'Budget', en: 'Budget' }, tabs: [
      { v: 'budget', fr: 'Mensuel', en: 'Monthly', sub: ['budget', 'recapcat', 'budgetia'] },
      { v: 'finances', fr: 'Saisies', en: 'Entries', sub: ['finances'] },
      { v: 'compare', fr: 'Comparatif', en: 'Comparison', sub: ['compare', 'budgetan', 'budgettri', 'scen13'] },
      { v: 'categories', fr: 'Catégories', en: 'Categories', sub: ['categories'] }] },
    { id: 'epargne', icon: 'target', fr: 'Épargne, Bourse & Projets', en: 'Savings, Stocks & Projects', short: { fr: 'Épargne', en: 'Savings' }, tabs: [
      { v: 'objectifs', fr: 'Objectifs Épargne', en: 'Savings goals', sub: ['objectifs', 'epargne', 'plan15'] },
      { v: 'bourse', fr: 'Bourse & Dividendes', en: 'Stocks & dividends', sub: ['bourse', 'investissements', 'div18', 'micro', 'collectif'] },
      { v: 'env18', fr: 'Projets & Enveloppes', en: 'Projects & envelopes', sub: ['env18', 'projets', 'bilanproj'] }] },
    { id: 'import', icon: 'upload', fr: 'Import & Rechargement', en: 'Import & Reload', short: { fr: 'Import', en: 'Import' }, tabs: [
      { v: 'explorateur15', fr: 'Explorateur Excel/Fichiers', en: 'Excel/Files explorer', sub: ['explorateur15'] },
      { v: 'champs18', fr: 'Champs personnalisés', en: 'Custom fields', sub: ['champs18'] },
      { v: 'sauvegarde16', fr: 'Sauvegarde & Export', en: 'Backup & export', sub: ['sauvegarde16', 'historique'] },
      { v: 'importer', fr: 'Import avancé', en: 'Advanced import', sub: ['importer', 'fichier13'] }] },
    { id: 'aide', icon: 'book', fr: 'Guide & Mode d’emploi', en: 'Guide & User manual', short: { fr: 'Aide', en: 'Help' }, tabs: [
      { v: 'aide17', fr: 'Mode d’emploi', en: 'User guide', sub: ['aide17'] },
      { v: 'apropos', fr: 'À propos', en: 'About', sub: ['apropos'] },
      { v: 'contact', fr: 'Contact & support', en: 'Contact & support', sub: ['contact'] }] }
  ];
  poleGo(); function poleGo() { POLES.forEach(p => { if (!p.go) p.go = p.tabs[0].v; }); }
  const ORG = [
    { h: { fr: 'Organisation', en: 'Organisation' }, items: ['planning', 'taches', 'contacts', 'notes', 'actus'] },
    { h: { fr: 'Personnel', en: 'Personal' }, items: ['journal', 'sante', 'traitements', 'nutrition', 'humeur', 'coffre'] },
    { h: { fr: 'Outils', en: 'Tools' }, items: ['ia'] }
  ];
  const ORG_ALL = ORG.flatMap(g => g.items);
  const navLabel = id => { const n = NAV.find(x => x[0] === id); return n ? n[2] : id; };
  const navIcon = id => { const n = NAV.find(x => x[0] === id); return n ? n[1] : 'folder'; };
  const off = () => (DB && DB.profile && Array.isArray(DB.profile.modulesOff)) ? DB.profile.modulesOff : [];

  /* vues ajoutées à la liste des pages valides (le menu latéral, lui, est construit par ce module) */
  [['env18', 'rocket', '5 Projets & Enveloppes'], ['div18', 'trend', 'Dividendes']].forEach(n => { if (!NAV.some(x => x[0] === n[0])) NAV.push(n); });

  const g13n = () => { try { return ((DB.g13 && DB.g13.sheets) || []).length; } catch (e) { return 0; } };
  const subOk = v => v === 'fichier13' ? g13n() > 0 : v === 'collectif' ? !!(DB.profile && DB.profile.collectif) : true;
  const poleOf = v => POLES.find(p => p.id === 'dash' ? v === 'dash' : p.tabs.some(t => t.sub.includes(v)));
  const inOrg = v => ORG_ALL.includes(v);

  /* ---------- barre latérale ---------- */
  const X = { orgOpen: false };
  function navHtml() {
    const cur = view, pole = poleOf(cur);
    const links = POLES.map(p => `<a data-go="${p.go}" class="${pole && pole.id === p.id ? 'on' : ''}" title="${esc(L(p))}">${ic(p.icon)}<span>${esc(L(p))}</span></a>`).join('');
    const hidden = off();
    const groups = ORG.map(g => {
      const its = g.items.filter(id => !hidden.includes(id) && NAV.some(n => n[0] === id));
      return its.length ? `<div class="x18sub">${esc(L(g.h))}</div>${its.map(id => `<a data-go="${id}" class="${id === cur ? 'on' : ''}">${ic(navIcon(id))}<span>${esc(navLabel(id))}</span></a>`).join('')}` : '';
    }).join('');
    const open = X.orgOpen || inOrg(cur);
    return `<div class="logo"><img src="logo.svg" alt=""><div><b>LUMINA</b></div></div>${links}
    <details class="x18org" id="x18org" ${open ? 'open' : ''}><summary>${ic('folder')}<span>🧰 ${esc(T('Espace Organisation (Optionnel)', 'Organisation space (Optional)'))}</span></summary>${groups || `<p class="mute small" style="padding:6px 12px">${esc(T('Toutes les rubriques sont masquées (Réglages).', 'All sections are hidden (Settings).'))}</p>`}</details>`;
  }
  function tabsHtml() {
    const pole = poleOf(view); if (!pole || !pole.tabs) return '';
    const tab = pole.tabs.find(t => t.sub.includes(view)); if (!tab) return '';
    const row1 = pole.tabs.map(t => `<a data-go="${t.v}" role="tab" class="${t === tab ? 'on' : ''}">${esc(L(t))}</a>`).join('');
    const subs = tab.sub.filter(subOk);
    const row2 = subs.length > 1 ? `<div class="x18chips" role="group">${subs.map(v => `<a data-go="${v}" class="${v === view ? 'on' : ''}">${esc(L(SUBL[v] || { fr: v }))}</a>`).join('')}</div>` : '';
    return `<div class="tabs" role="tablist">${row1}</div>${row2}`;
  }
  function bnavHtml() {
    const pole = poleOf(view);
    return POLES.map(p => `<a data-go="${p.go}" class="${pole && pole.id === p.id ? 'on' : ''}" aria-label="${esc(L(p))}">${ic(p.icon)}<span>${esc(L(p.short))}</span></a>`).join('');
  }
  function ensure() {
    let t = byId('x18tabs'); if (!t) { t = document.createElement('div'); t.id = 'x18tabs'; byId('top').after(t); }
    let b = byId('x18bnav'); if (!b) { b = document.createElement('nav'); b.id = 'x18bnav'; b.setAttribute('aria-label', 'Navigation'); document.body.appendChild(b); }
    const add = byId('topadd');
    if (add && !byId('x18qi')) {
      const mk = (id, go, icon, fr, en) => { const a = document.createElement('button'); a.id = id; a.type = 'button'; a.className = 'ghost x18q'; a.dataset.go = go; a.dataset.fr = fr; a.dataset.en = en; a.innerHTML = ic(icon) + '<span class="lbl"></span>'; return a; };
      add.after(mk('x18qi', 'explorateur15', 'upload', 'Importer Excel', 'Import Excel'), mk('x18qe', 'objectifs', 'coins', 'Épargne & Bourse', 'Savings & Stocks'));
    }
  }
  function build() {
    if (!ME) return;
    ensure();
    const MK = '<i data-x18m hidden></i>', setH = (id, h) => { const e = byId(id); if (!e) return; const html = h ? MK + h : '', ok = h ? !!e.querySelector(':scope > [data-x18m]') : !e.firstElementChild; if (e.dataset.h !== h || !ok) { e.innerHTML = html; e.dataset.h = h; } };   /* aucun re-rendu inutile ; marqueur = détecte un rendu d'un autre module */   /* aucun re-rendu inutile à chaque clic */
    setH('nav', navHtml()); setH('x18tabs', tabsHtml()); setH('x18bnav', bnavHtml());
    [['x18qi', 'Importer un classeur Excel (raccourci : I)', 'Import an Excel workbook (shortcut: I)'], ['x18qe', 'Voir l’épargne et la bourse (raccourci : E)', 'View savings and stocks (shortcut: E)']].forEach(([id, fr, en]) => {
      const b = byId(id); if (!b) return; b.title = T(fr, en); b.setAttribute('aria-label', T(fr, en)); b.lastChild.textContent = ' ' + T(b.dataset.fr, b.dataset.en);
    });
    const add = byId('topadd'); if (add && !/\(N\)/.test(add.title)) add.title += ' (N)';
  }
  const prevRender = render;
  render = function () { prevRender.apply(this, arguments); try { build(); } catch (e) { console.error('LUMINA v18 :', e); } };

  /* mémorise l'état ouvert / fermé de l'Espace Organisation (l'événement toggle ne remonte pas : capture) */
  document.addEventListener('toggle', e => { if (e.target && e.target.id === 'x18org') X.orgOpen = e.target.open; }, true);

  /* ---------- raccourcis clavier : N saisir · I importer · E épargne & bourse ---------- */
  document.addEventListener('keydown', e => {
    if (!ME || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    if (document.querySelector('#x17tour,.onb,.modal,#x16wz')) return;
    const k = String(e.key).toLowerCase();
    if (k === 'n') { const a = byId('topadd'); if (a) { e.preventDefault(); a.click(); } }
    else if (k === 'i') { e.preventDefault(); go('explorateur15'); }
    else if (k === 'e') { e.preventDefault(); go('objectifs'); }
  });

  /* ---------- menu du compte (Réglages · Bac à sable · Administration · rubriques optionnelles sur mobile) ---------- */
  function closeUM() { const m = byId('x18um'); if (m) m.remove(); }
  byId('tu').onclick = e => {
    e.stopPropagation();
    if (byId('x18um')) { closeUM(); return; }
    const m = document.createElement('div'); m.id = 'x18um'; m.className = 'x18um'; m.setAttribute('role', 'menu');
    const item = (v, ic_, label) => `<a data-go="${v}" role="menuitem">${ic(ic_)}<span>${esc(label)}</span></a>`;
    const hidden = off();
    m.innerHTML = item('reglages', 'settings', T('Réglages & mon compte', 'Settings & my account')) + item('sandbox16', 'flask', T('Bac à sable KYC', 'KYC sandbox')) + (typeof isAdmin === 'function' && isAdmin() ? item('admin', 'code', T('Administration', 'Administration')) : '') +
      `<div class="x18org-m"><div class="x18sub">🧰 ${esc(T('Espace Organisation', 'Organisation space'))}</div>${ORG_ALL.filter(id => !hidden.includes(id) && NAV.some(n => n[0] === id)).map(id => item(id, navIcon(id), navLabel(id))).join('')}</div>`;
    document.body.appendChild(m);
    const r = byId('tu').getBoundingClientRect(); m.style.top = (r.bottom + 6) + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px';
  };
  document.addEventListener('click', e => { if (byId('x18um') && !e.target.closest('#tu')) closeUM(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeUM(); });

  /* ---------- Réglages : interrupteurs de l'Espace Organisation + accès avancés ---------- */
  const reglages0 = PAGES.reglages;
  PAGES.reglages = function (el) {
    reglages0(el);
    const hidden = off(), c = document.createElement('div'); c.className = 'card';
    c.innerHTML = `<h2>🧰 ${esc(T('Espace Organisation — rubriques affichées', 'Organisation space — visible sections'))}</h2>
      <p class="mute small">${esc(T('Masquer une rubrique ne supprime aucune donnée : elle reste intacte et réapparaît dès que vous la réactivez.', 'Hiding a section deletes no data: it stays intact and comes back as soon as you turn it on again.'))}</p>
      <div class="x18tog">${ORG_ALL.filter(id => NAV.some(n => n[0] === id)).map(id => `<label class="chk"><input type="checkbox" data-x18="tog" data-k="${esc(id)}" ${hidden.includes(id) ? '' : 'checked'}> ${esc(navLabel(id))}</label>`).join('')}</div>
      <h2 style="margin-top:14px">${esc(T('Avancé', 'Advanced'))}</h2><p class="acts"><button class="ghost" data-go="sandbox16">${ic('flask')} ${esc(T('Bac à sable KYC (simulation)', 'KYC sandbox (simulation)'))}</button>${typeof isAdmin === 'function' && isAdmin() ? ` <button class="ghost" data-go="admin">${ic('code')} ${esc(T('Administration', 'Administration'))}</button>` : ''}</p>`;
    el.appendChild(c);
  };
  document.addEventListener('change', e => {
    const t = e.target; if (!t || !t.dataset || t.dataset.x18 !== 'tog') return;
    const set = new Set(off()); if (t.checked) set.delete(t.dataset.k); else set.add(t.dataset.k);
    DB.profile = Object.assign({}, DB.profile, { modulesOff: [...set] }); save(); build();
  });

  /* ---------- Tableau de bord : « Nouvelle saisie », « Importer Excel », tuile Bourse & Dividendes ---------- */
  const dash0 = PAGES.dash;
  PAGES.dash = function (el) {
    dash0(el);
    try {
      const qa = el.querySelector('.qa');
      if (qa) qa.insertAdjacentHTML('afterbegin', `<button data-new="finances">${ic('plus')} ${esc(T('Nouvelle saisie', 'New entry'))}</button><button data-go="explorateur15">${ic('upload')} ${esc(T('Importer Excel', 'Import Excel'))}</button>`);
      const grid = el.querySelector('.grid');
      if (grid && typeof periodItems === 'function') {
        const a = periodItems(DS.y, DS.m, DS.base).filter(i => i.statut !== '❌ Annulé');
        const div = a.filter(i => i.cat === 'Dividendes').reduce((x, i) => x + num(i.montant), 0);
        const inv = a.filter(i => i.type === 'Épargne' && grpOfCat(i.cat) === 'Investissement Bourse').reduce((x, i) => x + num(i.montant), 0);
        grid.insertAdjacentHTML('beforeend', `<div class="stat s3 x18click" data-go="div18" role="link" tabindex="0" title="${esc(T('Ouvrir Bourse & Dividendes', 'Open Stocks & dividends'))}"><small>${esc(T('Bourse & Dividendes', 'Stocks & dividends'))}</small><b class="${div ? 'good' : ''}">${fmt(div)}</b><small>${esc(T('versé en bourse', 'invested'))} ${fmt(inv)}</small></div>`);
      }
    } catch (e) { console.error('LUMINA v18 (tableau de bord) :', e); }
  };
  document.addEventListener('keydown', e => { const t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t && t.classList && t.classList.contains('x18click')) { e.preventDefault(); go(t.dataset.go); } });

  /* ---------- données communes aux nouvelles vues ---------- */
  const live = i => i.statut !== '❌ Annulé';
  const grpOfCat = nom => { const c = list('categories').find(x => x.nom === nom); return c ? c.groupe : (nom === 'Investissement bourse' ? 'Investissement Bourse' : ''); };
  const years18 = () => years().slice().reverse();   /* toutes les années du sélecteur maître (2020 → N+15 + années des données), de la plus récente à la plus ancienne */
  const V = { y: String(new Date().getFullYear()) };
  const yearSel = () => `<label class="small">${esc(T('Année', 'Year'))} <select data-x18="year">${years18().map(y => `<option ${y === V.y ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select></label>`;
  document.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.x18 === 'year') { V.y = t.value; render(); } });

  /* ---------- vue « Dividendes » (Bourse & Dividendes) ---------- */
  function divPage(el) {
    const y = V.y, MOIS_ = typeof MOIS !== 'undefined' ? MOIS : ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
    const fin = list('finances').filter(i => live(i) && String(i.date || '').startsWith(y));
    const divs = fin.filter(i => i.cat === 'Dividendes' || (i.type === 'Revenu' && /divid[ae]n[dt]e/i.test(i.libelle || '')));
    const ops = list('bourse').filter(o => o.type === 'Dividende' && String(o.date || '').startsWith(y));
    const flux = fin.filter(i => i.type === 'Épargne' && grpOfCat(i.cat) === 'Investissement Bourse');
    const m = Array.from({ length: 12 }, () => ({ d: 0, f: 0 }));
    const mo = d => Math.max(0, Math.min(11, parseInt(String(d || '').slice(5, 7), 10) - 1 || 0));
    divs.forEach(i => { m[mo(i.date)].d += num(i.montant); }); ops.forEach(o => { m[mo(o.date)].d += num(o.qte) * num(o.pu); }); flux.forEach(i => { m[mo(i.date)].f += num(i.montant); });
    const totD = m.reduce((a, x) => a + x.d, 0), totF = m.reduce((a, x) => a + x.f, 0);
    const last = divs.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 40);
    el.innerHTML = `<div class="head"><h1>${ic('trend')} ${esc(T('Bourse & Dividendes', 'Stocks & dividends'))}</h1><div class="acts">${yearSel()}<button data-new="finances" data-pre="type=Revenu&cat=Dividendes">${ic('plus')} ${esc(T('Dividende reçu', 'Dividend received'))}</button><button class="ghost" data-go="explorateur15">${ic('upload')} ${esc(T('Importer Excel', 'Import Excel'))}</button></div></div>
    <div class="grid"><div class="stat s3"><small>${esc(T('Dividendes perçus', 'Dividends received'))} ${esc(y)}</small><b class="good">${fmt(totD)}</b><small>${divs.length + ops.length} ${esc(T('ligne(s)', 'line(s)'))}</small></div><div class="stat"><small>${esc(T('Versé en bourse', 'Invested in stocks'))} ${esc(y)}</small><b>${fmt(totF)}</b><small>${flux.length} ${esc(T('versement(s)', 'payment(s)'))}</small></div><div class="stat s2"><small>${esc(T('Dividendes − versements', 'Dividends − payments'))}</small><b>${fmt(totD - totF)}</b></div></div>
    <div class="card"><h2>${esc(T('Mois par mois', 'Month by month'))}</h2><div class="tw"><table><thead><tr><th>${esc(T('Mois', 'Month'))}</th><th class="num">${esc(T('Dividendes', 'Dividends'))}</th><th class="num">${esc(T('Versements bourse', 'Stock payments'))}</th></tr></thead><tbody>${m.map((x, i) => `<tr><td>${esc(MOIS_[i])}</td><td class="num">${x.d ? fmt(x.d) : '—'}</td><td class="num">${x.f ? fmt(x.f) : '—'}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h2>${esc(T('Derniers dividendes', 'Latest dividends'))}</h2>${last.length ? `<div class="tw"><table><thead><tr><th>Date</th><th>${esc(T('Libellé', 'Label'))}</th><th class="num">${esc(T('Montant', 'Amount'))}</th><th></th></tr></thead><tbody>${last.map(i => `<tr><td>${esc(i.date)}</td><td>${esc(i.libelle || i.cat)}</td><td class="num">${fmt(num(i.montant))}</td><td class="num x19ra"><button class="ghost icon" data-e="${esc(i.id)}" data-k="finances" title="${esc(T('Modifier cette ligne', 'Edit this line'))}" aria-label="${esc(T('Modifier cette ligne', 'Edit this line'))}">${ic('edit')}</button><button class="ghost icon" data-act="del" data-k="finances" data-id="${esc(i.id)}" title="${esc(T('Supprimer cette ligne (annulable)', 'Delete this line (can be undone)'))}" aria-label="${esc(T('Supprimer cette ligne', 'Delete this line'))}">${ic('trash')}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="mute">${esc(T('Aucun dividende enregistré pour cette année. Ajoutez-en un ou importez votre classeur Excel : les catégories « Dividente » / « Dividendes » sont reconnues.', 'No dividend recorded for this year. Add one or import your Excel workbook: “Dividente” / “Dividendes” categories are recognised.'))}</p>`}</div>`;
  }
  PAGES.div18 = divPage;

  /* ---------- vue « 5 Projets & Enveloppes » ---------- */
  const ENV = ['Achat Véhicule', 'Frais Usage Véhicule', 'Dotation & Régul. Terrain', 'Mise en Valeur Terrain', 'Réserve Imprévu'];
  function envPage(el) {
    const y = V.y, P = window.FileImportParser, cats = list('categories');
    const envOf = c => c.enveloppe || (P && P.envelopeOf ? P.envelopeOf(c.nom) : '');
    const fin = list('finances').filter(i => live(i) && String(i.date || '').startsWith(y));
    const now = new Date(), months = String(now.getFullYear()) === y ? now.getMonth() + 1 : 12;
    const row = (label, c) => {
      if (!c) return `<tr><td><b>${esc(label)}</b></td><td colspan="4" class="mute">${esc(T('Pas encore dans vos catégories : importez votre classeur ou créez-la.', 'Not in your categories yet: import your workbook or create it.'))}</td><td class="num"><button class="ghost" data-x19="mkenv" data-n="${esc(label)}" title="${esc(T('Créer cette enveloppe (budget moyen mensuel à renseigner ensuite)', 'Create this envelope (set its average monthly budget afterwards)'))}">${ic('plus')} ${esc(T('Créer', 'Create'))}</button></td></tr>`;
      const real = fin.filter(i => i.cat === c.nom).reduce((a, i) => a + num(i.montant), 0), avg = real / months, bud = num(c.budget);
      const p = bud ? avg / bud * 100 : 0;
      return `<tr><td><b>${esc(c.nom)}</b></td><td class="num">${bud ? fmt(bud) : '—'}</td><td class="num">${fmt(real)}</td><td class="num">${fmt(avg)}</td><td class="num"><b class="${bud && p > 100 ? 'bad' : ''}">${bud ? pct(p) : '—'}</b></td><td class="num x19ra"><button class="ghost icon" data-e="${esc(c.id)}" data-k="categories" title="${esc(T('Modifier le budget moyen mensuel', 'Edit the average monthly budget'))}" aria-label="${esc(T('Modifier le budget moyen mensuel', 'Edit the average monthly budget'))}">${ic('edit')}</button><button class="ghost icon" data-new="finances" data-pre="cat=${encodeURIComponent(c.nom)}&type=${encodeURIComponent(c.type || 'Dépense Occasionnelle')}" title="${esc(T('Saisir une dépense', 'Add an expense'))}" aria-label="${esc(T('Saisir une dépense', 'Add an expense'))}">${ic('plus')}</button><button class="ghost icon" data-act="del" data-k="categories" data-id="${esc(c.id)}" title="${esc(T('Supprimer cette enveloppe', 'Delete this envelope'))}" aria-label="${esc(T('Supprimer cette enveloppe', 'Delete this envelope'))}">${ic('trash')}</button></td></tr>`;
    };
    const known = ENV.map(n => cats.find(c => envOf(c) === n) || cats.find(c => c.nom === n));
    const extra = cats.filter(c => (c.groupe === 'Projets & Enveloppes' || c.enveloppe) && !known.includes(c));
    el.innerHTML = `<div class="head"><h1>${ic('rocket')} ${esc(T('5 Projets & Enveloppes', '5 Projects & envelopes'))}</h1><div class="acts">${yearSel()}<button class="ghost" data-go="explorateur15">${ic('upload')} ${esc(T('Importer un fichier', 'Import a file'))}</button><button data-x19="mkenv">${ic('plus')} ${esc(T('Créer une enveloppe', 'Create an envelope'))}</button></div></div>
    <div class="card"><p class="mute small" style="margin:0 0 8px">${esc(T('Chaque enveloppe a un budget MOYEN par mois (jamais un plafond annuel). Le réalisé est le cumul des écritures de la catégorie sur l’année ; la moyenne est calculée sur les mois écoulés.', 'Each envelope has an AVERAGE monthly budget (never an annual cap). Actual is the year’s total for the category; the average uses the elapsed months.'))}</p>
      <div class="tw"><table><thead><tr><th>${esc(T('Enveloppe', 'Envelope'))}</th><th class="num">${esc(T('Budget moyen mensuel', 'Avg monthly budget'))}</th><th class="num">${esc(T('Réalisé', 'Actual'))} ${esc(y)}</th><th class="num">${esc(T('Moyenne / mois', 'Avg / month'))}</th><th class="num">${esc(T('Réalisé / budget', 'Actual / budget'))}</th><th></th></tr></thead><tbody>${ENV.map((n, i) => row(n, known[i])).join('')}${extra.map(c => row(c.nom, c)).join('')}</tbody></table></div></div>
    <p class="mute small">${esc(T('Projets détaillés (échéances, tâches) et bilans : onglets ci-dessus « Projets » et « Bilan des projets ».', 'Detailed projects (deadlines, tasks) and reviews: use the “Projects” and “Project review” tabs above.'))}</p>`;
  }
  PAGES.env18 = envPage;

  /* le menu du compte suit le changement de langue / de thème comme le reste de l'interface */
  document.addEventListener('DOMContentLoaded', () => { try { if (ME) build(); } catch (e) { /* avant connexion */ } });
})();
