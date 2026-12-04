/* =====================================================================
   LUMINA — contenu du mode d'emploi, de la visite guidée et des infobulles (FR / EN)
   Données statiques (aucune donnée utilisateur) : le HTML ci-dessous est de confiance. Les autres langues de l'application
   (es, pt) affichent la version anglaise. Chaque entrée DOIT avoir fr ET en (vérifié par tests/help.test.js).
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LuminaHelp = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const sections = [
    {
      id: 'quickstart', icon: 'home',
      title: { fr: 'Prise en main rapide (5 étapes)', en: 'Quick start (5 steps)' },
      body: {
        fr: `<ol>
<li><b>Créer votre profil.</b> Le premier compte créé est l’<b>Administrateur</b>. L’assistant de premier lancement vous guide (mode 100 % local, sauvegarde, bac à sable facultatif).</li>
<li><b>Paramétrer vos budgets moyens mensuels.</b> Pôle <b>Budget &amp; Transactions</b> ➜ onglet <b>Catégories</b> : pour chaque catégorie, renseignez « Budget cible mensuel » = le montant <b>moyen par mois</b> (jamais un total annuel). Ou importez votre classeur Excel (voir la section suivante).</li>
<li><b>Saisir au quotidien.</b> Bouton <b>Ajout rapide</b> (en haut) ou onglet <b>Saisies &amp; Historique</b> : date, type, catégorie, libellé, montant, statut (Payé, En attente…).</li>
<li><b>Suivre votre épargne.</b> Pôle <b>Épargne, Bourse &amp; Projets</b> ➜ <b>Épargne &amp; Objectifs</b> : créez un objectif avec sa cible ; les écritures de type « Épargne » (ou liées à la catégorie / au mot-clé) font avancer la jauge. Gardez l’épargne dans sa propre catégorie pour la séparer de vos dépenses.</li>
<li><b>Sauvegarder.</b> Pôle <b>Import &amp; Données</b> ➜ <b>Sauvegarde &amp; Export</b> : exportez régulièrement une sauvegarde chiffrée. Vos données ne sont que sur cet appareil.</li></ol>`,
        en: `<ol>
<li><b>Create your profile.</b> The first account created is the <b>Administrator</b>. The first-run wizard guides you (100% local mode, backup, optional sandbox).</li>
<li><b>Set your average monthly budgets.</b> <b>Budget &amp; Transactions</b> ➜ <b>Categories</b> tab: for each category enter “Monthly target budget” = the <b>average amount per month</b> (never an annual total). Or import your Excel workbook (see next section).</li>
<li><b>Enter daily.</b> <b>Quick add</b> button (top) or the <b>Entries &amp; history</b> tab: date, type, category, label, amount, status (Paid, Pending…).</li>
<li><b>Track your savings.</b> <b>Savings, Stocks &amp; Projects</b> ➜ <b>Savings &amp; goals</b>: create a goal with its target; entries of type “Savings” (or linked by category / keyword) move the gauge. Keep savings in their own category to separate them from spending.</li>
<li><b>Back up.</b> <b>Import &amp; Data</b> ➜ <b>Backup &amp; export</b>: export an encrypted backup regularly. Your data lives only on this device.</li></ol>`
      }
    },
    {
      id: 'import', icon: 'grid',
      title: { fr: 'Importer un fichier Excel multi-onglets', en: 'Import a multi-sheet Excel file' },
      body: {
        fr: `<ol>
<li>Ouvrez <b>Explorateur de fichiers</b> puis choisissez (ou glissez) votre classeur : <b>toutes les feuilles</b> sont lues, y compris celles avec emoji (🏠 Dashboard, 📊 Budget, 📅 Budget N+1, 🚀 Plan…, 📝 Saisie, ⚙ Catégories).</li>
<li><b>Vérifiez chaque onglet</b> : cliquez sur les onglets en haut ; le tableau défile sans limite (en-têtes figés, recherche). Les titres au-dessus de l’en-tête et les formules non calculées sont signalés.</li>
<li><b>Validez le mapping</b> : chaque colonne est associée à un champ (modifiable par liste déroulante). « Prévu (moy.) » ➜ <b>Budget moyen mensuel</b>. Les feuilles « N+1 » / plan alimentent le <b>plan mensuel de leur année</b> sans toucher au budget actuel.</li>
<li>Dans le <b>récapitulatif</b>, contrôlez les lignes <b>Épargne</b>, <b>Bourse Enfant</b> et les <b>5 Projets &amp; Enveloppes</b> (Achat Véhicule, Frais Usage Véhicule, Dotation &amp; Régul. Terrain, Mise en Valeur Terrain, Réserve Imprévu) ; réassignez chaque ligne si besoin (catégorie, objectif, investissement, ignorer).</li>
<li>Les feuilles <b>non assignées</b> sont listées en rouge. Cliquez <b>Importer</b> : les doublons sont ignorés et l’import est <b>annulable</b>.</li></ol>
<p><b>Règle :</b> aucune ligne de dépense d’électricité / courant n’est importée (cochez « Autoriser les lignes d’électricité » dans le récapitulatif pour l’inclure).</p>
<h4>Mettre à jour vos données en 30 secondes</h4><ol><li>Modifiez votre fichier dans Excel et enregistrez-le (<b>Ctrl+S</b>, pour que les formules soient calculées).</li><li>Dans LUMINA, cliquez <b>🔄 Recharger / Mettre à jour</b> (barre « Dernier import », sous le menu) et choisissez le fichier.</li><li>Vos colonnes sont reconnues toutes seules (« Format reconnu »). Cliquez <b>Synchroniser &amp; Mettre à jour</b> : les montants changés, les nouvelles lignes et les nouvelles catégories sont pris en compte, vos saisies faites dans l’application sont conservées.</li><li>Pour repartir à zéro avec le fichier, choisissez <b>Remplacer intégralement par ce fichier</b>.</li></ol><p>Pas de fichier ? Sur l’écran d’accueil, choisissez <b>Modèle Excel prêt à l’emploi</b> (téléchargement) ou <b>Commencer vierge</b>.</p>
<h4>Préparer et importer n’importe quel fichier</h4><ul><li>Excel (plusieurs onglets), CSV, Word ou PDF : vos propres colonnes et catégories sont acceptées ; l’en-tête peut être décalé (lignes 4 à 15) et les formules sont lues avec leur valeur calculée (<b>#VALUE!</b>, <b>#N/A</b>, <b>#REF!</b> = 0, la ligne n’est pas bloquée).</li><li>Une <b>liste de catégories / enveloppes / projets</b> est créée même sans écriture (réalisé 0), avec son <b>budget moyen mensuel</b> (« Prévu (moy.) », « Prévu Mensuel », « Moyenne Mensuelle », « Budget cible mensuel ») : jamais un plafond annuel, jamais divisé par 12.</li><li>Une colonne inconnue (Mode de paiement, Compte bancaire, Bénéficiaire, N° de reçu…) devient un <b>champ personnalisé</b> (option cochée par défaut, ou choix « Nouveau champ personnalisé » par colonne). Retrouvez-les dans <b>Import &amp; Données ➜ Champs personnalisés</b>, où <b>+ Ajouter un champ</b> permet aussi d’en créer à la main.</li><li><b>Fusionner / Mettre à jour</b> met tout à jour d’un coup (budgets, écritures, enveloppes, champs) et rafraîchit toutes les vues ; <b>Remplacer toutes les données</b> repart d’une base vide.</li></ul>`,
        en: `<ol>
<li>Open <b>File explorer</b> then choose (or drop) your workbook: <b>all sheets</b> are read, including emoji-named ones (🏠 Dashboard, 📊 Budget, 📅 Budget N+1, 🚀 Plan…, 📝 Entries, ⚙ Categories).</li>
<li><b>Check each sheet</b>: click the tabs at the top; the table scrolls without limit (sticky headers, search). Titles above the header and uncomputed formulas are flagged.</li>
<li><b>Confirm the mapping</b>: each column is linked to a field (editable via dropdown). “Planned (avg.)” ➜ <b>Average monthly budget</b>. “N+1” / plan sheets feed <b>that year’s monthly plan</b> without touching the current budget.</li>
<li>In the <b>summary</b>, review the <b>Savings</b>, <b>Child scholarship</b> and the <b>5 Projects &amp; Envelopes</b> rows (Vehicle Purchase, Vehicle Running Costs, Land Provision &amp; Adjustment, Land Development, Contingency Reserve); reassign any row if needed (category, goal, investment, ignore).</li>
<li><b>Unassigned</b> sheets are listed in red. Click <b>Import</b>: duplicates are skipped and the import can be <b>undone</b>.</li></ol>
<p><b>Rule:</b> no electricity / utility-power expense line is imported (tick “Allow electricity lines” in the summary to include it).</p>
<h4>Update your data in 30 seconds</h4><ol><li>Edit your file in Excel and save it (<b>Ctrl+S</b>, so formulas are calculated).</li><li>In LUMINA click <b>🔄 Reload / Update</b> (the “Last import” bar under the menu) and pick the file.</li><li>Your columns are recognised automatically (“Format recognised”). Click <b>Synchronise &amp; Update</b>: changed amounts, new lines and new categories are applied, entries you typed in the app are kept.</li><li>To start over with the file, choose <b>Replace everything with this file</b>.</li></ol><p>No file? On the welcome screen pick <b>Ready-made Excel template</b> (download) or <b>Start blank</b>.</p>
<h4>Prepare and import any file</h4><ul><li>Excel (several sheets), CSV, Word or PDF: your own columns and categories are accepted; the header may be offset (rows 4 to 15) and formulas are read with their computed value (<b>#VALUE!</b>, <b>#N/A</b>, <b>#REF!</b> = 0, the row is not blocked).</li><li>A <b>list of categories / envelopes / projects</b> is created even without entries (actual 0) with its <b>average monthly budget</b>: never an annual cap, never divided by 12.</li><li>An unknown column (payment method, bank account, beneficiary, receipt no…) becomes a <b>custom field</b> (checked by default, or pick “New custom field” per column). Find them under <b>Import &amp; Data ➜ Custom fields</b>, where <b>+ Add a field</b> creates more by hand.</li><li><b>Merge / Update</b> refreshes everything at once; <b>Replace all data</b> starts from an empty base.</li></ul>`
      }
    },
    {
      id: 'rules', icon: 'target',
      title: { fr: 'Règles de pilotage budgétaire', en: 'Budget steering rules' },
      body: {
        fr: `<ul>
<li><b>Budgets moyens mensuels uniquement.</b> Il n’y a pas de budget cible annuel : chaque catégorie porte un montant moyen par mois. Le plan mensuel d’une année future (Budget N+1) est enregistré à part.</li>
<li><b>Séparation des postes.</b> Revenus, Dépenses fixes, Dépenses variables, <b>Épargne &amp; Investissement Bourse</b>, et le groupe <b>Projets &amp; Enveloppes</b> restent distincts dans le budget.</li>
<li><b>Les 5 enveloppes projets</b> : Achat Véhicule, Frais Usage Véhicule, Dotation &amp; Régul. Terrain, Mise en Valeur Terrain, Réserve Imprévu. L’import les reconnaît par leur nom et les range dans le groupe « Projets &amp; Enveloppes ».</li>
<li><b>Réserve Imprévu &amp; enveloppes « sanctuarisées ».</b> C’est une discipline de pilotage : alimentez-les en priorité et ne les utilisez que pour leur objet. LUMINA les isole dans un groupe dédié ; il ne bloque pas techniquement les dépenses.</li>
<li><b>Échéances de prêts.</b> Enregistrez chaque échéance (catégorie « Remboursements prêt ») avec le statut « En attente » : elle apparaît dans les <b>Alertes</b> (cloche) et passe en retard après sa date. Marquez-la « Payé » à règlement.</li></ul>`,
        en: `<ul>
<li><b>Average monthly budgets only.</b> There is no annual target budget: each category carries an average amount per month. A future year’s monthly plan (Budget N+1) is stored separately.</li>
<li><b>Separate lines.</b> Income, Fixed expenses, Variable expenses, <b>Savings &amp; Stock investment</b>, and the <b>Projects &amp; Envelopes</b> group stay distinct in the budget.</li>
<li><b>The 5 project envelopes</b>: Vehicle Purchase, Vehicle Running Costs, Land Provision &amp; Adjustment, Land Development, Contingency Reserve. The import recognises them by name and files them under “Projects &amp; Envelopes”.</li>
<li><b>Contingency reserve &amp; “ring-fenced” envelopes.</b> This is a steering discipline: fund them first and use them only for their purpose. LUMINA isolates them in a dedicated group; it does not technically block spending.</li>
<li><b>Loan due dates.</b> Record each instalment (category “Loan repayments”) with status “Pending”: it shows in <b>Alerts</b> (bell) and turns late after its date. Mark it “Paid” when settled.</li></ul>`
      }
    },
    {
      id: 'sandbox', icon: 'flask',
      title: { fr: 'Bac à sable Mobile Money & validation KYC', en: 'Mobile Money sandbox & KYC review' },
      body: {
        fr: `<p><b>⚠ Simulation pédagogique :</b> aucun vrai flux d’argent, aucune vérification d’identité réelle, aucune valeur réglementaire (ni BCEAO, ni MiCA). N’utilisez jamais une vraie pièce d’identité.</p>
<ol>
<li><b>Créez le profil Relecteur Conformité</b> (assistant de premier lancement, ou menu du compte (en haut à droite) ➜ <b>Bac à sable KYC</b>).</li>
<li>Connecté en <b>Administrateur / Utilisateur</b> : déposez un dossier <b>KYC niveau 1</b> (données fictives).</li>
<li>Cliquez <b>Basculer vers ce profil</b> (le mot de passe du relecteur est demandé) : le <b>Relecteur</b> approuve ou rejette (motif obligatoire au rejet). Il ne peut pas valider son propre dossier ; un administrateur ne peut pas valider.</li>
<li>Rebasculez vers votre profil : après approbation, simulez des <b>dépôts / retraits FCFA ↔ Mobile Money</b> (Orange Money, MTN MoMo, Moov Money, Wave) dans les plafonds fictifs. Un numéro finissant par <b>0000</b> simule un refus opérateur.</li>
<li>Le <b>journal d’audit</b> est chaîné par empreinte : toute altération est détectée.</li></ol>`,
        en: `<p><b>⚠ Educational simulation:</b> no real money flow, no real identity check, no regulatory value (neither BCEAO nor MiCA). Never use a real ID document.</p>
<ol>
<li><b>Create the Compliance reviewer profile</b> (first-run wizard, or account menu (top right) ➜ <b>KYC sandbox</b>).</li>
<li>Signed in as <b>Administrator / User</b>: submit a <b>level 1 KYC</b> file (fictitious data).</li>
<li>Click <b>Switch to this profile</b> (the reviewer’s password is requested): the <b>Reviewer</b> approves or rejects (reason required to reject). They cannot review their own file; an administrator cannot review.</li>
<li>Switch back to your profile: once approved, simulate <b>FCFA ↔ Mobile Money deposits / withdrawals</b> (Orange Money, MTN MoMo, Moov Money, Wave) within the fictitious limits. A number ending in <b>0000</b> simulates an operator refusal.</li>
<li>The <b>audit log</b> is hash-chained: any tampering is detected.</li></ol>`
      }
    },
    {
      id: 'backup', icon: 'shield',
      title: { fr: 'Sauvegarde, sécurité & hors-ligne', en: 'Backup, security & offline' },
      body: {
        fr: `<ul>
<li><b>Hors-ligne.</b> Une fois chargée, LUMINA fonctionne sans Internet (installez-la : menu du navigateur ➜ « Installer l’application »). Seules l’IA et la météo ont besoin du réseau, et seulement si vous les utilisez.</li>
<li><b>Sauvegarde chiffrée.</b> Pôle <b>Import &amp; Données</b> ➜ <b>Sauvegarde &amp; Export</b> : fichier JSON chiffré (AES-256-GCM) protégé par un mot de passe que vous choisissez. <b>Mot de passe perdu = sauvegarde irrécupérable.</b></li>
<li><b>Restauration.</b> Choisissez le fichier et saisissez son mot de passe ; le profil actuel est remplacé et un bouton ↩ permet d’annuler.</li>
<li><b>Export Excel.</b> Pratique pour relire ou partager vos finances, relisible dans l’Explorateur ; ce n’est pas une sauvegarde complète.</li>
<li><b>Données volumineuses.</b> Au-delà de ~5 Mo, LUMINA bascule seule sur IndexedDB, sans perte.</li>
<li><b>Protection.</b> Mots de passe hachés (PBKDF2), blocage après 5 échecs, clé API jamais exportée. Les données restent dans le navigateur de l’appareil : verrouillez votre session et votre appareil.</li></ul>`,
        en: `<ul>
<li><b>Offline.</b> Once loaded, LUMINA works without Internet (install it: browser menu ➜ “Install app”). Only AI and weather need the network, and only when you use them.</li>
<li><b>Encrypted backup.</b> <b>Backup &amp; restore</b> menu: an encrypted JSON file (AES-256-GCM) protected by a password you choose. <b>Lost password = unrecoverable backup.</b></li>
<li><b>Restore.</b> Pick the file and enter its password; the current profile is replaced and a ↩ button lets you undo.</li>
<li><b>Excel export.</b> Handy to review or share your finances, re-readable in the Explorer; it is not a full backup.</li>
<li><b>Large data.</b> Beyond ~5 MB, LUMINA switches to IndexedDB on its own, without loss.</li>
<li><b>Protection.</b> Hashed passwords (PBKDF2), lockout after 5 failures, API key never exported. Data stays in the device’s browser: lock your session and your device.</li></ul>`
      }
    }
  ];

  const tips = {
    import: { fr: 'Choisissez un classeur : toutes les feuilles sont lues. Vérifiez chaque onglet, ajustez le mapping colonne ➜ champ, contrôlez Épargne / Enveloppes, puis importez (annulable).', en: 'Pick a workbook: all sheets are read. Check each tab, adjust the column ➜ field mapping, review Savings / Envelopes, then import (undoable).' },
    budgetmoyen: { fr: 'Montant MOYEN par mois de la catégorie (ex. « Prévu (moy.) »), jamais un total annuel à diviser ou multiplier.', en: 'AVERAGE amount per month for the category (e.g. “Planned (avg.)”), never an annual total to divide or multiply.' },
    kyc: { fr: 'Simulation : le relecteur approuve (ou rejette avec motif) le dossier niveau 1 ; il ne peut pas valider le sien. Après approbation, dépôts / retraits fictifs possibles.', en: 'Simulation: the reviewer approves (or rejects with a reason) the level 1 file; they cannot review their own. After approval, fictitious deposits / withdrawals are possible.' },
    backup: { fr: 'Le JSON chiffré est la sauvegarde complète. Choisissez un mot de passe que vous retiendrez : sans lui, impossible de restaurer.', en: 'The encrypted JSON is the full backup. Choose a password you will remember: without it, restoring is impossible.' }
  };

  const tour = [
    { sel: '#nav', title: { fr: 'Menu principal', en: 'Main menu' }, text: { fr: '5 pôles : Tableau de bord, Budget & Transactions, Épargne Bourse & Projets, Import & Données, Aide. Chaque pôle a ses onglets en haut de page ; les outils optionnels sont dans « Espace Organisation » (replié).', en: 'All modules: finances, budget, savings, projects… The “File explorer”, “Backup” and “User guide” pages are here too.' } },
    { sel: '#topadd', title: { fr: 'Ajout rapide', en: 'Quick add' }, text: { fr: 'Saisissez une écriture en quelques secondes, depuis n’importe quelle page.', en: 'Enter an entry in seconds, from any page.' } },
    { sel: '[data-go="dash"]', title: { fr: 'Tableau de bord', en: 'Dashboard' }, text: { fr: 'Votre situation du mois : revenus, dépenses, épargne, budgets et alertes.', en: 'Your month at a glance: income, spending, savings, budgets and alerts.' } },
    { sel: '[data-go="explorateur15"]', title: { fr: 'Import & Données', en: 'Import & Data' }, text: { fr: 'Importez un classeur Excel multi-onglets, vérifiez chaque feuille et assignez les colonnes (budgets moyens mensuels, épargne, enveloppes).', en: 'Import a multi-sheet Excel workbook, check each sheet and assign the columns (average monthly budgets, savings, envelopes).' } },
    { sel: '[data-go="objectifs"]', title: { fr: 'Épargne, Bourse & Projets', en: 'Savings, Stocks & Projects' }, text: { fr: 'Objectifs d’épargne, bourse et dividendes, et les 5 projets & enveloppes. Raccourcis : N saisir, I importer, E épargne.', en: 'Savings goals, stocks and dividends, and the 5 projects & envelopes. Shortcuts: N add, I import, E savings.' } },
    { sel: '#help', title: { fr: 'Aide', en: 'Help' }, text: { fr: 'Retrouvez ici le mode d’emploi et relancez cette visite à tout moment.', en: 'Find the user guide here and replay this tour at any time.' } }
  ];

  return { sections, tips, tour };
});
