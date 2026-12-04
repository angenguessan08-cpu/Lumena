'use strict';
/* =====================================================================
   LUMINA v16 — Sauvegarde / restauration, stockage étendu, bac à sable KYC & Mobile Money, assistant de premier lancement
   - Stockage : localStorage, avec repli automatique sur IndexedDB au-delà du quota (storage.js).
   - Sauvegarde : JSON chiffré AES-256-GCM (complète) + Excel compatible import (données financières) — backup.js.
   - Bac à sable : SIMULATION pédagogique (sandbox.js). Aucun vrai flux d'argent, aucune valeur réglementaire.
     Local uniquement : désactivé dès qu'un serveur distant est configuré (CFG.remote / server / supabase / firebase).
   Sécurité : pas de gestionnaire inline, tout texte dynamique passe par esc().
   ===================================================================== */
(function () {
  const B = window.LuminaBackup, SB = window.LuminaSandbox, ST = window.LuminaStorage;
  if (!B || !SB || !ST) { console.error('backup.js / sandbox.js / storage.js non chargés'); return; }
  const T = (fr, en) => (typeof LANG !== 'undefined' && LANG !== 'fr') ? en : fr;
  const isLocalOnly = () => !(CFG && (CFG.remote || CFG.server || CFG.supabase || CFG.firebase));
  const ROLE_LABEL = r => ({ admin: T('Administrateur', 'Administrator'), user: T('Utilisateur', 'User'), compliance: T('Relecteur Conformité', 'Compliance reviewer') }[r] || r);
  Object.assign(IC, {
    flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2.2h12.4a1.5 1.5 0 0 0 1.3-2.2L14 9V3"/><path d="M7.5 15h9"/>',
    save16: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
    book: IC.book || '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>'
  });
  /* groupe « Projets & Enveloppes » : les 5 enveloppes ne tombent pas dans « Non classé » */
  if (!GROUPES.includes('Projets & Enveloppes')) { const i = GROUPES.indexOf('Épargne'); GROUPES.splice(i < 0 ? GROUPES.length : i, 0, 'Projets & Enveloppes'); }

  const dl = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const stamp = () => new Date().toISOString().slice(0, 10);
  const fmtBytes = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' Mo' : Math.round(n / 1024) + ' Ko';

  /* =================================================================
     1. STOCKAGE ÉTENDU : IndexedDB au-delà de ~5 Mo
     ================================================================= */
  const store = ST.createStore({ ls: localStorage, idb: ST.idbAdapter('lumina') });
  window.Store = store;
  load = function () { try { return JSON.parse(store.load(KEY)) || {}; } catch (e) { return {}; } };
  STORE_PUT = function (key, str) {
    const r = store.save(key, str);
    if (r.where === 'idb' && !store.state.notified) { store.state.notified = true; toast(T('ℹ Données volumineuses : stockées dans IndexedDB (au-delà de 5 Mo). Faites une sauvegarde régulière.', 'ℹ Large data: stored in IndexedDB (beyond 5 MB). Back up regularly.')); }
    if (store.state.errors.some(e => /^(idb-put|stub)/.test(e)) && !store.state.warned) { store.state.warned = true; toast(T('⚠ Stockage de secours indisponible : exportez vos données maintenant.', '⚠ Fallback storage unavailable: export your data now.')); }
  };
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* facultatif */ }

  /* un compte « compliance » ne devient jamais admin par la bascule d'administration */
  document.addEventListener('DOMContentLoaded', () => { const t0 = adminToggleRole; adminToggleRole = function (id) { const u = users().find(x => x.id === id); if (u && u.role === 'compliance') { toast(T('⛔ Le rôle Relecteur Conformité ne se change pas ici.', '⛔ The Compliance role cannot be changed here.')); return; } return t0.apply(this, arguments); }; });

  /* =================================================================
     2. PAGE « SAUVEGARDE & RESTAURATION »
     ================================================================= */
  const BK = { msg: '', busy: false };
  async function usageText() {
    const raw = localStorage.getItem(KEY) || '', spilled = store.isStub(raw);
    let est = '';
    try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); est = ' · ' + T('quota navigateur', 'browser quota') + ' ' + fmtBytes(e.quota || 0) + ' (' + T('utilisé', 'used') + ' ' + fmtBytes(e.usage || 0) + ')'; } } catch (e) { /* facultatif */ }
    return (spilled ? T('IndexedDB (données volumineuses)', 'IndexedDB (large data)') : T('localStorage', 'localStorage')) + ' · ' + fmtBytes(JSON.stringify(DB).length) + est;
  }
  function backupPage(el) {
    const c = B.countOf(DB);
    el.innerHTML = `<div class="head"><h1>${ic('save16')} ${T('Sauvegarde & restauration', 'Backup & restore')} ${typeof helpTip === 'function' ? helpTip('backup') : ''}</h1></div>
    ${BK.msg ? `<div class="al ok"><span class="ai">${ic('check')}</span><div>${esc(BK.msg)}</div></div>` : ''}
    <div class="card"><h2>${ic('shield')} ${T('Sauvegarde complète chiffrée (JSON)', 'Full encrypted backup (JSON)')}</h2>
      <p class="mute small">${T('Tous vos modules (' + Object.entries(c).map(([k, n]) => k + ' ' + n).join(', ') + '). Chiffrement AES-256-GCM, clé dérivée de votre mot de passe (PBKDF2, 250 000 itérations). Votre clé API n’est jamais incluse. <b>Si vous perdez ce mot de passe, la sauvegarde est irrécupérable.</b>', 'All your modules. AES-256-GCM encryption, key derived from your password (PBKDF2, 250,000 iterations). Your API key is never included. <b>If you lose this password the backup is unrecoverable.</b>')}</p>
      <div class="acts"><input type="password" id="bkp1" placeholder="${T('Mot de passe (8 caractères min.)', 'Password (min. 8 chars)')}" autocomplete="new-password"><input type="password" id="bkp2" placeholder="${T('Confirmer', 'Confirm')}" autocomplete="new-password"><button data-x16="export">${ic('download')} ${T('Exporter', 'Export')}</button></div></div>
    <div class="card"><h2>${ic('upload')} ${T('Restaurer une sauvegarde', 'Restore a backup')}</h2>
      <p class="mute small">${T('Remplace les données de CE profil par celles de la sauvegarde. Un bouton ↩ permet d’annuler juste après.', 'Replaces this profile’s data with the backup’s. A ↩ button lets you undo right after.')}</p>
      <div class="acts"><input type="file" id="bkf" accept=".json,.lumina,application/json"><input type="password" id="bkpr" placeholder="${T('Mot de passe de la sauvegarde', 'Backup password')}" autocomplete="off"><button data-x16="restore">${ic('refresh')} ${T('Restaurer', 'Restore')}</button></div></div>
    <div class="card"><h2>${ic('file')} ${T('Export Excel (compatible import)', 'Excel export (import-compatible)')}</h2>
      <p class="mute small">${T('Catégories (budget moyen mensuel), écritures, objectifs, investissements et plans mensuels. Relisible tel quel dans l’Explorateur de fichiers. Ce n’est PAS une sauvegarde complète (utilisez le JSON chiffré).', 'Categories (average monthly budget), entries, goals, investments and monthly plans. Re-readable as-is in the File explorer. This is NOT a full backup (use the encrypted JSON).')}</p>
      <div class="acts"><button data-x16="xlsx">${ic('download')} ${T('Exporter en Excel', 'Export to Excel')}</button></div></div>
    <div class="card"><h2>${T('Stockage', 'Storage')}</h2><p class="mute" id="x16use">…</p>
      <p class="mute small">${T('Au-delà du quota de localStorage (~5 Mo), LUMINA bascule automatiquement sur IndexedDB, sans perte. Fonctionne hors-ligne.', 'Beyond the localStorage quota (~5 MB), LUMINA automatically switches to IndexedDB, without loss. Works offline.')}</p></div>`;
    usageText().then(t => { const u = document.getElementById('x16use'); if (u) u.textContent = t; });
  }

  async function doExport() {
    const p1 = document.getElementById('bkp1').value, p2 = document.getElementById('bkp2').value;
    if (p1 !== p2) { toast(T('⚠ Les deux mots de passe sont différents.', '⚠ The two passwords differ.')); return; }
    try {
      const snap = B.buildSnapshot({ DB, user: ME, version: 'lumina-v36', sandbox: JSON.parse(localStorage.getItem('lumina.sandbox') || 'null') });
      const file = await B.encryptBackup(snap, p1);
      dl('lumina-sauvegarde-' + stamp() + '.lumina.json', new Blob([JSON.stringify(file)], { type: 'application/json' }));
      BK.msg = T('✔ Sauvegarde chiffrée exportée (', '✔ Encrypted backup exported (') + Object.values(snap.counts).reduce((a, n) => a + n, 0) + T(' éléments).', ' items).'); backupPage(document.getElementById('main'));
    } catch (e) { toast('⛔ ' + e.message); }
  }
  async function doRestore() {
    const f = document.getElementById('bkf').files[0], pw = document.getElementById('bkpr').value;
    if (!f) { toast(T('Choisissez un fichier de sauvegarde.', 'Choose a backup file.')); return; }
    try {
      const snap = await B.decryptBackup(await f.text(), pw), c = snap.counts || {};
      if (!confirm(T('Remplacer les données de ce profil par la sauvegarde du ', 'Replace this profile’s data with the backup of ') + String(snap.created).slice(0, 10) + ' ?\n' + Object.entries(c).map(([k, n]) => k + ' : ' + n).join('\n'))) return;
      const before = B.restoreInto(DB, snap);
      if (typeof DATA_REV !== 'undefined') DATA_REV++;
      save(); render();
      toast(T('✔ Sauvegarde restaurée', '✔ Backup restored'), () => { B.replaceDb(DB, before); if (typeof DATA_REV !== 'undefined') DATA_REV++; save(); render(); }, T('↩ Annuler la restauration', '↩ Undo restore'));
    } catch (e) { toast('⛔ ' + e.message); }
  }
  async function doXlsx() {
    try { const X = await loadSheetJS(); const wb = B.buildWorkbook(X, DB); dl('lumina-export-' + stamp() + '.xlsx', new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); toast(T('✔ Export Excel prêt', '✔ Excel export ready')); }
    catch (e) { toast('⛔ ' + e.message); }
  }

  /* =================================================================
     3. BAC À SABLE KYC & MOBILE MONEY (simulation)
     ================================================================= */
  const sbLoad = () => { try { return JSON.parse(localStorage.getItem('lumina.sandbox')) || SB.emptyState(); } catch (e) { return SB.emptyState(); } };
  const sbSave = S => { try { localStorage.setItem('lumina.sandbox', JSON.stringify(S)); } catch (e) { toast('⚠ ' + T('Stockage plein', 'Storage full')); } };
  const actor = () => ({ id: ME.id, nom: ME.nom, role: ME.role });
  function act(fn, okMsg) { const S = sbLoad(); try { fn(S); sbSave(S); if (okMsg) toast('✔ ' + okMsg); } catch (e) { toast('⛔ ' + e.message); } render(); }
  const chipKyc = s => ({ none: T('non déposé', 'not submitted'), pending: T('en attente de revue', 'pending review'), approved: T('niveau 1 approuvé', 'level 1 approved'), rejected: T('rejeté', 'rejected') }[s] || s);
  const fmtF = n => Number(n).toLocaleString('fr-FR') + ' FCFA';

  function sandboxPage(el) {
    if (!isLocalOnly()) { el.innerHTML = `<div class="head"><h1>${ic('flask')} ${T('Bac à sable KYC', 'KYC sandbox')}</h1></div><div class="al bad"><span class="ai">${ic('alert')}</span><div>${T('Le bac à sable est réservé au mode local : un serveur distant est configuré sur cet appareil.', 'The sandbox is local-only: a remote server is configured on this device.')}</div></div>`; return; }
    const S = sbLoad(), me = actor(), a = S.accounts[me.id] || SB.ensureAccount({ accounts: {} }, me), isRev = me.role === 'compliance', profiles = users();
    const aud = SB.verifyAudit(S);
    const profRows = profiles.map(u => `<tr><td>${esc(u.nom)}${u.id === ME.id ? ' <span class="mute">(' + T('vous', 'you') + ')</span>' : ''}</td><td>${esc(ROLE_LABEL(u.role))}</td><td class="num">${u.id === ME.id ? '' : `<button class="ghost" data-x16="switch" data-id="${esc(u.id)}">${T('Basculer vers ce profil', 'Switch to this profile')}</button>`}</td></tr>`).join('');
    const hasRev = profiles.some(u => u.role === 'compliance');
    let body = '';
    if (isRev) {
      const q = SB.pendingQueue(S);
      body = `<div class="card"><h2>${ic('check')} ${T('Dossiers KYC niveau 1 à valider', 'Level 1 KYC files to review')} (${q.length}) ${typeof helpTip === 'function' ? helpTip('kyc') : ''}</h2>
      ${q.length ? q.map(d => `<div class="card" style="margin:8px 0"><b>${esc(d.dossier.fullName)}</b> <span class="mute">· ${esc(d.nom)} · ${esc(String(d.submittedAt).slice(0, 16).replace('T', ' '))}</span>
        <div class="mute small">${T('Naissance', 'Birth')} ${esc(d.dossier.birthDate)} · ${esc(d.dossier.idType)} ${esc(d.dossier.idNumber)} · ${esc(d.dossier.phone)}</div>
        <div class="acts" style="margin-top:8px"><input type="text" data-x16="motif" data-id="${esc(d.id)}" placeholder="${T('Motif (obligatoire en cas de rejet)', 'Reason (required to reject)')}" style="min-width:240px"><button data-x16="approve" data-id="${esc(d.id)}">${ic('check')} ${T('Approuver', 'Approve')}</button><button class="ghost danger" data-x16="reject" data-id="${esc(d.id)}">${T('Rejeter', 'Reject')}</button></div></div>`).join('') : `<p class="mute">${T('Aucun dossier en attente. Basculez vers le profil Utilisateur / Admin pour en déposer un.', 'No pending file. Switch to the User / Admin profile to submit one.')}</p>`}</div>`;
    } else {
      const k = a.kyc;
      const form = (k.status === 'none') ? `<form data-x16="kycform" class="x16form"><div class="grid2"><div><label>${T('Nom complet', 'Full name')}</label><input name="fullName" required></div><div><label>${T('Date de naissance', 'Date of birth')}</label><input type="date" name="birthDate" required></div>
        <div><label>${T('Type de pièce (fictive)', 'ID type (fictitious)')}</label><select name="idType">${SB.ID_TYPES.map(t => `<option>${esc(t)}</option>`).join('')}</select></div><div><label>${T('N° de pièce (fictif)', 'ID number (fictitious)')}</label><input name="idNumber" required></div>
        <div><label>${T('Téléphone', 'Phone')}</label><input name="phone" placeholder="+2250700000001" required></div></div><p class="mute small">${T('⚠ Simulation : n’utilisez jamais une vraie pièce d’identité.', '⚠ Simulation: never use a real ID document.')}</p><button>${ic('upload')} ${T('Soumettre le dossier niveau 1', 'Submit level 1 file')}</button></form>`
        : k.status === 'rejected' ? `<p>${T('Motif du rejet', 'Rejection reason')} : <b>${esc(k.review && k.review.motif)}</b></p><button data-x16="reopen">${T('Corriger et resoumettre', 'Fix and resubmit')}</button>`
        : k.status === 'pending' ? `<p class="mute">${T('Votre dossier est en attente. Basculez vers le profil « Relecteur Conformité » pour le valider.', 'Your file is pending. Switch to the “Compliance reviewer” profile to review it.')}</p>`
        : `<p>✔ ${T('Validé par', 'Approved by')} <b>${esc(k.review && k.review.byNom)}</b> ${esc(String(k.review && k.review.at).slice(0, 10))}.</p>`;
      const wallet = k.status === 'approved' ? `<div class="card"><h2>${ic('wallet')} ${T('Portefeuille simulé', 'Simulated wallet')} : <b>${fmtF(a.wallet.balance)}</b></h2>
        <form data-x16="moveform" class="acts"><select name="kind"><option value="deposit">${T('Dépôt (Mobile Money ➜ LUMINA)', 'Deposit (Mobile Money ➜ LUMINA)')}</option><option value="withdraw">${T('Retrait (LUMINA ➜ Mobile Money)', 'Withdrawal (LUMINA ➜ Mobile Money)')}</option></select>
        <select name="operator">${SB.OPERATORS.map(o => `<option>${esc(o)}</option>`).join('')}</select><input name="phone" placeholder="+2250700000001" required><input name="amount" type="number" min="${SB.LIMITS.min}" step="1" placeholder="FCFA" required><button>${T('Simuler', 'Simulate')}</button></form>
        <p class="mute small">${T('Plafonds fictifs niveau 1', 'Fictitious level 1 limits')} : ${fmtF(SB.LIMITS.perTx)} / ${T('opération', 'transaction')}, ${fmtF(SB.LIMITS.perDay)} / ${T('jour', 'day')} · ${T('retrait : 1 % de frais (min. 50)', 'withdrawal: 1% fee (min. 50)')} · ${T('un numéro finissant par 0000 simule un refus opérateur', 'a number ending in 0000 simulates an operator refusal')}.</p>
        ${a.wallet.tx.length ? `<div class="tw"><table><thead><tr><th>${T('Date', 'Date')}</th><th>${T('Opération', 'Operation')}</th><th>${T('Opérateur', 'Operator')}</th><th class="num">${T('Montant', 'Amount')}</th><th class="num">${T('Frais', 'Fee')}</th><th>${T('Statut', 'Status')}</th></tr></thead><tbody>${a.wallet.tx.slice(-10).reverse().map(t => `<tr><td>${esc(t.at.slice(0, 16).replace('T', ' '))}</td><td>${t.kind === 'deposit' ? T('Dépôt', 'Deposit') : T('Retrait', 'Withdrawal')}</td><td>${esc(t.operator)} ${esc(t.phone)}</td><td class="num">${fmtF(t.amount)}</td><td class="num">${t.fee}</td><td>${t.status === 'success' ? '✔' : '✖ ' + T('refusé', 'declined')} <span class="mute small">${esc(t.id)}</span></td></tr>`).join('')}</tbody></table></div>` : ''}</div>` : '';
      body = `<div class="card"><h2>${ic('shield')} ${T('KYC niveau 1', 'KYC level 1')} — <span class="x15st ${k.status === 'approved' ? 'ok' : k.status === 'rejected' ? 'todo' : 'review'}">${esc(chipKyc(k.status))}</span> ${typeof helpTip === 'function' ? helpTip('kyc') : ''}</h2>${form}</div>${wallet}`;
    }
    const mgmt = (me.role === 'admin') ? `<div class="card"><h2>${T('Gestion du bac à sable (administrateur)', 'Sandbox management (administrator)')}</h2>
      ${hasRev ? '' : `<form data-x16="mkrev" class="acts"><input name="nom" placeholder="${T('Nom du relecteur', 'Reviewer name')}" required minlength="2"><input name="pw" type="password" placeholder="${T('Mot de passe (6 car. min.)', 'Password (min. 6)')}" required minlength="6" autocomplete="new-password"><button>${ic('users')} ${T('Créer le profil Relecteur Conformité', 'Create Compliance reviewer profile')}</button></form>`}
      <div class="acts" style="margin-top:8px"><button class="ghost danger" data-x16="reset">${ic('trash')} ${T('Réinitialiser le bac à sable', 'Reset the sandbox')}</button></div></div>` : '';
    el.innerHTML = `<div class="head"><h1>${ic('flask')} ${T('Bac à sable KYC & Mobile Money', 'KYC & Mobile Money sandbox')}</h1></div>
    <div class="al warn"><span class="ai">${ic('alert')}</span><div><b>${T('SIMULATION', 'SIMULATION')}</b> — ${T('aucun vrai flux d’argent, aucune vérification d’identité réelle, aucune valeur réglementaire (ni BCEAO, ni MiCA). Les données restent sur cet appareil : ce n’est pas une barrière de sécurité.', 'no real money flow, no real identity check, no regulatory value (neither BCEAO nor MiCA). Data stays on this device: this is not a security boundary.')}</div></div>
    <div class="card"><h2>${ic('users')} ${T('Profils locaux', 'Local profiles')} — ${T('connecté en tant que', 'signed in as')} <b>${esc(ME.nom)}</b> (${esc(ROLE_LABEL(ME.role))})</h2><div class="tw"><table><thead><tr><th>${T('Profil', 'Profile')}</th><th>${T('Rôle', 'Role')}</th><th class="num"></th></tr></thead><tbody>${profRows}</tbody></table></div>
      <p class="mute small">${T('Le basculement redemande le mot de passe du profil visé : la séparation Admin / Conformité reste réelle même en local.', 'Switching asks for the target profile’s password: Admin / Compliance separation stays real even locally.')}</p></div>
    ${body}${mgmt}
    <div class="card"><h2>${T('Journal d’audit', 'Audit log')} <span class="x15st ${aud.ok ? 'ok' : 'todo'}">${aud.ok ? T('intégrité vérifiée', 'integrity verified') : T('ALTÉRÉ à l’entrée ', 'TAMPERED at entry ') + aud.brokenAt}</span></h2>
      ${S.audit.length ? `<div class="tw"><table><thead><tr><th>#</th><th>${T('Date', 'Date')}</th><th>${T('Acteur', 'Actor')}</th><th>${T('Action', 'Action')}</th><th>${T('Détail', 'Detail')}</th></tr></thead><tbody>${S.audit.slice(-15).reverse().map(e => `<tr><td>${e.n}</td><td>${esc(e.at.slice(0, 16).replace('T', ' '))}</td><td>${esc(e.actorNom)} <span class="mute small">${esc(ROLE_LABEL(e.role))}</span></td><td>${esc(e.action)}</td><td>${esc(e.detail)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="mute">${T('Aucun événement.', 'No events.')}</p>`}</div>`;
  }

  async function switchProfile(id) {
    const u = users().find(x => x.id === id); if (!u) return;
    const r = await passModal(T('Mot de passe de « ', 'Password of “') + esc(u.nom) + T(' »', '”'), [T('Mot de passe', 'Password')]); if (!r) return;
    if (await hashPw(r[0], u.salt) !== u.hash) { toast('⛔ ' + T('Mot de passe incorrect', 'Wrong password')); return; }
    setSess(u.id, false); location.hash = 'sandbox16'; location.reload();
  }
  async function makeReviewer(nom, pw) {
    if (users().some(u => u.key === nom.toLowerCase())) throw new Error(T('Ce nom existe déjà.', 'This name already exists.'));
    const p = DB.profile || {}, u = await createUser(nom, pw, { lang: p.lang || 'fr', country: p.country || 'CI', currency: p.currency || 'XOF' });
    const us = users(); us.find(x => x.id === u.id).role = 'compliance'; putUsers(us);
    const S = sbLoad(); SB.audit(S, actor(), 'PROFIL_RELECTEUR_CREE', u.id, nom); sbSave(S);
    return u;
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-x16]'); if (!b || b.tagName === 'FORM' || b.tagName === 'INPUT') return;
    const k = b.dataset.x16, id = b.dataset.id;
    if (k === 'export') doExport(); else if (k === 'restore') doRestore(); else if (k === 'xlsx') doXlsx();
    else if (k === 'switch') switchProfile(id);
    else if (k === 'approve') act(S => SB.review(S, actor(), id, 'approve', '', {}), T('Dossier approuvé', 'File approved'));
    else if (k === 'reject') { const m = document.querySelector('[data-x16=motif][data-id="' + CSS.escape(id) + '"]'); act(S => SB.review(S, actor(), id, 'reject', m ? m.value : '', {}), T('Dossier rejeté', 'File rejected')); }
    else if (k === 'reopen') act(S => SB.resetRejected(S, actor(), {}));
    else if (k === 'reset') { if (confirm(T('Réinitialiser tout le bac à sable (dossiers, portefeuilles, journal) ?', 'Reset the whole sandbox (files, wallets, log)?'))) { sbSave(SB.emptyState()); toast('✔ ' + T('Bac à sable réinitialisé', 'Sandbox reset')); render(); } }
  });
  document.addEventListener('submit', async ev => {
    const f = ev.target, k = f.dataset && f.dataset.x16; if (!k) return;
    ev.preventDefault(); const d = Object.fromEntries(new FormData(f));
    if (k === 'kycform') act(S => SB.submitKyc(S, actor(), d, {}), T('Dossier soumis', 'File submitted'));
    else if (k === 'moveform') act(S => { const t = SB.movement(S, actor(), { kind: d.kind, amount: Number(d.amount), operator: d.operator, phone: d.phone }, {}); if (t.status === 'failed') throw new Error(T('Refus opérateur simulé (numéro finissant par 0000).', 'Simulated operator refusal (number ending in 0000).')); }, T('Opération simulée', 'Simulated operation'));
    else if (k === 'mkrev') { try { await makeReviewer(d.nom.trim(), d.pw); toast('✔ ' + T('Profil Relecteur Conformité créé', 'Compliance reviewer profile created')); } catch (e) { toast('⛔ ' + e.message); } render(); }
  });

  /* =================================================================
     4. ASSISTANT DE PREMIER LANCEMENT (mode local uniquement)
     ================================================================= */
  const WZ_FLAG = 'lumina.wizard16';
  const needsWizard = () => ME && ME.role === 'admin' && users().length === 1 && isLocalOnly() && !localStorage.getItem(WZ_FLAG);
  function openWizard() {
    if (document.getElementById('x16wz')) return;
    const ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'x16wz';
    let step = 1, reviewerMade = false;
    const done = (tour) => { try { localStorage.setItem(WZ_FLAG, '1'); } catch (e) { /* facultatif */ } ov.remove(); render(); if (tour && typeof startTour === 'function') setTimeout(() => startTour(true), 200); };
    const draw = () => {
      const dots = [1, 2, 3].map(i => `<span class="${i === step ? 'x15st ok' : 'x15st skip'}">${i}</span>`).join(' ');
      const s1 = `<h2>${ic('home')} ${T('Bienvenue dans LUMINA', 'Welcome to LUMINA')}</h2><p>${T('Votre compte <b>Administrateur</b> est créé.', 'Your <b>Administrator</b> account is created.')} <b>${esc(ME.nom)}</b></p>
        <ul class="mute"><li>${T('Mode <b>100 % local</b> : vos données restent sur cet appareil, aucun serveur distant n’est configuré.', '<b>100% local</b> mode: your data stays on this device; no remote server is configured.')}</li><li>${T('Fonctionne <b>hors-ligne</b> une fois chargée.', 'Works <b>offline</b> once loaded.')}</li><li>${T('Pensez à faire une <b>sauvegarde chiffrée</b> régulière (menu Sauvegarde).', 'Remember to make regular <b>encrypted backups</b> (Backup menu).')}</li></ul>`;
      const s2 = `<h2>${ic('flask')} ${T('Bac à sable KYC (facultatif)', 'KYC sandbox (optional)')}</h2><p class="mute">${T('Créez un second profil local <b>Relecteur Conformité</b> pour tester la validation d’un dossier KYC niveau 1 et des dépôts / retraits Mobile Money <b>simulés</b>. Simulation pédagogique : aucune valeur réglementaire.', 'Create a second local <b>Compliance reviewer</b> profile to test level 1 KYC review and <b>simulated</b> Mobile Money deposits / withdrawals. Educational simulation: no regulatory value.')}</p>
        ${reviewerMade ? `<p>✔ ${T('Profil Relecteur créé.', 'Reviewer profile created.')}</p>` : `<form id="x16wzf" class="acts"><input name="nom" placeholder="${T('Nom du relecteur', 'Reviewer name')}" required minlength="2"><input name="pw" type="password" placeholder="${T('Mot de passe (6 car. min.)', 'Password (min. 6)')}" required minlength="6" autocomplete="new-password"><button>${T('Créer', 'Create')}</button></form>`}`;
      const s3 = `<h2>${ic('check')} ${T('Tout est prêt', 'All set')}</h2><p>${T('Voulez-vous une <b>visite guidée</b> de 1 minute ? Vous pourrez la relancer à tout moment avec le bouton « ? » en haut à droite.', 'Want a 1-minute <b>guided tour</b>? You can replay it anytime with the “?” button at the top right.')}</p>`;
      ov.innerHTML = `<div class="card modal" style="max-width:520px"><div style="text-align:right">${dots}</div>${step === 1 ? s1 : step === 2 ? s2 : s3}
        <div class="mact">${step < 3 ? `<button class="ghost" data-w="skip">${T('Passer', 'Skip')}</button>` : `<button class="ghost" data-w="later">${T('Plus tard', 'Later')}</button>`}${step < 3 ? `<button data-w="next">${T('Suivant', 'Next')}</button>` : `<button data-w="tour">${T('Lancer la visite', 'Start the tour')}</button>`}</div></div>`;
      const f = ov.querySelector('#x16wzf');
      if (f) f.onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); try { await makeReviewer(d.nom.trim(), d.pw); reviewerMade = true; draw(); } catch (er) { toast('⛔ ' + er.message); } };
    };
    ov.addEventListener('click', e => { const w = e.target.closest && e.target.closest('[data-w]'); if (!w) return; const a = w.dataset.w; if (a === 'next') { step++; draw(); } else if (a === 'skip') { step = 3; draw(); } else if (a === 'later') done(false); else if (a === 'tour') done(true); });
    document.body.appendChild(ov); draw();
  }
  /* attend que l'assistant historique « Bienvenue — configurons votre espace » (#onb), la visite et cet assistant soient fermés */
  function whenIdle(fn) {
    let n = 0; const who = ME && ME.id;
    const t = setInterval(() => {
      if (!ME || ME.id !== who || ++n > 1200) { clearInterval(t); return; }
      if (document.getElementById('onb') || document.getElementById('x16wz') || document.getElementById('x17tour')) return;
      clearInterval(t); fn();
    }, 400);
  }
  window.whenIdle15 = whenIdle;
  { const b0 = boot; boot = function () { b0.apply(this, arguments); if (needsWizard()) whenIdle(() => { if (needsWizard()) openWizard(); }); }; }
  window.openFirstRunWizard = openWizard;
  window.firstRunPending = needsWizard;

  PAGES.sauvegarde16 = backupPage; PAGES.sandbox16 = sandboxPage;
  { const i = NAV.findIndex(n => n[0] === 'explorateur15'); NAV.splice(i < 0 ? NAV.length : i + 1, 0, ['sandbox16', 'flask', '🧪 Bac à sable KYC']); }
  { const i = NAV.findIndex(n => n[0] === 'reglages'); NAV.splice(i < 0 ? NAV.length : i, 0, ['sauvegarde16', 'save16', 'Sauvegarde & restauration']); }
})();
