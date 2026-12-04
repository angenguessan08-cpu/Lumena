/* =====================================================================
   LUMINA — BAC À SABLE KYC & Mobile Money  (module PUR : navigateur + Node)
   ⚠ SIMULATION PÉDAGOGIQUE UNIQUEMENT : aucun vrai flux d'argent, aucune vérification d'identité réelle, aucune valeur
   réglementaire (ni BCEAO, ni MiCA). N'y saisissez jamais de vraies pièces d'identité.
   Principes démontrés :
   - séparation des rôles : seul un « compliance » peut valider un dossier KYC ; jamais le sien ; un admin ne valide pas ;
   - un titulaire ne peut déposer / retirer qu'après KYC niveau 1 approuvé, dans des plafonds ;
   - journal d'audit chaîné par empreinte SHA-256 (toute altération est détectée).
   ⚠ Tout reste dans le navigateur : ce n'est PAS une barrière de sécurité (quiconque contrôle l'appareil lit les données).
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LuminaSandbox = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LIMITS = { perTx: 200000, perDay: 500000, min: 100, withdrawFeePct: 1, withdrawFeeMin: 50 };   /* valeurs FICTIVES */
  const OPERATORS = ['Orange Money', 'MTN MoMo', 'Moov Money', 'Wave'];
  const ID_TYPES = ['CNI', 'Passeport', 'Permis de conduire', 'Attestation d’identité'];
  const ROLES = { admin: 'Administrateur', user: 'Utilisateur', compliance: 'Relecteur Conformité' };

  /* SHA-256 synchrone (journal d'audit) */
  function sha256(str) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const m = new TextEncoder().encode(str), l = m.length, n = ((l + 9 + 63) >> 6) << 6, b = new Uint8Array(n);
    b.set(m); b[l] = 0x80; const dv = new DataView(b.buffer); dv.setUint32(n - 4, (l * 8) >>> 0); dv.setUint32(n - 8, Math.floor(l * 8 / 4294967296));
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Uint32Array(64);
    const rr = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0; }
      let [a, bb, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (hh + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + bb) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0; h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    return h.map(x => x.toString(16).padStart(8, '0')).join('');
  }

  const emptyState = () => ({ v: 1, accounts: {}, audit: [] });
  const nowIso = ctx => (ctx && ctx.now) || new Date().toISOString();
  const rid = (ctx, p) => (ctx && ctx.uid ? ctx.uid() : Math.random().toString(36).slice(2, 10)).toString().toUpperCase().replace(/^/, p);
  const err = m => { throw new Error(m); };

  function audit(S, actor, action, subject, detail, ctx) {
    const prev = S.audit.length ? S.audit[S.audit.length - 1].hash : '0'.repeat(64);
    const e = { n: S.audit.length + 1, at: nowIso(ctx), actor: actor.id, actorNom: actor.nom, role: actor.role, action, subject: subject || '', detail: detail || '', prev };
    e.hash = sha256(prev + '|' + [e.n, e.at, e.actor, e.role, e.action, e.subject, e.detail].join('|'));
    S.audit.push(e); return e;
  }
  function verifyAudit(S) {
    let prev = '0'.repeat(64);
    for (const e of S.audit) {
      const h = sha256(prev + '|' + [e.n, e.at, e.actor, e.role, e.action, e.subject, e.detail].join('|'));
      if (e.prev !== prev || e.hash !== h) return { ok: false, brokenAt: e.n };
      prev = e.hash;
    }
    return { ok: true, brokenAt: 0 };
  }

  function ensureAccount(S, user) {
    if (!S.accounts[user.id]) S.accounts[user.id] = { nom: user.nom, role: user.role, kyc: { level: 0, status: 'none' }, wallet: { balance: 0, tx: [] } };
    S.accounts[user.id].nom = user.nom; S.accounts[user.id].role = user.role;
    return S.accounts[user.id];
  }

  function submitKyc(S, actor, d, ctx) {
    if (actor.role === 'compliance') err('Le relecteur conformité ne peut pas déposer de dossier KYC.');
    const a = ensureAccount(S, actor);
    if (a.kyc.status === 'pending') err('Un dossier est déjà en cours de revue.');
    if (a.kyc.status === 'approved') err('Votre KYC niveau 1 est déjà approuvé.');
    d = d || {};
    const fullName = String(d.fullName || '').trim(), idNumber = String(d.idNumber || '').trim(), phone = String(d.phone || '').replace(/[\s.-]/g, '');
    if (fullName.length < 3) err('Nom complet requis (3 caractères minimum).');
    if (!ID_TYPES.includes(d.idType)) err('Type de pièce invalide.');
    if (idNumber.length < 4) err('Numéro de pièce requis (fictif en bac à sable).');
    if (!/^\+?\d{8,15}$/.test(phone)) err('Numéro de téléphone invalide (8 à 15 chiffres).');
    const b = new Date(d.birthDate); if (isNaN(b)) err('Date de naissance invalide.');
    const ref = new Date(nowIso(ctx)), age = ref.getFullYear() - b.getFullYear() - ((ref.getMonth() < b.getMonth() || (ref.getMonth() === b.getMonth() && ref.getDate() < b.getDate())) ? 1 : 0);
    if (age < 18) err('Le titulaire doit être majeur (18 ans révolus).');
    a.kyc = { level: 0, status: 'pending', dossier: { fullName, birthDate: String(d.birthDate).slice(0, 10), idType: d.idType, idNumber, phone }, submittedAt: nowIso(ctx), review: null };
    audit(S, actor, 'KYC_SOUMIS', actor.id, 'niveau 1', ctx);
    return a.kyc;
  }

  const pendingQueue = S => Object.entries(S.accounts).filter(([, a]) => a.kyc.status === 'pending').map(([id, a]) => ({ id, nom: a.nom, dossier: a.kyc.dossier, submittedAt: a.kyc.submittedAt }));

  function review(S, actor, subjectId, decision, motif, ctx) {
    if (actor.role !== 'compliance') err('Seul le relecteur conformité peut valider un dossier KYC.');
    if (actor.id === subjectId) err('Séparation des tâches : vous ne pouvez pas valider votre propre dossier.');
    const a = S.accounts[subjectId];
    if (!a || a.kyc.status !== 'pending') err('Aucun dossier en attente pour ce titulaire.');
    if (decision !== 'approve' && decision !== 'reject') err('Décision invalide.');
    motif = String(motif || '').trim();
    if (decision === 'reject' && motif.length < 5) err('Un motif de rejet (5 caractères minimum) est obligatoire.');
    a.kyc.status = decision === 'approve' ? 'approved' : 'rejected';
    a.kyc.level = decision === 'approve' ? 1 : 0;
    a.kyc.review = { by: actor.id, byNom: actor.nom, at: nowIso(ctx), decision, motif };
    audit(S, actor, decision === 'approve' ? 'KYC_APPROUVE' : 'KYC_REJETE', subjectId, motif || 'niveau 1', ctx);
    return a.kyc;
  }
  /* un dossier rejeté peut être corrigé et resoumis */
  function resetRejected(S, actor, ctx) { const a = S.accounts[actor.id]; if (a && a.kyc.status === 'rejected') { a.kyc = { level: 0, status: 'none' }; audit(S, actor, 'KYC_REOUVERT', actor.id, '', ctx); } }

  function feeOf(kind, amount) { return kind === 'withdraw' ? Math.max(LIMITS.withdrawFeeMin, Math.ceil(amount * LIMITS.withdrawFeePct / 100)) : 0; }

  function movement(S, actor, m, ctx) {
    if (actor.role === 'compliance') err('Le relecteur conformité n’a pas de portefeuille de test.');
    const a = ensureAccount(S, actor);
    if (a.kyc.status !== 'approved' || a.kyc.level < 1) err('KYC niveau 1 non approuvé : opération refusée.');
    const kind = m.kind, amount = Number(m.amount);
    if (kind !== 'deposit' && kind !== 'withdraw') err('Opération inconnue.');
    if (!OPERATORS.includes(m.operator)) err('Opérateur Mobile Money inconnu.');
    if (!Number.isInteger(amount) || amount < LIMITS.min) err('Montant invalide (entier, minimum ' + LIMITS.min + ' FCFA).');
    if (amount > LIMITS.perTx) err('Plafond par opération dépassé (' + LIMITS.perTx.toLocaleString('fr-FR') + ' FCFA, niveau 1).');
    const day = nowIso(ctx).slice(0, 10), used = a.wallet.tx.filter(t => t.status === 'success' && t.at.slice(0, 10) === day).reduce((s, t) => s + t.amount, 0);
    if (used + amount > LIMITS.perDay) err('Plafond journalier dépassé (' + LIMITS.perDay.toLocaleString('fr-FR') + ' FCFA, niveau 1).');
    const phone = String(m.phone || '').replace(/[\s.-]/g, ''); if (!/^\+?\d{8,15}$/.test(phone)) err('Numéro Mobile Money invalide.');
    const fee = feeOf(kind, amount);
    if (kind === 'withdraw' && a.wallet.balance < amount + fee) err('Solde insuffisant (montant + frais ' + fee + ' FCFA).');
    const failed = /0000$/.test(phone);                    /* simulation d'un refus opérateur : numéro finissant par 0000 */
    const t = { id: rid(ctx, 'SBX-'), at: nowIso(ctx), kind, amount, fee, operator: m.operator, phone: phone.replace(/\d(?=\d{3})/g, '•'), status: failed ? 'failed' : 'success', sandbox: true };
    if (!failed) a.wallet.balance += kind === 'deposit' ? amount : -(amount + fee);
    a.wallet.tx.push(t);
    audit(S, actor, (kind === 'deposit' ? 'DEPOT_' : 'RETRAIT_') + (failed ? 'ECHEC' : 'OK'), actor.id, amount + ' FCFA via ' + m.operator + ' (' + t.id + ')', ctx);
    return t;
  }

  return { LIMITS, OPERATORS, ID_TYPES, ROLES, emptyState, ensureAccount, submitKyc, review, resetRejected, movement, pendingQueue, audit, verifyAudit, feeOf, sha256 };
});
