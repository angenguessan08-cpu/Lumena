'use strict';
/* Génère un classeur de test multi-onglets qui imite la base Excel de l'utilisateur :
   titres + filtres au-dessus des en-têtes, formules AVEC valeur en cache, formule SANS cache,
   plage déclarée (!ref) volontairement trop courte, onglets avec emoji, 1 500 écritures (pas de troncature). */
const path = require('path');
const XLSX = require(path.join(__dirname, '..', 'docs', 'vendor', 'xlsx.full.min.js'));

const MOIS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
const N_SAISIE = 1500;

function sheetFromRows(rows) {
  const ws = {}; let maxC = 0;
  rows.forEach((row, r) => row.forEach((v, c) => {
    if (v === undefined || v === null || v === '') return;
    const addr = XLSX.utils.encode_cell({ r, c });
    if (v && typeof v === 'object' && !(v instanceof Date)) ws[addr] = v;                 /* cellule explicite {t,v,f} */
    else if (v instanceof Date) ws[addr] = { t: 'd', v };
    else if (typeof v === 'number') ws[addr] = { t: 'n', v };
    else ws[addr] = { t: 's', v: String(v) };
    if (c > maxC) maxC = c;
  }));
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: maxC } });
  return ws;
}
const F = (f, v) => ({ t: 'n', f, v });   /* formule + valeur en cache */

function build() {
  const wb = XLSX.utils.book_new();

  /* 1. Dashboard : uniquement des formules (synthèse) */
  XLSX.utils.book_append_sheet(wb, sheetFromRows([
    ['Tableau de bord 2025'], [],
    ['Indicateur', 'Valeur'],
    ['Total revenus', F("SUMIFS(Saisie!E:E,Saisie!B:B,\"Revenu\")", 4500000)],
    ['Total dépenses', F("SUMIFS(Saisie!E:E,Saisie!B:B,\"Dépense\")", 2100000)]
  ]), '🏠 Dashboard');

  /* 2. Budget : titres lignes 1-3, filtre ligne 5, en-tête ligne 9, Prévu (moy.) = formule AVERAGE avec cache */
  const bud = [
    ['BUDGET ANNUEL 2025 — LUMINA'], ['Mois de référence : toute l’année'], [],
    ['Filtre :', 'Tous'], [], [], [], [],
    ['Catégorie', 'Nature', ...MOIS, 'Prévu (moy.)', 'Total annuel']
  ];
  const cats = [
    ['Salaire', 'Revenu', 400000], ['Loyer', 'Dépense Fixe', 120000], ['Alimentation', 'Dépense Variable', 80000],
    ['Épargne de précaution', 'Épargne', 50000], ['Investissement bourse', 'Épargne', 30000], ['Projets & Enveloppes', 'Dépense Occasionnelle', 25000]
  ];
  cats.forEach(([n, nat, v], i) => {
    const r = 10 + i;
    bud.push([n, nat, ...MOIS.map(() => v), F(`AVERAGE(C${r}:N${r})`, v), F(`SUM(C${r}:N${r})`, v * 12)]);
  });
  bud.push(['Total', '', ...MOIS.map(() => 705000), F('AVERAGE(C16:N16)', 705000), '']);
  XLSX.utils.book_append_sheet(wb, sheetFromRows(bud), 'Budget');

  /* 3. Budget N+1 : année 2026 dans le titre, valeurs différentes */
  const n1 = [['BUDGET N+1 — 2026'], [], ['Catégorie', 'Nature', ...MOIS, 'Prévu (moy.)']];
  [['Salaire', 'Revenu', 420000], ['Loyer', 'Dépense Fixe', 125000], ['Épargne de précaution', 'Épargne', 60000]].forEach(([n, nat, v], i) =>
    n1.push([n, nat, ...MOIS.map(() => v), F(`AVERAGE(C${4 + i}:N${4 + i})`, v)]));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(n1), 'Budget N+1');

  /* 4. Plan pluriannuel : mois + moyenne, année dans le titre */
  XLSX.utils.book_append_sheet(wb, sheetFromRows([
    ['PLAN PLURIANNUEL 2027'], [], ['Catégorie', ...MOIS],
    ['Épargne de précaution', ...MOIS.map(() => 70000)], ['Investissement bourse', ...MOIS.map((_, i) => 20000 + i * 1000)]
  ]), 'Plan pluriannuel');

  /* 5. Saisie : en-tête ligne 4, 1 500 écritures, dates réelles + montants ; plage !ref volontairement fausse */
  const sa = [['SAISIE DES ÉCRITURES'], ['Année : 2025'], [], ['Date', 'Type', 'Catégorie', 'Libellé', 'Montant', 'Statut']];
  for (let i = 0; i < N_SAISIE; i++) {
    const d = new Date(2025, i % 12, 1 + (i % 28), 12);
    const k = i % 5;
    sa.push([d, ['Revenu', 'Dépense Fixe', 'Dépense Variable', 'Épargne', 'Dépense Variable'][k], ['Salaire', 'Loyer', 'Alimentation', 'Épargne de précaution', 'Alimentation'][k], 'Opération ' + i, 1000 + i, '✅ Payé']);
  }
  sa.push(['Total', '', '', '', F('SUM(E5:E1504)', 0)]);
  XLSX.utils.book_append_sheet(wb, sheetFromRows(sa), 'Saisie');   /* sa plage déclarée est faussée dans buildBuffer() */

  /* 6. Épargne : objectifs (Objectif / Cible / Réalisé) ; une formule SANS valeur en cache */
  XLSX.utils.book_append_sheet(wb, sheetFromRows([
    ['ÉPARGNE & OBJECTIFS'], [],
    ['Objectif', 'Cible', 'Réalisé'],
    ['Fonds d’urgence', 1800000, F('SUM(Saisie!E5:E10)', 300000)],
    ['Projet terrain', 5000000, { t: 'n', f: 'B5*0.1' }],        /* pas de cache : « non calculée » */
    ['Bourse Enfant', 1200000, 150000]
  ]), 'Épargne');

  /* 7. Catégories : budget moyen mensuel par catégorie (colonne « Budget cible ») */
  XLSX.utils.book_append_sheet(wb, sheetFromRows([
    ['Catégorie', 'Type', 'Groupe', 'Budget cible'],
    ['Santé', 'Dépense Variable', 'Besoins', 35000], ['Transport', 'Dépense Variable', 'Besoins', 45000]
  ]), '📂 Catégories');

  return wb;
}

/* Le classeur est écrit correctement, puis la plage <dimension> de « Saisie » (feuille 5) est faussée dans le XML :
   le parseur doit quand même relire les 1 500 lignes (cas réel : fichiers d'export mal formés). */
async function buildBuffer() {
  const { zipWrite, zipRead } = require('./zip-util');
  const files = await zipRead(XLSX.write(build(), { type: 'buffer', bookType: 'xlsx', cellDates: true }));
  const k = 'xl/worksheets/sheet5.xml';
  files[k] = Buffer.from(files[k].toString('utf8').replace(/<dimension ref="[^"]*"\/>/, '<dimension ref="A1:B3"/>'), 'utf8');
  return zipWrite(files);
}

module.exports = { build, buildBuffer, N_SAISIE, XLSX, sheetFromRows, F, MOIS };

if (require.main === module) {
  const out = process.argv[2] || path.join(__dirname, 'classeur-test.xlsx');
  buildBuffer().then(b => { require('fs').writeFileSync(out, b); console.log('Classeur écrit :', out); });
}
