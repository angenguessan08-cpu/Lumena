'use strict';
/* =====================================================================
   LUMINA v17 — Mode d'emploi, visite guidée, infobulles « ? », bouton d'aide, notification de mise à jour
   Contenu : help-content.js (FR / EN ; es et pt affichent l'anglais). Hors-ligne (mis en cache par le service worker).
   Sécurité : aucun gestionnaire inline, aucun style inline en HTML ; le style de la visite passe par le CSSOM.
   ===================================================================== */
(function () {
  const H = window.LuminaHelp;
  if (!H) { console.error('help-content.js non chargé'); return; }
  const T = (fr, en) => (typeof LANG !== 'undefined' && LANG !== 'fr') ? en : fr;
  const L = o => (typeof LANG !== 'undefined' && LANG !== 'fr') ? o.en : o.fr;
  Object.assign(IC, { help: IC.help || '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>', compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5z"/>' });

  /* ---------- infobulles « ? » ---------- */
  window.helpTip = key => {
    const t = H.tips[key]; if (!t) return '';
    return `<button type="button" class="x17tip" data-x17="tip" data-key="${esc(key)}" aria-label="${esc(T('Aide', 'Help'))}" title="${esc(L(t))}">?</button>`;
  };
  function closePop() { const p = document.getElementById('x17pop'); if (p) p.remove(); }
  function openPop(btn) {
    closePop(); const t = H.tips[btn.dataset.key]; if (!t) return;
    const p = document.createElement('div'); p.id = 'x17pop'; p.className = 'x17pop'; p.setAttribute('role', 'tooltip'); p.textContent = L(t);
    document.body.appendChild(p);
    const r = btn.getBoundingClientRect(), w = p.offsetWidth;
    p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    p.style.top = Math.min(innerHeight - p.offsetHeight - 8, r.bottom + 8) + 'px';
  }

  /* ---------- page « Mode d'emploi » ---------- */
  const HP = { q: '' };
  const plain = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').toLowerCase();
  function norm(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function helpPage(el) {
    const q = norm(HP.q.trim());
    const secs = H.sections.filter(s => !q || norm(plain(L(s.title)) + ' ' + plain(L(s.body))).includes(q));
    el.innerHTML = `<div class="head"><h1>${ic('book')} ${T('Mode d’emploi', 'User guide')}</h1><div class="acts"><button class="ghost" data-x17="tour">${ic('compass')} ${T('Relancer la visite guidée', 'Replay the guided tour')}</button></div></div>
    <div class="card"><input type="search" id="x17q" placeholder="${esc(T('Rechercher dans le mode d’emploi…', 'Search the user guide…'))}" value="${esc(HP.q)}" aria-label="${esc(T('Rechercher', 'Search'))}"></div>
    <div id="x17secs">${sectionsHTML(secs, !!q)}</div>
    <p class="mute small">${T('Ce guide fonctionne hors-ligne. Langues : français et anglais (les autres langues affichent l’anglais).', 'This guide works offline. Languages: French and English (other languages show English).')}</p>`;
  }
  function sectionsHTML(secs, openAll) {
    if (!secs.length) return `<div class="card"><p class="mute">${esc(T('Aucun résultat.', 'No results.'))}</p></div>`;
    return secs.map((s, i) => `<details class="card x17sec" ${openAll || i === 0 ? 'open' : ''}><summary><b>${ic(s.icon)} ${esc(L(s.title))}</b></summary><div class="x17body">${L(s.body)}</div></details>`).join('');
  }

  /* ---------- visite guidée ---------- */
  const tourKey = () => 'lumina.tour17.' + (ME ? ME.id : '');
  function startTour(manual) {
    closePop(); const old = document.getElementById('x17tour'); if (old) old.remove();
    const steps = H.tour; let i = 0;
    const ov = document.createElement('div'); ov.id = 'x17tour'; ov.className = 'x17tour'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', T('Visite guidée', 'Guided tour'));
    const hole = document.createElement('div'); hole.className = 'x17hole';
    const card = document.createElement('div'); card.className = 'x17tcard';
    const h3 = document.createElement('h3'), p = document.createElement('p'), foot = document.createElement('div'), cnt = document.createElement('span');
    foot.className = 'x17tfoot';
    const mk = (txt, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (cls) b.className = cls; b.addEventListener('click', fn); return b; };
    const bSkip = mk(T('Passer', 'Skip'), 'ghost', () => end()), bPrev = mk(T('Précédent', 'Back'), 'ghost', () => { i = Math.max(0, i - 1); place(); }), bNext = mk('', '', () => { if (i >= steps.length - 1) end(); else { i++; place(); } });
    foot.append(cnt, bSkip, bPrev, bNext); card.append(h3, p, foot); ov.append(hole, card); document.body.appendChild(ov);
    function end() { ov.remove(); document.removeEventListener('keydown', key, true); removeEventListener('resize', place); try { localStorage.setItem(tourKey(), '1'); } catch (e) { /* facultatif */ } }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); end(); } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); bNext.click(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); bPrev.click(); } }
    function place(again) {
      if (again !== true) place.again = false;
      const s = steps[i]; let t = document.querySelector(s.sel), r = t && t.getBoundingClientRect();
      if (t && r.width > 0 && r.height > 0) { try { t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); } catch (e) { try { t.scrollIntoView(); } catch (e2) { /* ancien navigateur */ } } r = t.getBoundingClientRect(); } else r = null;
      h3.textContent = L(s.title); p.textContent = L(s.text); cnt.textContent = (i + 1) + ' / ' + steps.length;
      bNext.textContent = i >= steps.length - 1 ? T('Terminer', 'Finish') : T('Suivant', 'Next'); bPrev.disabled = i === 0;
      if (r) {
        hole.style.display = 'block'; hole.style.left = (r.left - 6) + 'px'; hole.style.top = (r.top - 6) + 'px'; hole.style.width = (r.width + 12) + 'px'; hole.style.height = (r.height + 12) + 'px';
        const cw = Math.min(340, innerWidth - 16); card.style.width = cw + 'px';
        const below = r.bottom + 14 + 170 < innerHeight;
        card.style.left = Math.max(8, Math.min(innerWidth - cw - 8, r.left)) + 'px';
        const ch = card.offsetHeight || 190, want = below ? r.bottom + 14 : r.top - 14 - ch;
        card.style.top = Math.max(8, Math.min(innerHeight - ch - 8, want)) + 'px';   /* jamais hors de l'écran : les boutons restent accessibles */
        clearTimeout(place.t); if (!place.again) { place.again = true; place.t = setTimeout(() => { place.again = false; if (document.getElementById('x17tour') && steps[i].sel === s.sel) place(true); }, 350); }
      } else {
        hole.style.display = 'none'; const cw = Math.min(340, innerWidth - 16); card.style.width = cw + 'px';
        card.style.left = ((innerWidth - cw) / 2) + 'px'; card.style.top = Math.max(8, (innerHeight - card.offsetHeight) / 3) + 'px';
      }
      if (again !== true) bNext.focus();
    }
    ov.addEventListener('click', e => { if (e.target === ov) end(); });   /* clic sur le fond : ferme la visite */
    document.addEventListener('keydown', key, true); addEventListener('resize', place);
    place();
  }
  window.startTour = startTour;

  /* ---------- bouton d'aide #help ---------- */
  function helpMenu(btn) {
    closePop(); const old = document.getElementById('x17menu'); if (old) { old.remove(); return; }
    const m = document.createElement('div'); m.id = 'x17menu'; m.className = 'x17menu';
    const items = [['guide', 'book', T('📖 Mode d’emploi', '📖 User guide')], ['tour', 'compass', T('🧭 Relancer la visite guidée', '🧭 Replay the guided tour')]];
    if (typeof ME !== 'undefined' && ME && ME.role === 'admin' && typeof openFirstRunWizard === 'function') items.push(['wizard', 'users', T('🧙 Assistant de premier lancement', '🧙 First-run wizard')]);
    items.forEach(([k, , label]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost'; b.dataset.x17m = k; b.textContent = label; m.appendChild(b); });
    document.body.appendChild(m);
    const r = btn.getBoundingClientRect(); m.style.top = (r.bottom + 6) + 'px'; m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
  }

  document.addEventListener('click', ev => {
    const t = ev.target;
    const m = t.closest && t.closest('[data-x17m]');
    if (m) { const k = m.dataset.x17m; document.getElementById('x17menu')?.remove(); if (k === 'guide') go('aide17'); else if (k === 'tour') startTour(true); else if (k === 'wizard') openFirstRunWizard(); return; }
    const h = t.closest && t.closest('#help'); if (h) { helpMenu(h); return; }
    const b = t.closest && t.closest('[data-x17]');
    if (b && b.dataset.x17 === 'tip') { ev.preventDefault(); ev.stopPropagation(); const open = document.getElementById('x17pop'); if (open && open.dataset.k === b.dataset.key) closePop(); else { openPop(b); const p = document.getElementById('x17pop'); if (p) p.dataset.k = b.dataset.key; } return; }
    if (b && b.dataset.x17 === 'tour') { startTour(true); return; }
    if (!(t.closest && t.closest('#x17pop,#x17menu'))) { closePop(); document.getElementById('x17menu')?.remove(); }
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closePop(); document.getElementById('x17menu')?.remove(); } });
  document.addEventListener('input', ev => {
    if (ev.target.id !== 'x17q') return; HP.q = ev.target.value;
    const q = norm(HP.q.trim()), secs = H.sections.filter(s => !q || norm(plain(L(s.title)) + ' ' + plain(L(s.body))).includes(q));
    const host = document.getElementById('x17secs'); if (host) host.innerHTML = sectionsHTML(secs, !!q);
  });
  /* remplace les anciens onerror inline (CSP) : une image cassée marquée data-rmerr est retirée */
  document.addEventListener('error', e => { const el = e.target; if (el && el.tagName === 'IMG' && el.hasAttribute('data-rmerr')) el.remove(); }, true);

  /* ---------- titres des boutons (bilingues) + bouton d'aide ---------- */
  function setupHeader() {
    const set = (id, fr, en) => { const b = document.getElementById(id); if (b) { const v = T(fr, en); b.title = v; b.setAttribute('aria-label', v); } };
    set('topadd', 'Ajout rapide d’une écriture ou d’un élément', 'Quick add an entry or item');
    set('refresh', 'Actualiser les données', 'Refresh data');
    set('bell', 'Alertes et échéances', 'Alerts and due dates');
    set('help', 'Aide : mode d’emploi et visite guidée', 'Help: user guide and guided tour');
    set('tu', 'Mon compte et réglages', 'My account and settings');
    set('lo', 'Se déconnecter', 'Sign out');
    const h = document.getElementById('help'); if (h && !h.firstChild) h.innerHTML = ic('help');
  }
  const prevRender = render;
  render = function () { prevRender.apply(this, arguments); setupHeader(); };
  document.addEventListener('DOMContentLoaded', setupHeader);

  /* ---------- infobulle « budget moyen mensuel » sur la page Catégories ---------- */
  if (MODULES.categories) { const top0 = MODULES.categories.top; MODULES.categories.top = function () { return `<p class="mute small" style="margin:0 0 8px">${T('Le « budget cible mensuel » est un montant moyen par mois', 'The “monthly target budget” is an average amount per month')} ${helpTip('budgetmoyen')}</p>` + top0.apply(this, arguments); }; }

  /* ---------- visite au premier lancement (une fois par profil) ---------- */
  { const b0 = boot; boot = function () { b0.apply(this, arguments); if (typeof window.whenIdle15 === 'function') window.whenIdle15(() => { const pending = typeof window.firstRunPending === 'function' && window.firstRunPending(); if (ME && !pending && !localStorage.getItem(tourKey())) startTour(false); }); }; }

  /* ---------- notification de mise à jour du service worker ---------- */
  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller; let shown = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!had || shown) return; shown = true;
      toast(T('🔄 Nouvelle version de LUMINA installée.', '🔄 A new version of LUMINA is installed.'), () => location.reload(), T('Recharger', 'Reload'));
    });
  }

  PAGES.aide17 = helpPage;
  { const i = NAV.findIndex(n => n[0] === 'apropos'); NAV.splice(i < 0 ? NAV.length : i, 0, ['aide17', 'book', '📖 Mode d’emploi']); }
})();
