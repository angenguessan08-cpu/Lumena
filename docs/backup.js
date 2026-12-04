/* =====================================================================
   LUMINA — sauvegarde / restauration (module PUR : navigateur + Node)
   - JSON chiffré : AES-256-GCM, clé dérivée du mot de passe par PBKDF2-SHA256 (250 000 itérations), sel et IV aléatoires.
     Aucun secret n'est exporté : la clé API (CFG.apiKey) n'est JAMAIS incluse.
   - Excel compatible : feuilles relisibles par l'Explorateur de fichiers (aller-retour sans perte des données financières).
   - La sauvegarde JSON est la sauvegarde COMPLÈTE (tous les modules) ; l'Excel ne contient que les données financières.
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LuminaBackup = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ITER = 250000, FORMAT = 'lumina-backup';
  const subtle = () => { const c = globalThis.crypto; if (!c || !c.subtle) throw new Error('Chiffrement indisponible (WebCrypto requis, connexion https ou localhost)'); return c.subtle; };
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  async function deriveKey(password, salt, iter) {
    const base = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  /* contenu de la sauvegarde : jamais de secret, version du format, date */
  function buildSnapshot({ DB, user, sandbox, version }) {
    const db = JSON.parse(JSON.stringify(DB || {}));
    delete db.imp15;                                   /* l'historique d'annulation n'a pas de sens après restauration */
    return { app: 'LUMINA', format: 1, version: version || '', created: new Date().toISOString(), user: user ? { nom: user.nom, role: user.role } : null, counts: countOf(db), db, sandbox: sandbox || null };
  }
  const COLL = ['finances', 'categories', 'objectifs', 'investissements', 'projets', 'contacts', 'notes', 'taches', 'journal', 'sante'];
  function countOf(db) { const o = {}; COLL.forEach(k => { if (Array.isArray(db[k])) o[k] = db[k].length; }); return o; }

  async function encryptBackup(snapshot, password) {
    if (!password || password.length < 8) throw new Error('Mot de passe de sauvegarde : 8 caractères minimum');
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, ITER);
    const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(snapshot))));
    return { format: FORMAT, v: 1, alg: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), created: snapshot.created, ct: b64(ct) };
  }
  async function decryptBackup(file, password) {
    if (typeof file === 'string') { try { file = JSON.parse(file); } catch (e) { throw new Error('Fichier de sauvegarde illisible'); } }
    if (!file || file.format !== FORMAT || !file.ct) throw new Error('Ce fichier n’est pas une sauvegarde LUMINA');
    if (!(file.iter >= 100000 && file.iter <= 5e6)) throw new Error('Paramètres de chiffrement invalides');
    let plain;
    try { plain = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, await deriveKey(password || '', unb64(file.salt), file.iter), unb64(file.ct)); }
    catch (e) { throw new Error('Mot de passe incorrect ou fichier altéré'); }
    const snap = JSON.parse(new TextDecoder().decode(plain));
    validateSnapshot(snap);
    return snap;
  }
  function validateSnapshot(snap) {
    if (!snap || snap.app !== 'LUMINA' || typeof snap.db !== 'object' || snap.db === null || Array.isArray(snap.db)) throw new Error('Sauvegarde invalide');
    COLL.forEach(k => { if (snap.db[k] !== undefined && !Array.isArray(snap.db[k])) throw new Error('Sauvegarde invalide : « ' + k + ' » doit être une liste'); });
    return true;
  }
  /* remplace le contenu de DB (même objet) par celui de la sauvegarde ; renvoie une copie de l'état précédent (pour annuler) */
  function restoreInto(DB, snap) {
    validateSnapshot(snap);
    const before = JSON.parse(JSON.stringify(DB));
    Object.keys(DB).forEach(k => delete DB[k]);
    Object.assign(DB, JSON.parse(JSON.stringify(snap.db)));
    return before;
  }
  /* Base « vide » après une purge : on garde le profil (réglages) et les MARQUEURS de migration, jamais les données.
     Sans ces marqueurs, les migrations de démarrage (seed2/3/4, mig7…) se rejouent et réinjectent / corrigent des données
     personnelles par-dessus le fichier réimporté. Historique d'import, index de doublons, annulations : tout disparaît. */
  const MARKERS = ['seeded', 'seed2', 'seed3', 'seed4', 'mig7', 'mig8', 'mig9', 'mig9Off', 'mig11', 'mig12rel', 'mig13'];
  function purgeDb(db) {
    const out = { seeded: 1, seed2: 1, seed3: 1, seed4: 1, mig7: 7, mig8: 1, mig9: 1, mig11: 1 };
    MARKERS.forEach(k => { if (db && db[k] !== undefined) out[k] = db[k]; });
    const p = Object.assign({}, db && db.profile); delete p.budget; if ('epargneSolde' in p) p.epargneSolde = 0;
    out.profile = p; return out;
  }
  function replaceDb(DB, state) { Object.keys(DB).forEach(k => delete DB[k]); Object.assign(DB, state); }

  /* ---------- export Excel (relisible par l'Explorateur) ---------- */
  const MOIS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
  function exportSheets(DB) {
    const L = k => Array.isArray(DB[k]) ? DB[k] : [];
    const sheets = [];
    sheets.push({ name: 'Catégories', rows: [['Catégorie', 'Type', 'Groupe', 'Budget moyen mensuel'], ...L('categories').map(c => [c.nom, c.type || '', c.groupe || '', Number(c.budget) || 0])] });
    sheets.push({ name: 'Saisie', rows: [['Date', 'Type', 'Catégorie', 'Libellé', 'Montant', 'Statut', 'Note'], ...L('finances').map(f => [f.date || '', f.type || '', f.cat || '', f.libelle || '', Number(f.montant) || 0, f.statut || '', f.note || ''])] });
    sheets.push({ name: 'Objectifs', rows: [['Objectif', 'Cible', 'Compter depuis', 'Catégorie liée'], ...L('objectifs').map(o => [o.nom, Number(o.cible) || 0, o.depuis || '', o.cat || ''])] });
    sheets.push({ name: 'Investissements', rows: [['Actif', 'Classe', 'Montant investi', 'Valeur actuelle', 'Dividendes', 'Date d’achat'], ...L('investissements').map(i => [i.actif, i.type || '', Number(i.investi) || 0, Number(i.valeur) || 0, Number(i.dividendes) || 0, i.date || ''])] });
    Object.keys(DB.budgets || {}).sort().forEach(y => {
      const cats = DB.budgets[y] || {}, names = Object.keys(cats);
      if (names.length) sheets.push({ name: 'Plan mensuel ' + y, rows: [['Catégorie', ...MOIS], ...names.map(n => [n, ...Array.from({ length: 12 }, (_, m) => Number((cats[n] || [])[m]) || 0)])] });
    });
    return sheets;
  }
  function buildWorkbook(XLSX, DB) {
    const wb = XLSX.utils.book_new();
    exportSheets(DB).forEach(s => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s.rows), s.name.slice(0, 31)));
    return wb;
  }

  return { buildSnapshot, encryptBackup, decryptBackup, validateSnapshot, restoreInto, replaceDb, purgeDb, exportSheets, buildWorkbook, countOf, ITER };
});
