/* =====================================================================
   LUMINA — fileImportParser : lecture exhaustive (xlsx / xls / csv / docx / pdf) + assignation + persistance
   Module PUR (aucune dépendance au DOM ni à l'application) : fonctionne dans le navigateur (window.FileImportParser)
   et dans Node (require) pour les tests. SheetJS est injecté, jamais importé ici.

   Sortie unifiée : { file, kind, sheets: [{ name, headers, rows, metadata }], warnings }
   Règles :
   - toutes les feuilles sont lues (cachées, emojis, espaces compris), sans plafond de lignes ni de colonnes ;
   - valeurs CALCULÉES (valeur en cache des formules) ; formule sans cache = signalée « non calculée », jamais recalculée ;
   - ligne d'en-tête détectée dynamiquement (titres / filtres au-dessus conservés dans metadata.preamble).
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FileImportParser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- utilitaires ---------- */
  const normKey = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const normTxt = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const colLetter = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const isBlank = v => v === '' || v == null;

  function toNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (v == null || v instanceof Date) return null;
    let s = String(v).replace(/[    ]/g, '').trim();
    if (!s) return null;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    s = s.replace(/(fcfa|xof|xaf|cfa|eur|usd|€|\$|f)$/i, '').replace(/^(fcfa|xof|xaf|cfa|eur|usd|€|\$)/i, '');
    if (/-$/.test(s)) { neg = !neg; s = s.slice(0, -1); }
    if (s[0] === '+') s = s.slice(1);
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (lc >= 0) s = s.replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    const n = parseFloat(s);
    return neg ? -n : n;
  }

  const pad2 = n => String(n).padStart(2, '0');
  function toDate(v) {
    if (v instanceof Date) {
      if (isNaN(v)) return '';
      const d = new Date(v.getTime() + 12 * 3600e3);      /* tolère les décalages de fuseau de SheetJS */
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
    if (typeof v === 'number') {
      if (v < 20000 || v > 80000) return '';
      const d = new Date(Math.round((v - 25569) * 86400e3));
      return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
    }
    if (v == null) return '';
    const s = String(v).trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) return m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]);
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (m) {
      let d = +m[1], mo = +m[2], y = +m[3];
      if (y < 100) y += 2000;
      if (mo > 12 && d <= 12) [d, mo] = [mo, d];
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
      return y + '-' + pad2(mo) + '-' + pad2(d);
    }
    return '';
  }

  const MONTHS = [['janv', 'jan'], ['fevr', 'feb', 'fev'], ['mars', 'mar'], ['avr', 'apr'], ['mai', 'may'], ['juin', 'jun'], ['juil', 'jul'], ['aout', 'aug', 'aou'], ['sept', 'sep'], ['oct'], ['nov'], ['dec']];
  function monthIndex(h) {
    const k = normKey(h).replace(/\d+/g, '');
    if (!k || k.length > 10) return 0;
    for (let i = 0; i < 12; i++) if (MONTHS[i].some(p => k === p || (k.startsWith(p) && p.length >= 3 && /^(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|january|february|march|april|may|june|july|august|september|october|november|december)$/.test(k)))) return i + 1;
    return 0;
  }
  const MONTH_NAMES = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];

  const SAVINGS_RE = /(epargne|bourse|invest|precaution|placement|retraite|tontine|reserve)/;
  const SYNTH_RE = /(dashboard|tableau de bord|synthese|reporting|recap)/;
  const TOTAL_RE = /^(sous[- ]?)?total|^solde|^report|^cumul|^somme\b|^moyenne\b/;
  const isSavings = s => SAVINGS_RE.test(normTxt(s));
  /* Les 5 « Projets & Enveloppes » (noms canoniques) et leurs variantes d'écriture */
  const ENVELOPES = [
    ['Achat Véhicule', /achat.*(vehicule|voiture|auto)|(vehicule|voiture|auto).*achat/],
    ['Frais Usage Véhicule', /(frais|usage|entretien|carburant).*(vehicule|voiture)|usage.*(vehicule|voiture)/],
    ['Dotation & Régul. Terrain', /dotation|regul.*terrain|terrain.*regul/],
    ['Mise en Valeur Terrain', /mise en valeur|valorisation.*terrain|terrain.*valeur/],
    ['Réserve Imprévu', /reserve.*imprevu|imprevu.*reserve/]
  ];
  const envelopeOf = s => { const t = normTxt(s), e = ENVELOPES.find(x => x[1].test(t)); return e ? e[0] : ''; };
  const BOURSE_ENFANT_RE = /bourse (d.)?enfant|bourse scolaire/;
  /* règle métier : aucune ligne de dépense d'électricité / courant (hors « compte courant » et « vie courante ») */
  const ELEC_RE = /electricit|electrique|(?<!compte )(?<!pret )\bcourant\b|\bcie\b|senelec|\bedf\b|eclairage/;   /* SODECI = eau, pas électricité */
  const isElectricity = s => ELEC_RE.test(normTxt(s));
  /* Bourse & dividendes (casse, accents et fautes tolérés : « Dividente », « DIVIDENDES », « Epargne de Bourse »…) */
  const DIV_RE = /\bdivid[ae]n[dt]e?s?\b/;
  const INVBOURSE_RE = /invest\w*\s*(en\s*)?bourse|bourse\s*invest/;
  const BOURSE_RE = /\bbourse\b|\bbrvm\b|invest\w*\s*bourse/;
  const isDividend = s => DIV_RE.test(normTxt(s));
  const isBourse = s => BOURSE_RE.test(normTxt(s));
  /* noms canoniques attendus par le reste de l'application (modules 7 et 9 comparent ces chaînes exactes) */
  const CAT_DIVIDENDES = 'Dividendes', CAT_INVBOURSE = 'Investissement bourse';
  /* route une écriture : { cat, type } canoniques selon la catégorie, le libellé et le type lu */
  function routeBourse(cat, lib, type) {
    const kc = normTxt(cat), kl = normTxt(lib);
    if (DIV_RE.test(kc)) return type === 'Épargne' ? { cat: CAT_INVBOURSE, type } : { cat: CAT_DIVIDENDES, type: 'Revenu' };   /* dividende réinvesti (Épargne) → flux d'investissement */
    if (INVBOURSE_RE.test(kc)) return type === 'Revenu' && DIV_RE.test(kl) ? { cat: CAT_DIVIDENDES, type: 'Revenu' } : { cat: CAT_INVBOURSE, type };
    if (type === 'Revenu' && DIV_RE.test(kl) && (BOURSE_RE.test(kc) || !kc)) return { cat: CAT_DIVIDENDES, type };
    if (type === 'Épargne' && /^epargne\b/.test(kc) && BOURSE_RE.test(kl) && !BOURSE_ENFANT_RE.test(kl)) return { cat: CAT_INVBOURSE, type };   /* catégorie « Épargne », libellé « Epargne de Bourse » */
    return { cat, type };
  }

  /* ---------- détection de l'en-tête ---------- */
  const HDR_KW = /^(date|categor|libelle|montant|type|statut|objectif|cible|prevu|reel|budget|nature|janv|fev|mars|avr|mai|juin|juil|aout|sept|oct|nov|dec|total|actif|investi|valeur|description|rubrique|poste|moy|ecart|note|compte|solde|debit|credit|nom|designation|projet|dividende)/;
  function detectHeader(grid) {
    const lim = Math.min(grid.length, 60);
    let best = -1, bestScore = 2.99;
    for (let r = 0; r < lim; r++) {
      const row = grid[r], cells = row.filter(c => !isBlank(c));
      if (cells.length < 2) continue;
      const texts = cells.filter(c => typeof c === 'string' && toNumber(c) === null && !(c instanceof Date)).length;
      const nums = cells.length - texts;
      if (texts / cells.length < 0.6) continue;
      const kw = cells.filter(c => typeof c === 'string' && HDR_KW.test(normKey(c))).length;
      let follow = 0, cnt = 0;
      for (let k = r + 1; k <= r + 3 && k < grid.length; k++) { const n = grid[k].filter(c => !isBlank(c)).length; if (n) { follow += n; cnt++; } }
      const next = cnt ? (follow / cnt >= cells.length * 0.5 ? 2 : -2) : -3;
      const score = texts + kw * 3 - nums * 1.5 + next;
      if (score > bestScore) { bestScore = score; best = r; }
    }
    return best;
  }

  /* Plusieurs tableaux dans un même onglet (ex. « 🏦 Épargne » : objectifs, puis tableaux mensuels) : chaque en-tête franc ouvre un tableau.
     Un en-tête franc = ligne 100 % texte (aucun nombre), ≥ 3 cellules dont ≥ 2 mots-clés d'en-tête (≥ la moitié), suivie de données. Moins de 2 en-têtes : comportement historique. */
  function strictHeaders(norm) {
    const out = [], lim = Math.min(norm.length, 500);
    for (let r = 0; r < lim; r++) {
      const cells = norm[r].filter(c => !isBlank(c));
      if (cells.length < 3) continue;
      if (cells.some(c => typeof c !== 'string' || toNumber(c) !== null)) continue;   /* un en-tête ne contient aucun nombre (une ligne de données, si) */
      const kw = cells.filter(c => HDR_KW.test(normKey(c))).length;
      if (kw < 2 || kw / cells.length < 0.5) continue;
      let data = 0; for (let k = r + 1; k <= r + 3 && k < norm.length; k++) if (norm[k].filter(c => !isBlank(c)).length >= 2) data++;
      if (!data) continue;
      if (out.length && r - out[out.length - 1] < 2) continue;
      out.push(r);
    }
    return out;
  }
  function splitTables(norm) {
    const hs = strictHeaders(norm);
    if (hs.length < 2) return null;
    const cut = h => { let c = h; while (c - 1 >= 0 && norm[c - 1].filter(x => !isBlank(x)).length <= 1 && c - 1 > (hs.filter(x => x < h).pop() ?? -1)) c--; return c; };
    return hs.map((h, k) => { const from = k === 0 ? 0 : cut(h), to = k + 1 < hs.length ? cut(hs[k + 1]) : norm.length; return { from, to, hdr: h - from }; });
  }

  /* ---------- construction d'une feuille normalisée ---------- */
  function buildSheet(name, grid, meta) {
    meta = meta || {};
    const norm = grid.map(r => r.map(c => c == null ? '' : typeof c === 'string' ? c.replace(/[  ]/g, ' ').trim() : c));
    const off = meta.rowOffset || 0;
    const hdr = meta.hdrAt !== undefined ? meta.hdrAt : detectHeader(norm);
    const first = norm.findIndex(r => r.some(c => !isBlank(c)));
    const start = hdr >= 0 ? hdr + 1 : (first < 0 ? 0 : first);
    const width = Math.max(0, ...norm.map(r => r.length));
    const body = [];
    for (let r = start; r < norm.length; r++) if (norm[r].some(c => !isBlank(c))) body.push({ n: r + 1 + off, cells: norm[r] });
    const hrow = hdr >= 0 ? norm[hdr] : [];
    const keep = [];
    for (let c = 0; c < width; c++) if (!isBlank(hrow[c]) || body.some(b => !isBlank(b.cells[c]))) keep.push(c);
    const seen = new Map();
    const headers = keep.map(c => {
      let h = isBlank(hrow[c]) ? 'Col ' + colLetter(c) : String(hrow[c]);
      const k = normTxt(h); const n = (seen.get(k) || 0) + 1; seen.set(k, n);
      return n > 1 ? h + ' (' + n + ')' : h;
    });
    const rows = body.map(b => keep.map(c => (b.cells[c] === undefined ? '' : b.cells[c])));
    const preamble = [];
    if (hdr > 0) for (let r = 0; r < hdr; r++) { const cells = norm[r].filter(c => !isBlank(c)).map(String); if (cells.length) preamble.push({ row: r + 1 + off, cells }); }
    /* année / mois de référence : titres au-dessus de l'en-tête, nom de l'onglet, en-têtes */
    const yrs = new Set(), scan = t => { String(t).replace(/(?<!\d)(20\d\d)(?!\d)/g, (_, y) => { yrs.add(+y); return ''; }); };
    preamble.forEach(p => p.cells.forEach(scan)); scan(name); headers.forEach(scan);
    preamble.forEach(p => p.cells.forEach(c => { if (typeof c === 'string') (c.match(/(?<!\d)(20\d\d)(?!\d)/g) || []).forEach(y => yrs.add(+y)); }));
    norm.slice(0, Math.max(hdr, 0)).forEach(r => r.forEach(c => { if (typeof c === 'number' && c >= 2000 && c <= 2100) yrs.add(c); }));
    const years = [...yrs].sort();
    const isN1 = /n\s*\+\s*1/i.test(name);
    let year = years.length ? (isN1 ? years[years.length - 1] : years[0]) : 0;
    const yearGuessed = !year; if (!year) year = new Date().getFullYear() + (isN1 ? 1 : 0);
    let month = 0;
    preamble.forEach(p => p.cells.forEach(c => { const t = normTxt(c); MONTHS.forEach((m, i) => { if (!month && new RegExp('\\b(' + m.join('|') + ')[a-z]*\\b').test(t) && /20\d\d|mois/.test(t)) month = i + 1; }); }));
    return {
      name, headers, rows,
      metadata: Object.assign({
        headerRow: hdr >= 0 ? hdr + 1 + off : 0, noHeader: hdr < 0, rowCount: rows.length, colCount: headers.length,
        rowNumbers: body.map(b => b.n), preamble, years, year, yearGuessed, month, hidden: false,
        notComputed: { count: 0, cells: [] }, errors: { count: 0, cells: [] }
      }, meta)
    };
  }

  /* ---------- Excel ---------- */
  function parseWorkbook(XLSX, buf, fileName) {
    const wb = XLSX.read(buf, { type: 'array', cellDates: true, cellFormula: true, cellNF: false, sheetStubs: true });
    const warnings = [], sheets = [];
    const info = (wb.Workbook && wb.Workbook.Sheets) || [];
    wb.SheetNames.forEach((name, si) => {
      const ws = wb.Sheets[name];
      if (!ws) { warnings.push('Feuille « ' + name + ' » illisible'); return; }
      /* plage réelle recalculée depuis les cellules (la plage déclarée !ref est parfois fausse ou tronquée) */
      let r0 = Infinity, r1 = -1, c0 = Infinity, c1 = -1;
      for (const k in ws) { if (k[0] === '!') continue; const a = XLSX.utils.decode_cell(k); if (a.r < r0) r0 = a.r; if (a.r > r1) r1 = a.r; if (a.c < c0) c0 = a.c; if (a.c > c1) c1 = a.c; }
      const nc = { count: 0, cells: [] }, er = { count: 0, cells: [], rows: [] };
      const grid = [];
      if (r1 >= 0) {
        for (let r = 0; r <= r1; r++) {
          const row = new Array(c1 + 1).fill('');
          for (let c = 0; c <= c1; c++) {
            const cell = ws[XLSX.utils.encode_cell({ r, c })];
            if (!cell) continue;
            const addr = XLSX.utils.encode_cell({ r, c });
            if (cell.t === 'e') { er.count++; if (er.cells.length < 50) er.cells.push(addr); if (!er.rows.includes(r + 1)) er.rows.push(r + 1); row[c] = 0; continue; }   /* #VALUE!, #N/A, #REF!… → 0 */
            if (cell.t === 'z' && !cell.f) continue;   /* cellule vide (stub) */
            if (cell.f !== undefined && cell.f !== null && (cell.t === 'z' || ((cell.v === undefined || cell.v === null) && cell.t !== 's'))) { nc.count++; if (nc.cells.length < 50) nc.cells.push(addr); continue; }
            if (cell.v === undefined || cell.v === null) continue;
            row[c] = cell.t === 'd' && !(cell.v instanceof Date) ? new Date(cell.v) : cell.v;
          }
          grid.push(row);
        }
      }
      const hidden = !!(info[si] && info[si].Hidden);
      const normGrid = grid.map(r => r.map(c => c == null ? '' : typeof c === 'string' ? c.replace(/[  ]/g, ' ').trim() : c));
      const segs = splitTables(normGrid);
      const sh = segs ? null : buildSheet(name, grid, { hidden, sourceKind: 'xlsx', sheetIndex: si, notComputed: nc, errors: er });
      if (nc.count) warnings.push('« ' + name + ' » : ' + nc.count + ' formule(s) non calculée(s) (aucune valeur en cache : ouvrez et enregistrez le fichier dans Excel)');
      if (er.count) warnings.push('ℹ « ' + name + ' » : ' + er.count + ' cellule(s) en erreur Excel (#VALUE!, #N/A, #REF!…) lue(s) comme 0 — l’import n’est pas bloqué');
      if (!segs) sheets.push(sh);
      else segs.forEach((g, k) => {
        const part = buildSheet(k ? name + ' › tableau ' + (k + 1) : name, grid.slice(g.from, g.to), { hidden, sourceKind: 'xlsx', sheetIndex: si, rowOffset: g.from, hdrAt: g.hdr, notComputed: k ? { count: 0, cells: [] } : nc, errors: { count: 0, cells: [], rows: er.rows.filter(n => n > g.from && n <= g.to), all: k ? 0 : er.count }, parent: name });
        if (k) { part.metadata.errors.count = part.metadata.errors.rows.length; }
        else part.metadata.errors.count = er.count;
        sheets.push(part);
      });
    });
    return { file: fileName || '', kind: 'xlsx', sheets, warnings };
  }

  /* ---------- CSV ---------- */
  function parseCsvText(text, fileName) {
    text = String(text).replace(/^﻿/, '');
    const lines = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 15);
    let delim = ';', bs = -1;
    [';', '\t', ',', '|'].forEach(d => {
      const counts = lines.map(l => { let n = 0, q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === d && !q) n++; } return n; });
      if (!counts.length || !counts[0]) return;
      const sc = counts.filter(c => c === counts[0]).length * 10 + counts[0];
      if (sc > bs) { bs = sc; delim = d; }
    });
    const grid = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; grid.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur); if (row.some(c => c !== '')) grid.push(row);
    const base = (fileName || 'CSV').replace(/\.[^.]+$/, '');
    return { file: fileName || '', kind: 'csv', sheets: [buildSheet(base, grid, { sourceKind: 'csv', delimiter: delim })], warnings: [] };
  }

  /* ---------- DOCX (zip → word/document.xml), sans dépendance ---------- */
  async function inflateRaw(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
  }
  async function unzip(buf) {
    const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
    let e = -1;
    for (let i = u.length - 22; i >= Math.max(0, u.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('Archive ZIP invalide');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    const files = {};
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
      const lnl = dv.getUint16(off + 26, true), lxl = dv.getUint16(off + 28, true), ds = off + 30 + lnl + lxl;
      files[name] = { method, data: u.subarray(ds, ds + csize) };
      p += 46 + nl + xl + cl;
    }
    return files;
  }
  const xmlText = s => s.replace(/<w:tab\/>/g, ' ').replace(/<w:br\/>/g, ' ').replace(/<\/w:p>/g, ' ').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  async function parseDocx(buf, fileName) {
    const files = await unzip(buf), f = files['word/document.xml'];
    if (!f) throw new Error('Document Word invalide (word/document.xml introuvable)');
    const xml = new TextDecoder('utf-8').decode(f.method === 0 ? f.data : await inflateRaw(f.data));
    const sheets = [], paras = [];
    let last = 0, ti = 0;
    const body = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, m => { ti++; sheets.push({ i: ti, xml: m }); return '<w:p><w:r><w:t>[[TABLE' + ti + ']]</w:t></w:r></w:p>'; });
    (body.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).forEach(p => { const t = xmlText(p); if (t && !/^\[\[TABLE\d+\]\]$/.test(t)) paras.push(t); });
    const out = sheets.map(t => {
      const grid = (t.xml.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map(tr => (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map(tc => xmlText(tc)));
      return buildSheet('Tableau ' + t.i, grid, { sourceKind: 'docx' });
    });
    if (paras.length) out.push(buildSheet('Texte', paras.map(p => [p]), { sourceKind: 'docx', noHeader: true }));
    const warnings = out.length ? [] : ['Aucun tableau ni texte exploitable dans ce document Word'];
    return { file: fileName || '', kind: 'docx', sheets: out, warnings };
  }

  /* ---------- PDF (éléments de texte PDF.js → grille de colonnes) ---------- */
  function pdfItemsToGrid(items) {
    const its = items.filter(i => String(i.str).trim()).map(i => ({ s: String(i.str), x: i.x, y: i.y, w: i.w || String(i.str).length * 5 }));
    if (!its.length) return [];
    its.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = []; const TOL = 3;
    its.forEach(i => { const L = lines.find(l => Math.abs(l.y - i.y) <= TOL); if (L) L.items.push(i); else lines.push({ y: i.y, items: [i] }); });
    lines.sort((a, b) => b.y - a.y);
    const lineCells = lines.map(l => {
      l.items.sort((a, b) => a.x - b.x);
      const cells = []; let cur = null;
      l.items.forEach(i => {
        if (cur && i.x - (cur.x + cur.w) <= 6) { cur.s += (i.x - (cur.x + cur.w) > 1 ? ' ' : '') + i.s; cur.w = i.x + i.w - cur.x; }
        else { cur = { s: i.s, x: i.x, w: i.w }; cells.push(cur); }
      });
      return cells;
    });
    /* ancres de colonnes : positions x de début regroupées (lignes à ≥ 2 cellules) */
    const xs = []; lineCells.forEach(c => { if (c.length >= 2) c.forEach(k => xs.push(k.x)); });
    xs.sort((a, b) => a - b);
    const anchors = []; xs.forEach(x => { const a = anchors[anchors.length - 1]; if (a && x - a.max <= 14) { a.max = x; a.sum += x; a.n++; } else anchors.push({ min: x, max: x, sum: x, n: 1 }); });
    const cols = anchors.map(a => a.sum / a.n);
    return lineCells.map(cells => {
      if (!cols.length) return cells.map(c => c.s);
      const row = new Array(cols.length).fill('');
      cells.forEach(c => {
        let bi = 0, bd = Infinity; cols.forEach((cx, i) => { const d = Math.abs(cx - c.x); if (d < bd) { bd = d; bi = i; } });
        row[bi] = row[bi] ? row[bi] + ' ' + c.s : c.s;
      });
      return row;
    });
  }
  function pdfPagesToResult(pages, fileName) {
    const sheets = [], warnings = [];
    pages.forEach((items, i) => {
      const grid = pdfItemsToGrid(items);
      if (!grid.length) { warnings.push('Page ' + (i + 1) + ' : aucun texte (PDF scanné ? l’OCR n’est pas géré)'); return; }
      sheets.push(buildSheet('Page ' + (i + 1), grid, { sourceKind: 'pdf', page: i + 1 }));
    });
    if (!sheets.length) warnings.push('Aucun texte lisible : ce PDF est probablement une image scannée.');
    return { file: fileName || '', kind: 'pdf', sheets, warnings };
  }

  /* ===================================================================
     ASSIGNATION : colonnes → champs de l'application
     Champs (clé = table.champ) :
       tx.*    écritures (Finances)     cat.*  catégories (cat.budget = BUDGET MOYEN MENSUEL)
       plan.m1…m12  plan mensuel par catégorie (DB.budgets[année][catégorie])
       obj.*   objectifs d'épargne      inv.*  investissements
     =================================================================== */
  const FIELDS = {
    'tx.date': 'Écriture · Date', 'tx.libelle': 'Écriture · Libellé', 'tx.montant': 'Écriture · Montant', 'tx.debit': 'Écriture · Débit (sorties)', 'tx.credit': 'Écriture · Crédit (entrées)',
    'tx.cat': 'Écriture · Catégorie', 'tx.type': 'Écriture · Type', 'tx.statut': 'Écriture · Statut', 'tx.note': 'Écriture · Note',
    'cat.nom': 'Catégorie · Nom', 'cat.budget': 'Catégorie · Budget moyen mensuel', 'cat.type': 'Catégorie · Type / Nature', 'cat.groupe': 'Catégorie · Groupe'
  };
  for (let m = 1; m <= 12; m++) FIELDS['plan.m' + m] = 'Plan mensuel · ' + MONTH_NAMES[m - 1];
  Object.assign(FIELDS, {
    'obj.nom': 'Objectif · Nom', 'obj.cible': 'Objectif · Cible', 'obj.depuis': 'Objectif · Compter depuis', 'obj.cat': 'Objectif · Catégorie liée', 'obj.deja': 'Objectif · Épargné à ce jour',
    'inv.actif': 'Investissement · Actif', 'inv.type': 'Investissement · Classe', 'inv.investi': 'Investissement · Montant investi', 'inv.valeur': 'Investissement · Valeur actuelle', 'inv.dividendes': 'Investissement · Dividendes', 'inv.date': 'Investissement · Date d’achat'
  });
  const FIELD_GROUPS = [['Écritures (Finances)', k => k.startsWith('tx.')], ['Catégories & budget moyen mensuel', k => k.startsWith('cat.')], ['Plan mensuel (12 mois)', k => k.startsWith('plan.')], ['Objectifs d’épargne', k => k.startsWith('obj.')], ['Investissements', k => k.startsWith('inv.')]];

  const SYN = {
    'tx.date': ['date', 'jour', 'dateoperation', 'datetransaction', 'dateop', 'datevaleur'],
    'tx.libelle': ['libelle', 'description', 'designation', 'objet', 'detail', 'operation', 'intitule', 'motif', 'label', 'tiers', 'beneficiaire'],
    'tx.montant': ['montant', 'somme', 'amount', 'reel', 'valeur', 'prix', 'cout'],
    'tx.debit': ['debit', 'depense', 'depenses', 'sortie', 'sorties', 'retrait'],
    'tx.credit': ['credit', 'recette', 'recettes', 'entree', 'entrees', 'encaissement', 'revenu'],
    'tx.cat': ['categorie', 'category', 'rubrique', 'poste'],
    'tx.type': ['type', 'nature', 'flux', 'sens'],
    'tx.statut': ['statut', 'etat', 'status'],
    'tx.note': ['note', 'notes', 'remarque', 'commentaire', 'observation'],
    'cat.nom': ['categorie', 'category', 'rubrique', 'poste', 'libelle', 'nom', 'designation', 'intitule'],
    'cat.budget': ['prevumoy', 'prevumoyen', 'prevumensuel', 'moyennemensuelle', 'budgetmoyen', 'budgetcible', 'budgetmensuel', 'prevu', 'budget', 'moyenne', 'moy', 'cible'],
    'cat.type': ['nature', 'type'],
    'cat.groupe': ['groupe'],
    'obj.nom': ['objectif', 'nom', 'libelle', 'projet'],
    'obj.cible': ['cible', 'objectifmontant', 'montantcible', 'montant', 'target'],
    'obj.depuis': ['depuis', 'datedebut', 'debut'],
    'obj.cat': ['categorie'],
    'obj.deja': ['epargneacejour', 'epargneajour', 'epargnerealise', 'dejaepargne', 'realise', 'epargne'],
    'inv.actif': ['actif', 'titre', 'placement', 'investissement', 'nom'],
    'inv.type': ['classe', 'type'],
    'inv.investi': ['investi', 'montantinvesti', 'capital', 'miseinitiale', 'cout'],
    'inv.valeur': ['valeuractuelle', 'valeur', 'valorisation'],
    'inv.dividendes': ['dividende', 'dividendes', 'rendement'],
    'inv.date': ['dateachat', 'date']
  };
  const EXCL_BUDGET = /annuel|annee|total|ecart|reel/;

  /* trouve la colonne (non utilisée) correspondant le mieux aux synonymes ; priorité à l'ordre des synonymes */
  function findCol(keys, syns, used, excl) {
    for (const s of syns) {
      for (let i = 0; i < keys.length; i++) {
        if (used.has(i) || !keys[i] || (excl && excl.test(keys[i]))) continue;
        if (keys[i] === s || (s.length >= 4 && keys[i].includes(s))) return i;
      }
    }
    return -1;
  }

  const PRESETS = [
    ['auto', 'Détection automatique'], ['tx', 'Écritures (Finances)'], ['cat', 'Catégories + budget moyen mensuel'], ['plan', 'Plan mensuel 12 mois (+ budget moyen)'],
    ['obj', 'Objectifs d’épargne'], ['inv', 'Investissements'], ['skip', 'Ignorer cette feuille']
  ];

  /* propose les associations colonne → champ pour une feuille. Retourne { preset, cols:{idx:champ}, note, review } */
  function mapSheet(sheet, preset) {
    preset = preset || 'auto';
    const keys = sheet.headers.map(normKey), cols = {}, used = new Set();
    const set = (i, f) => { if (i >= 0) { cols[i] = f; used.add(i); } };
    const nameTxt = normTxt(sheet.name);
    const months = keys.map(k => monthIndex(k)).map((m, i) => ({ m, i })).filter(x => x.m);
    const firstMonth = new Map(); months.forEach(x => { if (!firstMonth.has(x.m)) firstMonth.set(x.m, x.i); });
    const res = { preset: 'skip', cols, note: '', review: false };
    if (preset === 'skip') { res.note = 'ignorée à votre demande'; return res; }

    const tryTx = () => {
      if (keys.includes('actif')) return false;   /* tableau d’investissements : jamais lu comme écritures */
      const d = findCol(keys, SYN['tx.date'], used, null), debit = findCol(keys, SYN['tx.debit'], used, null), credit = findCol(keys, SYN['tx.credit'], used, null);
      const m = findCol(keys, SYN['tx.montant'], used, null);
      if (d < 0 || (m < 0 && debit < 0 && credit < 0)) return false;
      set(d, 'tx.date'); set(findCol(keys, SYN['tx.libelle'], used, null), 'tx.libelle');
      if (debit >= 0 || credit >= 0) { set(debit, 'tx.debit'); set(credit, 'tx.credit'); } else set(findCol(keys, SYN['tx.montant'], used, null), 'tx.montant');
      set(findCol(keys, SYN['tx.cat'], used, null), 'tx.cat'); set(findCol(keys, SYN['tx.type'], used, null), 'tx.type');
      set(findCol(keys, SYN['tx.statut'], used, null), 'tx.statut'); set(findCol(keys, SYN['tx.note'], used, null), 'tx.note');
      res.preset = 'tx'; return true;
    };
    const tryInv = () => {
      const a = findCol(keys, SYN['inv.actif'], used, null);
      const inv = findCol(keys, SYN['inv.investi'], used, null), val = findCol(keys, SYN['inv.valeur'], used, null);
      if (a < 0 || (inv < 0 && val < 0) || (!/actif|titre|placement/.test(keys[a]) && !/invest|bourse/.test(nameTxt) && inv < 0)) return false;
      set(a, 'inv.actif'); set(findCol(keys, SYN['inv.investi'], used, null), 'inv.investi'); set(findCol(keys, SYN['inv.valeur'], used, null), 'inv.valeur');
      set(findCol(keys, SYN['inv.dividendes'], used, null), 'inv.dividendes'); set(findCol(keys, SYN['inv.type'], used, null), 'inv.type'); set(findCol(keys, SYN['inv.date'], used, null), 'inv.date');
      res.preset = 'inv'; return true;
    };
    const tryObj = () => {
      const n = findCol(keys, ['objectif'], used, null), c = findCol(keys, ['cible'], used, null);
      if (n < 0 || c < 0) return false;
      set(n, 'obj.nom'); set(c, 'obj.cible'); set(findCol(keys, SYN['obj.depuis'], used, null), 'obj.depuis'); set(findCol(keys, SYN['obj.cat'], used, null), 'obj.cat'); set(findCol(keys, SYN['obj.deja'], used, /reste|cible/), 'obj.deja');
      res.preset = 'obj'; return true;
    };
    const tryCatPlan = (wantPlan) => {
      const nom = findCol(keys, SYN['cat.nom'], used, null);
      if (nom < 0) return false;
      let did = false;
      set(nom, 'cat.nom');
      if (wantPlan && firstMonth.size >= 6) { firstMonth.forEach((i, m) => { if (!used.has(i)) set(i, 'plan.m' + m); }); did = true; }
      const b = findCol(keys, SYN['cat.budget'], used, EXCL_BUDGET);
      if (b >= 0) { set(b, 'cat.budget'); did = true; }
      if (!did) { delete cols[nom]; used.delete(nom); return false; }
      set(findCol(keys, ['nature', 'type'], used, null), 'cat.type'); set(findCol(keys, SYN['cat.groupe'], used, null), 'cat.groupe');
      res.preset = wantPlan && firstMonth.size >= 6 ? 'plan' : 'cat'; return true;
    };
    const tryObjLoose = () => {   /* onglet d'épargne sans en-tête « Objectif / Cible » : libellé + montant */
      const lib = keys.findIndex((k, i) => sheet.rows.some(r => typeof r[i] === 'string' && toNumber(r[i]) === null));
      if (lib < 0) return false;
      const amt = keys.findIndex((k, i) => i !== lib && sheet.rows.filter(r => toNumber(r[i]) !== null).length >= Math.max(1, sheet.rows.length * 0.5));
      if (amt < 0) return false;
      set(lib, 'obj.nom'); set(amt, 'obj.cible'); res.preset = 'obj'; res.review = true; res.note = 'onglet d’épargne : libellé + montant, à vérifier'; return true;
    };

    if (preset === 'tx') tryTx();
    else if (preset === 'cat') tryCatPlan(false);
    else if (preset === 'plan') tryCatPlan(true);
    else if (preset === 'obj') { if (!tryObj()) tryObjLoose(); }
    else if (preset === 'inv') tryInv();
    else {
      const monthMode = firstMonth.size >= 6;
      if (SYNTH_RE.test(nameTxt) && !isSavings(sheet.name)) { res.note = 'tableau de synthèse calculé (ignoré par défaut)'; res.synth = true; return res; }
      if (!monthMode && tryTx()) { /* ok */ }
      else if (tryInv()) { /* ok */ }
      else if (tryObj()) { /* ok */ }
      else if (tryCatPlan(true)) { /* ok */ }
      else if (isSavings(sheet.name)) tryObjLoose();
    }
    /* « Budget N+1 », plan pluriannuel : alimentent le plan mensuel de LEUR année, jamais le budget moyen mensuel actuel */
    if (preset === 'auto' && /n\s*\+\s*\d|pluriannuel|previsionnel|comparatif/.test(nameTxt) && (res.preset === 'plan' || res.preset === 'cat')) {
      if (res.preset === 'plan') {
        Object.keys(cols).forEach(i => { if (cols[i] === 'cat.budget') delete cols[i]; });
        res.note = 'plan de l’année ' + sheet.metadata.year + ' : le budget moyen mensuel actuel n’est pas modifié';
      } else {   /* année future sans colonnes mensuelles (ex. comparatif) : jamais assignée d’office, le budget actuel reste intact */
        Object.keys(cols).forEach(i => delete cols[i]);
        res.preset = 'skip'; res.note = 'feuille d’année future / comparatif : à assigner à la main (le budget moyen actuel n’est pas modifié)';
      }
    }
    if (res.preset === 'skip' && !res.note) res.note = 'structure non reconnue : à assigner';
    return res;
  }

  /* ===================================================================
     Construction des enregistrements (avant persistance)
     records = { tx:[], cat:[], plan:[], obj:[], inv:[], skipped:[{sheet,row,reason}], savingsRows:[{...}] }
     =================================================================== */
  const TYPES = ['Revenu', 'Dépense Fixe', 'Dépense Variable', 'Dépense Occasionnelle', 'Épargne'];
  const STATUTS = ['✅ Payé', '⏳ En attente', '🔁 Automatique', '❌ Annulé'];
  const oneOf = (v, opts) => { const k = normTxt(v); if (!k) return ''; return opts.find(o => normTxt(o) === k) || opts.find(o => normTxt(o).includes(k) || (k.length >= 4 && k.includes(normTxt(o)))) || ''; };
  function typeFromText(v) {
    const k = normTxt(v); if (!k) return '';
    const t = oneOf(v, TYPES); if (t) return t;
    if (/revenu|recette|entree|salaire/.test(k)) return 'Revenu';
    if (/epargne|invest|bourse|placement/.test(k)) return 'Épargne';
    if (/fixe|charge/.test(k)) return 'Dépense Fixe';
    if (/occasion/.test(k)) return 'Dépense Occasionnelle';
    if (/variable|depense/.test(k)) return 'Dépense Variable';
    return '';
  }
  function groupeFromType(type, nom) {
    const k = normTxt(nom);
    if (envelopeOf(nom)) return 'Projets & Enveloppes';
    if (BOURSE_ENFANT_RE.test(k)) return 'Épargne';
    if (/bourse|invest/.test(k)) return 'Investissement Bourse';
    if (type === 'Épargne') return 'Épargne';
    if (type === 'Revenu') return 'Revenus';
    return 'Besoins';
  }
  const GROUPES = ['Revenus', 'Besoins', 'Envies', 'Dettes & Remboursements', 'Fonds perdus', 'Épargne', 'Investissement Bourse', 'Projets & Enveloppes'];

  /* signature d'une feuille = ses en-têtes normalisés (triés) : sert à reconnaître un fichier déjà importé, même modifié */
  const sheetSignature = sh => (sh.headers || []).map(h => normTxt(h)).filter(h => h && !/^col\s?\d+$|^[a-z]{1,2}$/.test(h)).sort().join('|');
  const customKey = l => 'cf_' + (normTxt(l).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'champ');
  function buildRecords(sheet, cols, opts) {
    opts = opts || {};
    const rec = { tx: [], cat: [], plan: [], obj: [], inv: [], skipped: [], savingsRows: [], assigned: 0, fields: [] };
    const idx = {}; Object.keys(cols).forEach(i => { if (cols[i]) (idx[cols[i]] = idx[cols[i]] || []).push(+i); });
    const col = f => (idx[f] || [])[0];
    const has = f => col(f) !== undefined;
    const rowOv = (opts.rowOverrides && opts.rowOverrides[sheet.name]) || {};
    const planCols = []; for (let m = 1; m <= 12; m++) if (has('plan.m' + m)) planCols.push([m, col('plan.m' + m)]);
    const year = String(opts.year || sheet.metadata.year);
    const src = { sheet: sheet.name };
    const errRows = new Set((sheet.metadata.errors && sheet.metadata.errors.rows) || []);
    const skip = (ri, reason) => rec.skipped.push({ sheet: sheet.name, row: sheet.metadata.rowNumbers[ri], ri, reason });
    /* colonnes inconnues « xf:<Libellé> » → champs personnalisés (valeurs rattachées à l'écriture / à la catégorie) */
    const xfCols = []; Object.keys(cols).forEach(i => { const f = cols[i]; if (f && f.indexOf('xf:') === 0) xfCols.push([+i, f.slice(3)]); });
    xfCols.forEach(([, label]) => { if (!rec.fields.some(x => x.label === label && x.scope === (has('tx.date') ? 'finances' : 'categories'))) rec.fields.push({ label, key: customKey(label), scope: has('tx.date') ? 'finances' : 'categories' }); });
    const customOf = r => { if (!xfCols.length) return undefined; const o = {}; let n = 0; xfCols.forEach(([ci, label]) => { const v = r[ci]; if (v !== '' && v != null) { o[customKey(label)] = v instanceof Date ? toDate(v) : v; n++; } }); return n ? o : undefined; };

    sheet.rows.forEach((r, ri) => {
      const rn = sheet.metadata.rowNumbers[ri];
      const firstText = r.find(c => typeof c === 'string' && c.trim());
      if (firstText && TOTAL_RE.test(normTxt(firstText)) && !(has('tx.date') && toDate(r[col('tx.date')]))) { skip(ri, 'ligne de total / solde (non importée)'); return; }
      let used = 0;
      /* écritures */
      if (has('tx.date')) {
        const date = toDate(r[col('tx.date')]);
        const dv = has('tx.debit') ? toNumber(r[col('tx.debit')]) : null, cv = has('tx.credit') ? toNumber(r[col('tx.credit')]) : null;
        const mv = has('tx.montant') ? toNumber(r[col('tx.montant')]) : null;
        let amt = null, dir = '';
        if ((dv && dv !== 0) || (cv && cv !== 0)) { if (cv && cv !== 0 && !(dv && dv !== 0)) { amt = Math.abs(cv); dir = 'rev'; } else { amt = Math.abs(dv); dir = 'dep'; } }
        else if (mv !== null && mv !== 0) { amt = Math.abs(mv); dir = mv < 0 ? 'dep' : 'pos'; }
        const lib = has('tx.libelle') ? String(r[col('tx.libelle')] == null ? '' : r[col('tx.libelle')]).trim() : '';
        const cat = has('tx.cat') ? String(r[col('tx.cat')] == null ? '' : r[col('tx.cat')]).trim() : '';
        const typeRead = has('tx.type') ? typeFromText(r[col('tx.type')]) : '';
        const bourseLine = dir === 'rev' || typeRead === 'Revenu' || isDividend(cat + ' ' + lib) || isBourse(cat + ' ' + lib);   /* un dividende CIE n'est pas une dépense d'électricité */
        if (!opts.allowElectricity && !bourseLine && (isElectricity(cat) || isElectricity(lib))) skip(ri, 'dépense d’électricité (règle : aucune ligne d’électricité)');
        else if (!date) skip(ri, 'date illisible ou absente');
        else if (!amt) skip(ri, 'montant nul ou illisible');
        else {
          let type = typeRead;
          if (!type) type = dir === 'rev' ? 'Revenu' : (isSavings(cat) || isSavings(lib)) ? 'Épargne' : dir === 'dep' ? 'Dépense Variable' : /salaire|revenu|vente|recette|dividende/.test(normTxt(cat + ' ' + lib)) ? 'Revenu' : '';
          const st = has('tx.statut') ? oneOf(r[col('tx.statut')], STATUTS) : '';
          const rt = routeBourse(cat, lib, type); type = rt.type || type;
          rec.tx.push({ date, type, cat: rt.cat, custom: customOf(r), libelle: lib || cat, montant: amt, statut: st || '✅ Payé', note: has('tx.note') ? String(r[col('tx.note')] || '').trim() : '', ...src, row: rn });
          used++;
        }
      }
      /* catégories (budget moyen mensuel) + plan 12 mois */
      if (has('cat.nom')) {
        let nom = String(r[col('cat.nom')] == null ? '' : r[col('cat.nom')]).trim();
        const isDiv = nom && isDividend(nom), isInvB = nom && INVBOURSE_RE.test(normTxt(nom));
        if (isDiv) nom = CAT_DIVIDENDES; else if (isInvB) nom = CAT_INVBOURSE;
        if (nom && toNumber(nom) === null && !/^(solde|[0-9])/i.test(nom)) {
          const budget = has('cat.budget') ? toNumber(r[col('cat.budget')]) : null;
          const months = planCols.length ? Array.from({ length: 12 }, (_, i) => 0) : null;
          if (months) planCols.forEach(([m, ci]) => { months[m - 1] = Math.round(toNumber(r[ci]) || 0); });
          const hasPlan = months && months.some(Boolean);
          const hasBud = budget !== null && budget !== 0;
          const env = envelopeOf(nom), sav = !isDiv && (isSavings(nom) || !!env);
          const kind = isDiv ? 'dividende' : env ? 'enveloppe' : BOURSE_ENFANT_RE.test(normTxt(nom)) ? 'bourse-enfant' : /bourse|invest/.test(normTxt(nom)) ? 'bourse' : 'epargne';
          if (!opts.allowElectricity && isElectricity(nom)) { skip(ri, 'dépense d’électricité (règle : aucune ligne d’électricité)'); return; }
          const errOnly = !hasPlan && !hasBud && errRows.has(rn);   /* montants en erreur Excel (lus comme 0) : la ligne est importée, sans écraser un budget existant */
          /* liste de référence (catégories / enveloppes / projets) : une ligne nommée SANS montant crée quand même la catégorie (budget 0) */
          const otherCells = r.filter((c, i) => i !== col('cat.nom') && c !== '' && c != null).length;
          const refRow = !has('tx.date') && !hasPlan && !hasBud && !errOnly && (!!env || sav || isDiv || otherCells > 0 || (has('cat.budget') && r[col('cat.budget')] !== undefined && r[col('cat.budget')] !== '' ));
          if (!hasPlan && !hasBud && !errOnly && !refRow) { if (!used) skip(ri, 'aucun montant (ligne de titre ou vide)'); }
          else {
            const ov = rowOv[ri] || '';
            const type = isDiv ? 'Revenu' : (has('cat.type') ? typeFromText(r[col('cat.type')]) : '');
            const avg = hasBud ? Math.round(budget) : months ? Math.round(months.reduce((a, b) => a + b, 0) / 12) : 0;
            const info = { sheet: sheet.name, ri, row: rn, nom, budget: avg, savings: sav, kind, enveloppe: env };
            if (sav) rec.savingsRows.push({ ...info, override: ov || 'cat' });
            if (ov === 'skip') { skip(ri, 'ligne d’épargne ignorée à votre demande'); }
            else if (ov === 'obj') { rec.obj.push({ nom, cible: Math.round(hasBud ? budget : (months || []).reduce((a, b) => a + b, 0)), depuis: '', cat: '', ...src, row: rn }); used++; }
            else if (ov === 'inv') { rec.inv.push({ actif: nom, type: /bourse|action/.test(normTxt(nom)) ? 'Actions' : 'Épargne', investi: Math.round(hasBud ? budget : avg), valeur: 0, dividendes: 0, date: '', ...src, row: rn }); used++; }
            else {
              rec.cat.push({ nom, custom: customOf(r), budget: hasBud ? Math.round(budget) : null, type: type || (env ? 'Dépense Occasionnelle' : sav ? 'Épargne' : ''), groupe: isDiv ? 'Revenus' : (has('cat.groupe') && oneOf(r[col('cat.groupe')], GROUPES)) || (env ? 'Projets & Enveloppes' : ''), enveloppe: env, errored: errOnly || undefined, ...src, row: rn });
              if (hasPlan) rec.plan.push({ nom, year, months, ...src, row: rn });
              used++;
            }
          }
        } else if (!used && !has('tx.date')) skip(ri, nom ? 'libellé non exploitable' : 'ligne sans catégorie');
      }
      /* objectifs */
      if (has('obj.nom') && !has('cat.nom') && !has('tx.date')) {
        const nom = String(r[col('obj.nom')] == null ? '' : r[col('obj.nom')]).trim();
        const cible = toNumber(r[col('obj.cible')]);
        if (!nom || toNumber(nom) !== null) skip(ri, 'ligne sans nom d’objectif');
        else if (cible === null) skip(ri, 'cible illisible');
        else { rec.obj.push({ nom, cible: Math.round(cible), deja: has('obj.deja') ? toNumber(r[col('obj.deja')]) : null, depuis: has('obj.depuis') ? toDate(r[col('obj.depuis')]) : '', cat: has('obj.cat') ? String(r[col('obj.cat')] || '').trim() : '', ...src, row: rn }); used++; }
      }
      /* investissements */
      if (has('inv.actif') && !has('cat.nom') && !has('tx.date')) {
        const actif = String(r[col('inv.actif')] == null ? '' : r[col('inv.actif')]).trim();
        const investi = has('inv.investi') ? toNumber(r[col('inv.investi')]) : null, valeur = has('inv.valeur') ? toNumber(r[col('inv.valeur')]) : null;
        if (!actif || toNumber(actif) !== null) skip(ri, 'ligne sans nom d’actif');
        else if (investi === null && valeur === null) skip(ri, 'aucun montant');
        else {
          const cl = has('inv.type') ? oneOf(r[col('inv.type')], ['Actions', 'Obligations', 'Immobilier', 'Crypto', 'Épargne', 'Entreprise', 'Autre']) : '';
          rec.inv.push({ actif, type: cl || 'Autre', investi: Math.round(investi || valeur || 0), valeur: Math.round(valeur || investi || 0), dividendes: Math.round(has('inv.dividendes') ? toNumber(r[col('inv.dividendes')]) || 0 : 0), date: has('inv.date') ? toDate(r[col('inv.date')]) : '', ...src, row: rn }); used++;
        }
      }
      if (used) rec.assigned++;
    });
    return rec;
  }

  /* compteurs « Bourse & Dividendes » avant validation */
  function bourseSummary(rec) {
    const d = { dividendes: 0, flux: 0, budgets: 0, objectifs: 0, total: 0, montantDividendes: 0 };
    rec.tx.forEach(t => { if (t.cat === CAT_DIVIDENDES) { d.dividendes++; d.montantDividendes += t.montant; } else if (isBourse(t.cat + ' ' + t.libelle) && !BOURSE_ENFANT_RE.test(normTxt(t.cat + ' ' + t.libelle)) || t.cat === CAT_INVBOURSE) d.flux++; });
    rec.cat.forEach(c => { if (c.nom === CAT_DIVIDENDES || isBourse(c.nom)) d.budgets++; });
    rec.obj.forEach(o => { if (isBourse(o.nom)) d.objectifs++; });
    d.total = d.dividendes + d.flux + d.budgets + d.objectifs; return d;
  }

  function mergeRecords(list) {
    const out = { tx: [], cat: [], plan: [], obj: [], inv: [], skipped: [], savingsRows: [], assigned: 0, fields: [] };
    list.forEach(r => Object.keys(out).forEach(k => { if (k === 'fields') r.fields.forEach(f => { if (!out.fields.some(x => x.key === f.key)) out.fields.push(f); }); else if (Array.isArray(out[k])) out[k].push(...r[k]); else out[k] += r[k]; }));
    return out;
  }

  /* ===================================================================
     Persistance (DB = objet de l'application, ex. localStorage « DB ») — annulable
     =================================================================== */
  function applyImport(DB, rec, ctx) {
    const uid = ctx.uid || (() => Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const now = ctx.now || new Date().toISOString();
    const batch = ctx.batch || uid();
    const L = k => (DB[k] = DB[k] || []);
    const update = ctx.mode === 'update';   /* 'update' : les lignes déjà importées sont MISES À JOUR (upsert) ; sinon : doublons ignorés */
    const un = { id: batch, file: ctx.file || '', at: now, mode: update ? 'update' : 'merge', created: { categories: [], finances: [], objectifs: [], investissements: [] }, prevBudget: [], prevPlan: [], prevCible: [], prevType: [], prevTx: [], prevInv: [], prevCat: [], prevDeja: [], prevCf: [], createdFields: [] };
    const sum = { fields: 0, tx: 0, txDup: 0, txUpd: 0, cat: 0, catNew: 0, catUpd: 0, plan: 0, obj: 0, objNew: 0, inv: 0, invDup: 0, invUpd: 0 };
    const catKey = n => normTxt(n);
    /* champs personnalisés : créés à la volée (annulables), valeurs posées en propriétés « cf_<clé> » */
    const cfs = (rec.fields && rec.fields.length) ? L('customFields') : [];
    (rec.fields || []).forEach(f => { if (!cfs.some(x => x.key === f.key && x.scope === f.scope)) { const c = { id: uid(), key: f.key, label: f.label, scope: f.scope, type: 'text', created: now, imp15: batch }; cfs.push(c); un.createdFields.push(c.id); sum.fields++; } });
    const setCf = (kind, o, custom, isNew) => { if (!custom) return; Object.keys(custom).forEach(k => { if (o[k] === custom[k]) return; if (!isNew) un.prevCf.push([kind, o.id, k, o[k] === undefined ? null : o[k]]); o[k] = custom[k]; }); };
    const findCat = n => L('categories').find(c => catKey(c.nom) === catKey(n));
    const ensureCat = (nom, type, groupe, budget) => {
      let c = findCat(nom);
      if (!c) {
        const t = type || (envelopeOf(nom) ? 'Dépense Occasionnelle' : 'Dépense Variable');
        c = { id: uid(), created: now, nom, type: t, groupe: groupe || groupeFromType(t, nom), budget: budget || 0, contenu: 'Créée à l’import de « ' + (ctx.file || '') + ' »', imp15: batch };
        L('categories').push(c); un.created.categories.push(c.id); sum.catNew++;
      }
      return c;
    };
    rec.cat.forEach(r => {
      const c = ensureCat(r.nom, r.type, r.groupe, 0);
      setCf('categories', c, r.custom, un.created.categories.includes(c.id));
      if (r.enveloppe) c.enveloppe = r.enveloppe;
      if (update && !un.created.categories.includes(c.id) && ((r.type && r.type !== c.type) || (r.groupe && r.groupe !== c.groupe))) {
        un.prevCat.push([c.id, { type: c.type, groupe: c.groupe }]); if (r.type) c.type = r.type; if (r.groupe) c.groupe = r.groupe; sum.catUpd++;
      }
      if (r.budget !== null && r.budget !== undefined && c.budget !== r.budget) {
        if (!un.created.categories.includes(c.id)) un.prevBudget.push([c.id, c.budget === undefined ? null : c.budget]);
        c.budget = r.budget;       /* BUDGET MOYEN MENSUEL (champ « budget » de la catégorie) */
      }
      if (r.budget !== null && r.budget !== undefined) sum.cat++;
    });
    rec.plan.forEach(r => {
      const c = ensureCat(r.nom, '', '', 0);
      DB.budgets = DB.budgets || {};
      const y = (DB.budgets[r.year] = DB.budgets[r.year] || {});
      un.prevPlan.push([r.year, c.nom, y[c.nom] ? y[c.nom].slice() : null]);
      y[c.nom] = r.months.slice(); sum.plan++;
    });
    const txKey = t => [t.date, catKey(t.cat), catKey(t.libelle), Math.round(t.montant * 100)].join('|');
    const seen = new Set(L('finances').map(txKey)), seenPre = new Set(seen);
    /* identité « naturelle » d'une écriture (sans le montant) + rang d'apparition : permet de retrouver la ligne modifiée dans Excel */
    const natKey = t => [t.date, catKey(t.cat), catKey(t.libelle)].join('|');
    const byNat = new Map(); if (update) L('finances').forEach(x => { if (x.importe) { const k = natKey(x); (byNat.get(k) || byNat.set(k, []).get(k)).push(x); } });
    const rank = new Map();
    rec.tx.forEach(t => {
      let type = t.type;
      const known = t.cat ? findCat(t.cat) : null;
      if (!type) type = (known && known.type) || 'Dépense Variable';
      const item = { id: uid(), created: now, date: t.date, type, cat: t.cat, libelle: t.libelle, montant: t.montant, statut: t.statut, note: (t.note ? t.note + ' · ' : '') + 'Import : ' + (ctx.file || ''), source: 'Import : ' + (ctx.file || ''), importe: true, imp15: batch };
      if (update) {
        const nk = natKey(t), n = rank.get(nk) || 0; rank.set(nk, n + 1);
        const ex = (byNat.get(nk) || [])[n];
        if (ex) {
          setCf('finances', ex, t.custom, false);
          if (Math.round(num(ex.montant) * 100) === Math.round(num(t.montant) * 100) && ex.type === type && (t.statut === undefined || ex.statut === t.statut)) { sum.txDup++; return; }
          un.prevTx.push([ex.id, { montant: ex.montant, type: ex.type, statut: ex.statut }]);
          ex.montant = t.montant; ex.type = type; if (t.statut !== undefined) ex.statut = t.statut; ex.imp15upd = batch; sum.txUpd++;
          if (t.cat) ensureCat(t.cat, type === 'Revenu' ? 'Revenu' : type === 'Épargne' ? 'Épargne' : type, '', 0);
          return;
        }
      }
      const k = txKey(item); if (update ? seenPre.has(k) : seen.has(k)) { sum.txDup++; return; } seen.add(k);   /* update : deux lignes identiques du fichier = deux écritures */
      if (t.cat) ensureCat(t.cat, type === 'Revenu' ? 'Revenu' : type === 'Épargne' ? 'Épargne' : type, '', 0);
      setCf('finances', item, t.custom, true);
      L('finances').push(item); un.created.finances.push(item.id); sum.tx++;
    });
    rec.obj.forEach(o => {
      const ex = L('objectifs').find(x => catKey(x.nom) === catKey(o.nom));
      if (ex) { if (o.deja !== null && o.deja !== undefined && ex.deja !== Math.round(o.deja)) { un.prevDeja.push([ex.id, ex.deja]); ex.deja = Math.round(o.deja); } if (num(ex.cible) !== o.cible && !(o.cible === 0 && num(ex.cible) > 0)) { un.prevCible.push([ex.id, ex.cible === undefined ? null : ex.cible]); ex.cible = o.cible; } sum.obj++; }
      else { const g = { id: uid(), created: now, nom: o.nom, cible: o.cible, depuis: o.depuis || '', cat: o.cat || '', mot: BOURSE_ENFANT_RE.test(catKey(o.nom)) ? 'enfant' : '', imp15: batch }; if (o.deja !== null && o.deja !== undefined) g.deja = Math.round(o.deja); L('objectifs').push(g); un.created.objectifs.push(g.id); sum.obj++; sum.objNew++; }
    });
    const iKey = i => catKey(i.actif) + '|' + (i.date || '');
    const iseen = new Set(L('investissements').map(iKey));
    rec.inv.forEach(i => {
      const item = { id: uid(), created: now, actif: i.actif, type: i.type, investi: i.investi, valeur: i.valeur, dividendes: i.dividendes, date: i.date || '', source: 'Import : ' + (ctx.file || ''), imp15: batch };
      if (iseen.has(iKey(item))) {
        const ex = update && L('investissements').find(x => iKey(x) === iKey(item));
        if (ex && (num(ex.investi) !== item.investi || num(ex.valeur) !== item.valeur || num(ex.dividendes) !== item.dividendes || ex.type !== item.type)) {
          un.prevInv.push([ex.id, { investi: ex.investi, valeur: ex.valeur, dividendes: ex.dividendes, type: ex.type }]);
          ex.investi = item.investi; ex.valeur = item.valeur; ex.dividendes = item.dividendes; ex.type = item.type; sum.invUpd++;
        } else sum.invDup++;
        return;
      } iseen.add(iKey(item));
      L('investissements').push(item); un.created.investissements.push(item.id); sum.inv++;
    });
    function num(v) { return Number(v || 0); }
    (DB.imp15 = DB.imp15 || []).push(un);
    return { batch, summary: sum };
  }

  function undoBatch(DB, batch) {
    const un = (DB.imp15 || []).find(b => b.id === batch);
    if (!un) return false;
    const drop = (k, ids) => { const s = new Set(ids); DB[k] = (DB[k] || []).filter(x => !s.has(x.id)); };
    drop('finances', un.created.finances); drop('objectifs', un.created.objectifs); drop('investissements', un.created.investissements);
    (DB.categories || []).forEach(c => { const p = un.prevBudget.find(x => x[0] === c.id); if (p) c.budget = p[1] === null ? 0 : p[1]; const q = (un.prevCat || []).find(x => x[0] === c.id); if (q) Object.assign(c, q[1]); });
    (un.prevCf || []).forEach(([kind, id, k, old]) => { const o = (DB[kind] || []).find(e => e.id === id); if (o) { if (old === null) delete o[k]; else o[k] = old; } });
    if (un.createdFields && un.createdFields.length) DB.customFields = (DB.customFields || []).filter(f => !un.createdFields.includes(f.id));
    (un.prevDeja || []).forEach(([id, old]) => { const o = (DB.objectifs || []).find(e => e.id === id); if (o) { if (old === undefined) delete o.deja; else o.deja = old; } });
    (un.prevTx || []).forEach(([id, old]) => { const x = (DB.finances || []).find(e => e.id === id); if (x) { Object.assign(x, old); delete x.imp15upd; } });
    (un.prevInv || []).forEach(([id, old]) => { const x = (DB.investissements || []).find(e => e.id === id); if (x) Object.assign(x, old); });
    (DB.objectifs || []).forEach(o => { const p = un.prevCible.find(x => x[0] === o.id); if (p) o.cible = p[1] === null ? 0 : p[1]; });
    for (let i = un.prevPlan.length - 1; i >= 0; i--) {
      const [y, nom, old] = un.prevPlan[i];
      if (DB.budgets && DB.budgets[y]) { if (old) DB.budgets[y][nom] = old; else delete DB.budgets[y][nom]; }
    }
    if (DB.budgets) Object.keys(DB.budgets).forEach(y => { if (!Object.keys(DB.budgets[y] || {}).length) delete DB.budgets[y]; });
    /* catégories créées par l'import : retirées seulement si plus aucune écriture ne les utilise */
    const used = new Set((DB.finances || []).map(i => normTxt(i.cat)));
    DB.categories = (DB.categories || []).filter(c => !un.created.categories.includes(c.id) || used.has(normTxt(c.nom)));
    DB.imp15 = DB.imp15.filter(b => b.id !== batch);
    return true;
  }

  /* ---------- point d'entrée : analyse complète d'un fichier (octets + nom) ---------- */
  async function parseFile(buf, fileName, deps) {
    deps = deps || {};
    const ext = (String(fileName).split('.').pop() || '').toLowerCase();
    const u = new Uint8Array(buf instanceof ArrayBuffer ? buf : buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf);
    const isZip = u[0] === 0x50 && u[1] === 0x4b, isOle = u[0] === 0xd0 && u[1] === 0xcf && u[2] === 0x11, isPdf = u[0] === 0x25 && u[1] === 0x50 && u[2] === 0x44 && u[3] === 0x46;
    if (isPdf || ext === 'pdf') { if (!deps.pdfPages) throw new Error('Lecteur PDF indisponible'); return pdfPagesToResult(await deps.pdfPages(u), fileName); }
    if (ext === 'docx') return parseDocx(u, fileName);
    if (isZip || isOle || ['xlsx', 'xls', 'xlsm', 'xlsb', 'ods'].includes(ext)) {
      if (!deps.XLSX) throw new Error('Bibliothèque Excel indisponible');
      return parseWorkbook(deps.XLSX, u, fileName);
    }
    let t = new TextDecoder('utf-8').decode(u);
    if (t.includes('�')) { try { t = new TextDecoder('windows-1252').decode(u); } catch (e) { /* garde utf-8 */ } }
    return parseCsvText(t, fileName);
  }

  return {
    parseFile, parseWorkbook, parseCsvText, parseDocx, pdfItemsToGrid, pdfPagesToResult, buildSheet, detectHeader,
    mapSheet, buildRecords, mergeRecords, applyImport, undoBatch,
    FIELDS, FIELD_GROUPS, PRESETS, MONTH_NAMES, TYPES,
    ENVELOPES: ENVELOPES.map(e => e[0]), envelopeOf,
    sheetSignature, bourseSummary, routeBourse, util: { isDividend, isBourse, isElectricity, toNumber, toDate, normKey, normTxt, monthIndex, isSavings, colLetter, unzip }
  };
});
