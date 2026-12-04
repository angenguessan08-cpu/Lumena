'use strict';
/* =====================================================================
   LUMINA v15 — Explorateur de fichiers & assignation
   Page « Explorateur de fichiers » : lit 100 % des feuilles (xlsx, xls, ods, csv, docx, pdf), affiche toutes les données
   (onglets, tableau défilant, recherche), assigne les colonnes aux champs de l'application (auto + manuel) puis importe.
   - Moteur : import-parser.js (FileImportParser). Tout reste local : aucun appel réseau, aucun eval, texte toujours échappé.
   - Budget cible = BUDGET MOYEN MENSUEL (champ « budget » des catégories), jamais un plafond annuel.
   - Conserve « Données & Import » et « Analyse du fichier » (modules12/13) jusqu'à validation complète.
   ===================================================================== */
(function () {
  const P = window.FileImportParser;
  if (!P) { console.error('import-parser.js non chargé'); return; }
  const U = P.util;

  const S = { el: null, busy: '', error: '', file: '', res: null, plan: {}, rowOv: {}, active: '', q: '', limit: 200, ack: false, allowElec: false, rec: null, last: null, fl: null, flKey: '', mode: 'update', autoCustom: true };
  const PRESET_LABEL = Object.fromEntries(P.PRESETS);
  const EXCEL_EXT = ['xlsx', 'xls', 'xlsm', 'xlsb', 'ods'];

  /* ---------- lecture du fichier ---------- */
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise((ok, ko) => {
      const s = document.createElement('script'); s.src = 'vendor/pdfjs/pdf.min.js';
      s.onload = () => { if (!window.pdfjsLib) return ko(new Error('PDF.js introuvable')); window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js'; ok(window.pdfjsLib); };
      s.onerror = () => ko(new Error('Lecteur PDF indisponible (hors-ligne avant le premier chargement ?)'));
      document.head.appendChild(s);
    });
  }
  async function pdfPages(bytes) {
    const lib = await loadPdfJs(), doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise, pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      S.busy = 'Lecture du PDF : page ' + i + ' / ' + doc.numPages + '…'; redrawBusy();
      const tc = await (await doc.getPage(i)).getTextContent();
      pages.push(tc.items.map(t => ({ str: t.str, x: t.transform[4], y: t.transform[5], w: t.width })));
    }
    return pages;
  }
  async function readFile15(file) {
    S.error = ''; S.busy = 'Lecture de « ' + file.name + ' »…'; S.last = null; redraw();
    try {
      const ext = (file.name.split('.').pop() || '').toLowerCase(), buf = await file.arrayBuffer(), deps = { pdfPages };
      if (EXCEL_EXT.includes(ext) || (ext !== 'csv' && ext !== 'tsv' && ext !== 'txt' && ext !== 'pdf' && ext !== 'docx')) {
        try { deps.XLSX = await loadSheetJS(); } catch (e) { if (EXCEL_EXT.includes(ext)) throw e; }
      }
      const res = await P.parseFile(buf, file.name, deps);
      if (!res.sheets.length) throw new Error(res.warnings[0] || 'Aucune donnée lisible dans ce fichier');
      S.res = res; S.file = file.name; S.plan = {}; S.rowOv = {}; S.q = ''; S.limit = 200; S.ack = false; S.allowElec = false; S.rec = null; S.fl = null;
      res.sheets.forEach(sh => {
        const m = P.mapSheet(sh), sig = P.sheetSignature(sh), prof = sig && ((typeof DB !== 'undefined' && DB.importProfiles) || []).find(x => x.sig === sig && x.nCols === sh.headers.length);
        S.plan[sh.name] = { preset: m.preset, cols: Object.assign({}, m.cols), note: m.note, review: !!m.review, synth: !!m.synth, year: sh.metadata.year };
        if (prof) { S.plan[sh.name] = { preset: prof.preset, cols: Object.assign({}, prof.cols), note: 'format reconnu (profil d’import mémorisé)', review: false, synth: false, year: prof.year && !sh.metadata.yearGuessed ? sh.metadata.year : (prof.year || sh.metadata.year), recognized: true }; }
      });
      applyAuto();
      const first = res.sheets.find(sh => S.plan[sh.name].preset !== 'skip') || res.sheets[0];
      S.active = first.name;
    } catch (e) { S.error = e && e.message ? e.message : String(e); S.res = null; }
    S.busy = ''; redraw();
  }

  /* colonnes inconnues non vides → champs personnalisés (feuilles d'écritures ou de catégories seulement) */
  const SKIPCOL = /^(total|solde|reste|ecart|cumul|moyenne|moy|%|variation|col\s?\d|colonne)|^[a-z]{1,2}$/;
  function applyAuto() {
    if (!S.res) return;
    S.res.sheets.forEach(sh => {
      const p = S.plan[sh.name]; if (!p) return;
      Object.keys(p.cols).forEach(i => { if (String(p.cols[i]).indexOf('xf:') === 0 && p.auto && p.auto[i]) delete p.cols[i]; });
      p.auto = {};
      const vals = Object.values(p.cols); if (!S.autoCustom || !(vals.includes('tx.date') || vals.includes('cat.nom'))) return;
      sh.headers.forEach((h, i) => {
        if (p.cols[i] || !h || SKIPCOL.test(U.normTxt(h))) return;
        if (!sh.rows.some(r => r[i] !== '' && r[i] != null)) return;
        p.cols[i] = 'xf:' + h; p.auto[i] = true;
      });
    });
    invalidate(); S.fl = null;
  }

  /* ---------- état dérivé ---------- */
  const sheetOf = n => S.res && S.res.sheets.find(s => s.name === n);
  const assignedCols = n => Object.values(S.plan[n].cols).filter(Boolean).length;
  function statusOf(sh) {
    const p = S.plan[sh.name];
    if (!sh.rows.length) return 'empty';
    if (assignedCols(sh.name)) return p.review ? 'review' : 'ok';
    return p.synth || p.preset === 'skip' && p.note === 'ignorée à votre demande' ? 'skip' : 'todo';
  }
  function compute() {
    if (S.rec) return S.rec;
    const list = S.res.sheets.filter(sh => assignedCols(sh.name)).map(sh => P.buildRecords(sh, S.plan[sh.name].cols, { year: S.plan[sh.name].year, rowOverrides: S.rowOv, allowElectricity: S.allowElec }));
    return (S.rec = P.mergeRecords(list));
  }
  const invalidate = () => { S.rec = null; };
  const fmtN = v => typeof v === 'number' ? v.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : v instanceof Date ? U.toDate(v) : String(v == null ? '' : v);

  /* ---------- rendu ---------- */
  function fieldOptions(sel, header) {
    const xf = header ? `<option value="xf:${esc(header)}" ${sel && sel.indexOf('xf:') === 0 ? 'selected' : ''}>➕ Nouveau champ personnalisé « ${esc(header)} »</option>` : '';
    return '<option value="">— non assignée —</option>' + xf + P.FIELD_GROUPS.map(([lab, f]) =>
      `<optgroup label="${esc(lab)}">${Object.keys(P.FIELDS).filter(f).map(k => `<option value="${esc(k)}" ${sel === k ? 'selected' : ''}>${esc(P.FIELDS[k])}</option>`).join('')}</optgroup>`).join('');
  }
  function filtered(sh) {
    const key = sh.name + '|' + S.q;
    if (S.fl && S.flKey === key) return S.fl;
    let idx;
    if (!S.q.trim()) idx = sh.rows.map((_, i) => i);
    else {
      if (!sh._txt) sh._txt = sh.rows.map(r => U.normTxt(r.map(fmtN).join(' ')));
      const terms = U.normTxt(S.q).split(' ').filter(Boolean);
      idx = []; sh._txt.forEach((t, i) => { if (terms.every(x => t.includes(x))) idx.push(i); });
    }
    S.flKey = key; return (S.fl = idx);
  }
  function savSet() { const m = new Set(); compute().savingsRows.forEach(r => m.add(r.sheet + '|' + r.ri)); return m; }
  function rowsHTML(sh, idx, from, to) {
    const sav = savSet(), cols = S.plan[sh.name].cols;
    let h = '';
    for (let k = from; k < Math.min(to, idx.length); k++) {
      const i = idx[k], r = sh.rows[i];
      h += `<tr class="${sav.has(sh.name + '|' + i) ? 'sav' : ''}"><td class="rn">${sh.metadata.rowNumbers[i]}</td>${r.map(c => `<td${typeof c === 'number' ? ' style="text-align:right"' : ''}>${esc(fmtN(c))}</td>`).join('')}</tr>`;
    }
    return h;
  }
  function tableHTML(sh) {
    const idx = filtered(sh), cols = S.plan[sh.name].cols;
    const head = sh.headers.map((h, i) => `<th>${esc(h)}${cols[i] ? `<small>➜ ${esc(P.FIELDS[cols[i]] || (String(cols[i]).indexOf('xf:') === 0 ? 'Champ personnalisé « ' + String(cols[i]).slice(3) + ' »' : cols[i]))}</small>` : '<small>non assignée</small>'}</th>`).join('');
    return `<div class="x15sc" id="x15sc"><table><thead><tr><th class="rn">N°</th>${head}</tr></thead><tbody id="x15tb">${rowsHTML(sh, idx, 0, S.limit)}</tbody></table></div>
    <p class="mute small" id="x15cnt">${idx.length.toLocaleString('fr-FR')} ligne(s)${S.q.trim() ? ' sur ' + sh.rows.length.toLocaleString('fr-FR') : ''} — toutes les lignes sont conservées ; l’affichage se complète en faisant défiler.</p>`;
  }
  const statusChip = (st, plan) => ({ ok: '<span class="x15st ok">✔ assignée</span>', review: '<span class="x15st review">⚠ à vérifier</span>', todo: '<span class="x15st todo">✖ non assignée</span>', skip: '<span class="x15st skip">ignorée</span>', empty: '<span class="x15st skip">vide</span>' }[st]);

  function mapCard(sh) {
    const p = S.plan[sh.name], md = sh.metadata, usedPlan = Object.values(p.cols).some(f => f && f.startsWith('plan.'));
    const rows = sh.headers.map((h, i) => {
      const sample = sh.rows.slice(0, 40).map(r => r[i]).find(v => v !== '' && v != null);
      return `<div>${esc(h)}</div><span class="mute">➜</span><div class="${p.cols[i] ? '' : 'un'}"><select data-x15="col" data-i="${i}" aria-label="Champ pour ${esc(h)}">${fieldOptions(p.cols[i], h)}</select></div><div class="mute small">${sample === undefined ? '' : esc(fmtN(sample))}</div>`;
    }).join('');
    return `<div class="card"><h2>${ic('grid')} ${esc(sh.name)} ${statusChip(statusOf(sh))}</h2>
    <p class="mute small" style="margin:0 0 8px">${md.headerRow ? 'En-tête détecté ligne ' + md.headerRow : 'Aucun en-tête détecté (colonnes nommées par lettre)'} · ${sh.rows.length.toLocaleString('fr-FR')} ligne(s) · ${sh.headers.length} colonne(s)${md.hidden ? ' · feuille masquée' : ''}${md.notComputed.count ? ` · <b class="warn">${md.notComputed.count} formule(s) non calculée(s)</b> (${esc(md.notComputed.cells.slice(0, 6).join(', '))}${md.notComputed.count > 6 ? '…' : ''})` : ''}${md.errors.count ? ` · ${md.errors.count} cellule(s) en erreur` : ''}${p.note ? ' · ' + esc(p.note) : ''}</p>
    ${md.preamble.length ? `<details class="mute small" style="margin-bottom:8px"><summary>Titres au-dessus de l’en-tête (${md.preamble.length})</summary>${md.preamble.map(x => `<div>Ligne ${x.row} : ${esc(x.cells.join(' · '))}</div>`).join('')}</details>` : ''}
    <div class="acts" style="margin-bottom:10px"><label class="small">Type de feuille&nbsp;<select data-x15="preset">${P.PRESETS.map(([k, l]) => `<option value="${esc(k)}" ${p.preset === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    ${usedPlan ? `<label class="small">Année du plan&nbsp;<input type="number" min="2000" max="2100" value="${esc(p.year)}" data-x15="year" style="width:90px">${md.yearGuessed ? ' <span class="mute">(devinée)</span>' : ''}</label>` : ''}</div>
    <details ${p.preset === 'skip' || !assignedCols(sh.name) || p.review ? 'open' : ''}><summary><b>Correspondance colonnes ➜ champs de l’application</b></summary><div class="x15map" style="margin-top:8px">${rows}</div>
    <p class="mute small">« Catégorie · Budget moyen mensuel » = montant moyen par mois (ex. colonne « Prévu (moy.) »), jamais un plafond annuel.</p></details></div>`;
  }

  const KIND_LABEL = { epargne: 'Épargne', 'bourse-enfant': 'Bourse Enfant', bourse: 'Investissement bourse', enveloppe: 'Projet & Enveloppe' };
  function recapCard() {
    const rec = compute(), sheets = S.res.sheets, st = sheets.map(sh => [sh, statusOf(sh)]);
    const todo = st.filter(([, s]) => s === 'todo').map(([sh]) => sh), review = st.filter(([, s]) => s === 'review').map(([sh]) => sh);
    const total = rec.cat.length + rec.fields.length + rec.plan.length + rec.tx.length + rec.obj.length + rec.inv.length;
    const reasons = {}; rec.skipped.forEach(s => { const k = s.sheet + ' — ' + s.reason; reasons[k] = (reasons[k] || 0) + 1; });
    const unmapped = sheets.filter(sh => assignedCols(sh.name)).map(sh => [sh, sh.headers.filter((h, i) => !S.plan[sh.name].cols[i] && sh.rows.some(r => r[i] !== '' && r[i] != null))]).filter(([, a]) => a.length);
    const sav = rec.savingsRows, bs = P.bourseSummary(rec);
    const ovSel = (r) => `<select data-x15="ov" data-s="${esc(r.sheet)}" data-r="${r.ri}">${[['cat', 'Catégorie d’épargne (budget moyen mensuel)'], ['obj', 'Objectif d’épargne (cible = montant)'], ['inv', 'Investissement (montant investi)'], ['skip', 'Ignorer']].map(([k, l]) => `<option value="${esc(k)}" ${r.override === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    return `<div class="card"><h2>${ic('check')} Récapitulatif avant validation</h2>
    <div class="grid"><div class="stat s1"><small>Catégories (budget moyen mensuel)</small><b>${rec.cat.length}</b></div><div class="stat"><small>Plans mensuels (12 mois)</small><b>${rec.plan.length}</b></div><div class="stat"><small>Écritures</small><b>${rec.tx.length.toLocaleString('fr-FR')}</b></div><div class="stat"><small>Objectifs d’épargne</small><b>${rec.obj.length}</b></div><div class="stat"><small>Investissements</small><b>${rec.inv.length}</b></div><div class="stat s1" title="Dividendes (revenus), flux d’investissement bourse, budgets bourse/dividendes et objectifs bourse détectés"><small>Bourse & Dividendes</small><b>${bs.total}</b><small>${bs.dividendes} dividende(s) · ${bs.flux} flux · ${bs.budgets} budget(s) · ${bs.objectifs} objectif(s)</small></div><div class="stat"><small>Lignes non importées</small><b class="${rec.skipped.length ? 'warn' : ''}">${rec.skipped.length}</b></div></div>
    ${todo.length ? `<div class="al bad" style="margin-top:10px"><span class="ai">${ic('alert')}</span><div><b>${todo.length} feuille(s) non assignée(s) :</b> ${todo.map(sh => `<a href="#" data-x15="tab" data-n="${esc(sh.name)}">${esc(sh.name)}</a> (${sh.rows.length.toLocaleString('fr-FR')} lignes)`).join(' · ')}.<br><span class="mute">Choisissez un type de feuille ou assignez ses colonnes ; sinon ses données ne seront pas importées.</span></div></div>` : ''}
    ${review.length ? `<div class="al warn" style="margin-top:10px"><span class="ai">${ic('alert')}</span><div><b>À vérifier :</b> ${review.map(sh => `<a href="#" data-x15="tab" data-n="${esc(sh.name)}">${esc(sh.name)}</a>`).join(' · ')} (assignation proposée automatiquement d’après le nom de l’onglet).</div></div>` : ''}
    ${sav.length ? `<div class="card x15sav" style="margin-top:10px"><h3 style="margin:0 0 6px">Épargne, investissement bourse & projets — ${sav.length} ligne(s) détectée(s)</h3><div class="x15map" style="grid-template-columns:minmax(140px,1fr) minmax(90px,.5fr) minmax(220px,1.6fr)">${sav.map(r => `<div><b>${esc(r.nom)}</b><div class="mute small">${esc(KIND_LABEL[r.kind] || '')} · ${esc(r.sheet)} · ligne ${r.row}</div></div><div class="num">${fmtN(r.budget)}</div><div>${ovSel(r)}</div>`).join('')}</div></div>` : '<p class="mute small" style="margin-top:10px">Aucune ligne d’épargne / investissement détectée dans les feuilles assignées.</p>'}
    <label class="small" style="display:block;margin-top:10px"><input type="checkbox" data-x15="autocf" ${S.autoCustom ? 'checked' : ''}> Créer automatiquement un champ personnalisé pour chaque colonne inconnue non vide (Mode de paiement, Compte, Bénéficiaire…) — ${rec.fields.length} champ(s) : ${esc(rec.fields.map(f => f.label).join(', ') || 'aucun')}</label>
    <label class="small" style="display:block;margin-top:10px"><input type="checkbox" data-x15="elec" ${S.allowElec ? 'checked' : ''}> Autoriser les lignes d’électricité (règle par défaut : aucune dépense d’électricité n’est importée) ${typeof helpTip === 'function' ? helpTip('import') : ''}</label>
    ${unmapped.length ? `<details style="margin-top:10px"><summary class="small">Colonnes contenant des données mais non assignées (${unmapped.reduce((a, [, c]) => a + c.length, 0)})</summary>${unmapped.map(([sh, c]) => `<div class="mute small"><b>${esc(sh.name)}</b> : ${esc(c.join(', '))}</div>`).join('')}</details>` : ''}
    ${rec.skipped.length ? `<details style="margin-top:6px"><summary class="small">Lignes non importées (${rec.skipped.length})</summary>${Object.entries(reasons).map(([k, n]) => `<div class="mute small">${n} × ${esc(k)}</div>`).join('')}<div class="mute small" style="margin-top:6px">Exemples : ${rec.skipped.slice(0, 40).map(s => esc(s.sheet) + ' l.' + s.row).join(', ')}${rec.skipped.length > 40 ? '…' : ''}</div></details>` : ''}
    <div class="x15mode" style="margin-top:12px"><label class="small" style="display:block"><input type="radio" name="x15mode" data-x15="mode" value="update" ${S.mode === 'update' ? 'checked' : ''}> <b>Fusionner / Mettre à jour</b> (recommandé) : les écritures, budgets moyens mensuels, objectifs, investissements et enveloppes déjà importés sont <b>mis à jour</b> avec les montants du fichier ; les nouvelles lignes sont ajoutées.</label><label class="small" style="display:block;margin-top:4px"><input type="radio" name="x15mode" data-x15="mode" value="merge" ${S.mode === 'merge' ? 'checked' : ''}> Fusionner sans modifier l’existant (les lignes déjà présentes sont ignorées comme doublons)</label></div>
    <div class="acts" style="margin-top:12px"><button data-x15="go" ${total ? '' : 'disabled'}>${S.mode === 'update' ? '🔄 Synchroniser &amp; Mettre à jour (Recommandé)' : ic('upload') + ' Importer'} · ${total.toLocaleString('fr-FR')} élément(s)</button><button class="ghost danger" data-x15="replace" ${total ? '' : 'disabled'} title="Supprime TOUTES les données de ce compte (écritures, budgets, épargne, objectifs, enveloppes, historique), puis importe ce fichier">♻️ Remplacer intégralement par ce fichier (Purge + Import)</button><span class="mute small">L’import est annulable ci-dessous. Le remplacement l’est aussi (bouton du message).</span></div></div>`;
  }

  function historyCard() {
    const b = (typeof DB !== 'undefined' && DB.imp15) || [];
    if (!b.length) return '';
    const n = x => Object.values(x.created).reduce((a, l) => a + l.length, 0);
    return `<div class="card"><h2>Imports réalisés avec l’explorateur</h2><div class="tw"><table><thead><tr><th>Fichier</th><th>Date</th><th class="num">Éléments créés</th><th class="num">Budgets / cibles mis à jour</th><th class="num">Action</th></tr></thead><tbody>${b.slice().reverse().map(x => `<tr><td>${esc(x.file)}</td><td>${esc(String(x.at).slice(0, 16).replace('T', ' '))}</td><td class="num">${n(x)}</td><td class="num">${x.prevBudget.length + x.prevCible.length + x.prevPlan.length}</td><td class="num"><button class="ghost danger" data-x15="undo" data-b="${esc(x.id)}">${ic('undo')} Annuler</button></td></tr>`).join('')}</tbody></table></div></div>`;
  }

  function page(el) {
    S.el = el;
    const busy = S.busy ? `<div class="al ok" id="x15busy"><span class="ai">${ic('refresh')}</span><div>${esc(S.busy)}</div></div>` : '';
    const err = S.error ? `<div class="al bad"><span class="ai">${ic('alert')}</span><div>${esc(S.error)}</div></div>` : '';
    let body = '';
    if (S.res) {
      const sh = sheetOf(S.active) || S.res.sheets[0];
      const tabs = S.res.sheets.map(s => { const st = statusOf(s); return `<button class="ghost x15tab ${s.name === sh.name ? 'on' : ''}" data-x15="tab" data-n="${esc(s.name)}" title="${esc(s.name)}">${esc(s.name)} <span class="n">${s.rows.length.toLocaleString('fr-FR')}</span> ${{ ok: '✔', review: '⚠', todo: '✖', skip: '·', empty: '·' }[st]}</button>`; }).join('');
      const recog = S.res.sheets.filter(s => S.plan[s.name] && S.plan[s.name].recognized).length, nc = S.res.sheets.reduce((a, s) => a + (s.metadata.notComputed ? s.metadata.notComputed.count : 0), 0);
      body = `${recog ? `<div class="al ok" id="x19recog"><span class="ai">${ic('check')}</span><div><b>Format reconnu</b> : ${recog} feuille(s) déjà importée(s) auparavant — vos colonnes sont assignées automatiquement. Vérifiez le récapitulatif en bas puis cliquez <b>Synchroniser &amp; Mettre à jour</b>.</div></div>` : ''}${nc ? `<div class="al warn" id="x19nc"><span class="ai">${ic('alert')}</span><div>Certaines formules n’ont pas encore été calculées par Excel (${nc} cellule(s)). Ouvrez votre fichier dans Excel, appuyez sur <b>Ctrl+S</b> pour enregistrer les résultats, puis rechargez-le ici.</div></div>` : ''}
      ${S.res.warnings.length ? `<div class="al warn"><span class="ai">${ic('alert')}</span><div>${S.res.warnings.map(w => esc(w)).join('<br>')}</div></div>` : ''}
      <div class="card"><h2>${ic('file')} ${esc(S.file)} — ${S.res.sheets.length} feuille(s), ${S.res.sheets.reduce((a, s) => a + s.rows.length, 0).toLocaleString('fr-FR')} ligne(s) lues</h2><div class="x15tabs" role="tablist">${tabs}</div></div>
      ${mapCard(sh)}
      <div class="card"><h2>Données de « ${esc(sh.name)} »</h2><div class="acts" style="margin-bottom:8px"><input type="search" id="x15q" placeholder="Rechercher dans cette feuille…" value="${esc(S.q)}" style="max-width:340px"></div><div id="x15tbl">${tableHTML(sh)}</div></div>
      ${recapCard()}`;
    }
    const done = S.last ? `<div class="al ok"><span class="ai">${ic('check')}</span><div>✔ Import terminé : ${S.last}</div></div>` : '';
    el.innerHTML = `<div class="head"><h1>${ic('grid')} Explorateur de fichiers</h1></div>
    <div class="card"><p class="mute" style="margin:0 0 10px">Ouvrez un classeur Excel (<b>toutes les feuilles</b> sont lues), un CSV, un Word ou un PDF : toutes les données s’affichent, puis chaque colonne est assignée à son champ dans LUMINA (budget moyen mensuel, épargne, objectifs, écritures…). Tout reste sur cet appareil.</p>
    <div class="x15drop" id="x15drop"><label class="ghost" style="cursor:pointer;display:inline-flex;gap:6px;align-items:center;padding:8px 14px;border:1px solid var(--line2);border-radius:10px">${ic('upload')} Choisir un fichier<input type="file" data-x15="file" accept=".xlsx,.xls,.xlsm,.xlsb,.ods,.csv,.tsv,.txt,.pdf,.docx" style="display:none"></label><div class="mute small" style="margin-top:6px">ou glissez-déposez ici · .xlsx .xls .ods .csv .docx .pdf</div></div></div>
    ${busy}${err}${done}${body}${historyCard()}`;
  }
  const redraw = () => { if (S.el && S.el.isConnected && view === 'explorateur15') page(S.el); };
  function redrawBusy() { const b = document.getElementById('x15busy'); if (b) b.lastElementChild.textContent = S.busy; }

  /* ---------- événements (délégation, enregistrés une seule fois) ---------- */
  document.addEventListener('change', ev => {
    const e = ev.target, k = e.dataset && e.dataset.x15; if (!k) return;
    if (k === 'file') { if (e.files[0]) readFile15(e.files[0]).finally(() => { e.value = ''; }); return; }
    if (!S.res) return;
    const sh = sheetOf(S.active), p = sh && S.plan[sh.name];
    if (k === 'col') { if (e.value) p.cols[e.dataset.i] = e.value; else delete p.cols[e.dataset.i]; p.review = false; invalidate(); S.fl = null; redraw(); }
    else if (k === 'preset') { const m = P.mapSheet(sh, e.value); S.plan[sh.name] = { auto: {}, preset: m.preset, cols: Object.assign({}, m.cols), note: m.note || (m.preset === 'skip' ? 'ignorée à votre demande' : ''), review: !!m.review, synth: false, year: p.year }; if (e.value !== 'auto' && m.preset === 'skip' && e.value !== 'skip') toast('Colonnes non reconnues pour ce type : assignez-les à la main.'); invalidate(); redraw(); }
    else if (k === 'year') { p.year = parseInt(e.value, 10) || p.year; invalidate(); redraw(); }
    else if (k === 'mode') { S.mode = e.value === 'merge' ? 'merge' : 'update'; redraw(); }
    else if (k === 'autocf') { S.autoCustom = e.checked; applyAuto(); redraw(); }
    else if (k === 'elec') { S.allowElec = e.checked; invalidate(); redraw(); }
    else if (k === 'ov') { const o = S.rowOv[e.dataset.s] = S.rowOv[e.dataset.s] || {}; o[e.dataset.r] = e.value; invalidate(); redraw(); }
  });
  document.addEventListener('input', ev => {
    if (ev.target.id !== 'x15q' || !S.res) return;
    S.q = ev.target.value; S.limit = 200; S.fl = null;
    const sh = sheetOf(S.active), host = document.getElementById('x15tbl'); if (sh && host) host.innerHTML = tableHTML(sh);
  });
  document.addEventListener('scroll', ev => {
    const sc = ev.target; if (!sc || sc.id !== 'x15sc' || !S.res) return;
    if (sc.scrollTop + sc.clientHeight < sc.scrollHeight - 300) return;
    const sh = sheetOf(S.active), idx = S.fl; if (!sh || !idx || S.limit >= idx.length) return;
    const from = S.limit; S.limit += 300;
    document.getElementById('x15tb').insertAdjacentHTML('beforeend', rowsHTML(sh, idx, from, S.limit));
  }, true);
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-x15]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    const k = b.dataset.x15;
    if (k === 'tab') { ev.preventDefault(); S.active = b.dataset.n; S.q = ''; S.limit = 200; S.fl = null; redraw(); }
    else if (k === 'undo') { if (confirm('Annuler cet import ? Les éléments créés seront retirés et les budgets / cibles modifiés seront rétablis.')) { if (P.undoBatch(DB, b.dataset.b)) { save(); refreshAllViews(); toast('↩ Import annulé'); } } }
    else if (k === 'go') doImport();
    else if (k === 'replace') doImport(true);
  });
  document.addEventListener('dragover', ev => { if (view === 'explorateur15' && ev.target.closest && ev.target.closest('#x15drop')) { ev.preventDefault(); ev.target.closest('#x15drop').classList.add('on'); } });
  document.addEventListener('dragleave', ev => { const d = ev.target.closest && ev.target.closest('#x15drop'); if (d) d.classList.remove('on'); });
  document.addEventListener('drop', ev => { const d = ev.target.closest && ev.target.closest('#x15drop'); if (!d) return; ev.preventDefault(); d.classList.remove('on'); if (ev.dataTransfer.files[0]) readFile15(ev.dataTransfer.files[0]); });

  /* ---------- PURGE COMPLÈTE : stockage, mémoire, historique, marqueurs ; puis rafraîchissement de toutes les vues ---------- */
  function purgeUserData(opts) {
    opts = opts || {};
    const B = window.LuminaBackup, before = JSON.stringify(DB);
    const fresh = B.purgeDb(DB);
    if (typeof HIST !== 'undefined') { clearTimeout(HIST.timer); HIST.journal = []; HIST.snap = {}; HIST.batch = null; HIST.mute++; }
    try { B.replaceDb(DB, fresh); save(); } finally { if (typeof HIST !== 'undefined') HIST.mute--; }
    try { if (ME) localStorage.removeItem('lumina.hist.' + ME.id); } catch (e) { /* facultatif */ }
    if (typeof baseline === 'function') baseline();
    if (typeof ccWrite === 'function') ccWrite({ groups: [], cats: [] });
    if (typeof IM !== 'undefined') { IM.last = null; IM.aoa = []; IM.name = ''; IM.off = new Set(); }
    S.last = null; S.rec = null; S.fl = null;
    if (!opts.quiet) refreshAllViews();
    return before;
  }
  window.purgeUserData = purgeUserData;
  /* Rafraîchissement global : invalide les mémos puis redessine la page active (tableau de bord, budget, épargne, saisie, graphiques…) */
  window.refreshAllViews = function () {
    if (typeof DATA_REV !== 'undefined') DATA_REV++;
    try { _tc = null; } catch (e) { /* modules7 absent */ }
    if (typeof updateUndoBtn === 'function') updateUndoBtn();
    document.dispatchEvent(new Event('lumina:refresh'));
    render();
  };

  /* profil d'import mémorisé : colonnes ➜ champs validées par l'utilisateur, retrouvées par signature d'en-têtes (feuille inchangée ou enrichie de lignes) */
  function rememberProfile() {
    const list = (DB.importProfiles = DB.importProfiles || []);
    S.res.sheets.forEach(sh => {
      const p = S.plan[sh.name], sig = P.sheetSignature(sh); if (!p || !sig || !assignedCols(sh.name)) return;
      const prof = { sig, nCols: sh.headers.length, sheet: sh.name, preset: p.preset, cols: Object.assign({}, p.cols), year: p.year, file: S.file, at: new Date().toISOString() };
      const k = list.findIndex(x => x.sig === sig && x.nCols === prof.nCols); if (k >= 0) list[k] = prof; else list.push(prof);
    });
  }
  window.x15Load = function (file) { return readFile15(file); };
  function doImport(replace) {
    if (!S.res) return;
    const rec = compute(), total = rec.cat.length + rec.fields.length + rec.plan.length + rec.tx.length + rec.obj.length + rec.inv.length;
    if (!total) { toast('Rien à importer : assignez au moins une feuille.'); return; }
    const todo = S.res.sheets.filter(sh => statusOf(sh) === 'todo');
    if (todo.length && !confirm('Ces feuilles ne sont PAS assignées et ne seront pas importées :\n\n• ' + todo.map(s => s.name + ' (' + s.rows.length + ' lignes)').join('\n• ') + '\n\nContinuer quand même ?')) return;
    let backup = null;
    if (replace) {
      if (!confirm('REMPLACER TOUTES LES DONNÉES ?\n\nToutes les données de ce compte (écritures, budgets moyens mensuels, épargne, objectifs, investissements, enveloppes, historique des modifications et des imports) seront supprimées, puis « ' + S.file + ' » sera importé.\n\nVotre profil et vos réglages sont conservés. Vous pourrez annuler juste après.')) return;
      backup = purgeUserData({ quiet: true });
    }
    const r = P.applyImport(DB, replace ? compute() : rec, { uid, file: S.file, mode: replace ? 'update' : S.mode });
    rememberProfile(); DB.lastImport = { file: S.file, at: new Date().toISOString(), mode: replace ? 'replace' : S.mode, batch: r.batch };
    save();
    const m = r.summary, upd = m.txUpd + m.invUpd + m.catUpd;
    S.last = `${replace ? 'toutes les données ont été remplacées · ' : ''}${m.cat} catégorie(s) (budget moyen mensuel), ${m.plan} plan(s) mensuel(s), ${m.tx} écriture(s) ajoutée(s)${m.txUpd ? `, ${m.txUpd} écriture(s) mise(s) à jour` : ''}${m.txDup ? ` (${m.txDup} inchangée(s)/doublon(s) ignoré(s))` : ''}, ${m.obj} objectif(s), ${m.inv} investissement(s)${m.invUpd ? ` (${m.invUpd} mis à jour)` : ''}${m.catUpd ? `, ${m.catUpd} catégorie(s) reclassée(s)` : ''}.`;
    S.res = null; S.rec = null; S.fl = null;
    refreshAllViews();
    toast(replace ? '✔ Données remplacées' : (upd ? '✔ Import terminé — ' + upd + ' élément(s) mis à jour' : '✔ Import terminé'), () => {
      if (replace) { window.LuminaBackup.replaceDb(DB, JSON.parse(backup)); } else P.undoBatch(DB, r.batch);
      save(); S.last = null; refreshAllViews();
    }, replace ? '↩ Annuler le remplacement' : '↩ Annuler cet import');
  }

  PAGES.explorateur15 = page;
  { const i = NAV.findIndex(n => n[0] === 'importer'); NAV.splice(i < 0 ? NAV.length : i + 1, 0, ['explorateur15', 'grid', 'Explorateur de fichiers']); }
})();
