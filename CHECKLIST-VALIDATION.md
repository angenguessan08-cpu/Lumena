# Checklist de validation — LUMINA (PWA installée sur Windows)

> **Périmètre.** Le dépôt ne contient **ni `desktop/`, ni Electron, ni PGlite, ni binaire** `LUMENA-Setup-0.1.0.exe` / `LUMENA-portable-0.1.0.exe`.
> Cette checklist valide donc la **PWA installée** (Edge / Chrome sous Windows), qui est le seul livrable existant.
> La section 6 donne le gabarit à appliquer aux `.exe` le jour où le volet bureau existera.

Durée : ~25 min. Cochez chaque case ; une case non cochée = anomalie à noter.

## 0. Automatique (≈ 1 min)
```
npm i --no-save jsdom      # une seule fois (tests d'intégration de l'interface)
node --test                # attendu : « pass 86, fail 0, skipped 0 »
```
- [ ] 0 échec. (Sans jsdom : 74 réussis, 12 sautés — acceptable, mais lancez-le avec jsdom avant une livraison.)

## 1. Serveur local sécurisé (≈ 2 min)
```
node tools/serve.js 8080
```
- [ ] `http://localhost:8080` charge l'application.
- [ ] `curl -i -H "Host: evil.example.com" http://127.0.0.1:8080/` → **421** (anti DNS-rebinding).
- [ ] `curl -i http://127.0.0.1:8080/` → en-têtes `Content-Security-Policy` (avec `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`.
- [ ] Console du navigateur (F12) : **aucune violation CSP** ni erreur rouge au chargement et pendant tout le parcours ci-dessous.

## 2. Installation et hors-ligne (≈ 5 min)
- [ ] Edge/Chrome : icône d'installation dans la barre d'adresse → **Installer**. L'appli s'ouvre dans sa propre fenêtre.
- [ ] F12 ➜ Application ➜ Service Workers : version de cache **`lumina-v49`** active ; ➜ Cache Storage : présence de `modules15/16/17/18/19.js`, `import-parser.js`, `vendor/pdfjs/pdf.worker.min.js`.
- [ ] Couper le réseau (F12 ➜ Network ➜ Offline) puis recharger : l'appli démarre et fonctionne (saisie, navigation, Mode d'emploi, Explorateur).
- [ ] Après une mise à jour (changer `VERSION` dans `service-worker.js`, recharger deux fois) : un message **« Nouvelle version de LUMINA installée — Recharger »** apparaît.

## 3. Premier lancement, rôles et visite (≈ 5 min)
Partir d'un profil vierge (F12 ➜ Application ➜ Clear site data).
- [ ] Création du premier compte → il est **Administrateur**.
- [ ] L'assistant de premier lancement s'ouvre (après l'assistant « Bienvenue » historique, jamais en même temps) ; étape 2 : créer **Relecteur Conformité**.
- [ ] La visite guidée met en surbrillance : menu, Ajout rapide, Tableau de bord, Explorateur de fichiers, Objectifs d'épargne, bouton **?** ; `Échap` la ferme ; elle ne se relance pas seule.
- [ ] Bouton **?** (en haut) ➜ menu : Mode d'emploi, Relancer la visite, Assistant. Toutes les infobulles (`title`) de la barre supérieure s'affichent au survol.
- [ ] Mode d'emploi : 5 sections repliables ; la recherche « KYC » ne laisse que les sections concernées ; changer la langue en English ➜ contenu anglais.

## 4. Import Excel (≈ 6 min) — avec **votre vrai** `BUDGET_MENSUEL_2027_2041_COMPLET.xlsx`
- [ ] Explorateur de fichiers : **tous** les onglets apparaissent (🏠 Dashboard, 📊 Budget, 📅 Budget N+1 (Comparatif), 🚀 Plan 2027-2035 (Korhogo), 📝 Saisie, ⚙ Catégories) avec leur nombre de lignes ; comparer au nombre de lignes dans Excel.
- [ ] Faire défiler 📝 Saisie jusqu'à la **dernière ligne** ; la recherche retrouve une ligne connue.
- [ ] 📊 Budget : « Prévu (moy.) » est assigné à **Catégorie · Budget moyen mensuel** ; les montants affichés = ceux d'Excel (**pas divisés par 12**).
- [ ] Récapitulatif : lignes **Épargne**, **Investissement bourse**, **Bourse Enfant** et les **5 enveloppes** (Achat Véhicule, Frais Usage Véhicule, Dotation & Régul. Terrain, Mise en Valeur Terrain, Réserve Imprévu) surlignées et réassignables.
- [ ] Aucune ligne d'**électricité** importée (elles figurent dans « Lignes non importées »).
- [ ] 📅 Budget N+1 (Comparatif) et 🚀 Plan 2027-2035 : listés **non assignés** (rouge) — à assigner à la main ; le budget actuel n'est **pas** modifié.
- [ ] Importer ➜ Catégories : les 5 enveloppes sont dans le groupe **Projets & Enveloppes**. Réimporter le même fichier : 0 doublon. **Annuler** : retour à l'état initial.
- [ ] Une formule sans valeur calculée est signalée « non calculée » (ouvrir/enregistrer le fichier dans Excel puis recharger la corrige).

### 3 bis. Navigation en 5 pôles
- [ ] Menu latéral : exactement 5 entrées (Tableau de bord · Budget & Transactions · Épargne, Bourse & Projets · Import & Données · Aide) + « 🧰 Espace Organisation (Optionnel) » **fermé** ; chaque pôle affiche ses onglets en haut de page.
- [ ] Réglages ➜ interrupteurs de l'Espace Organisation : masquer Contacts le retire du menu sans perdre les contacts ; le réactiver les retrouve.
- [ ] Boutons du haut « Importer Excel » et « Épargne & Bourse » ; raccourcis **N**, **I**, **E** (sans effet pendant une saisie dans un champ).
- [ ] Téléphone (ou fenêtre ≤ 760 px) : barre basse à 5 icônes, le menu latéral disparaît ; menu du compte (en haut à droite) ➜ Réglages, Bac à sable, Administration, rubriques optionnelles.

### 4 ter. Bourse & dividendes
- [ ] Explorateur : « 🏦 Épargne » apparaît en plusieurs onglets (« › tableau 2 », « › tableau 3 ») ; le premier assigné à **Objectifs d'épargne** (Bourse Enfant 1 500 000 ; Épargne de précaution ; Épargne de projet).
- [ ] Récapitulatif : tuile **Bourse & Dividendes** (dividendes · flux · budgets · objectifs) ; les dividendes CIE et SODECI y sont comptés (pas écartés comme « électricité »).
- [ ] Après import : Catégories ➜ **Dividendes** (Revenus) et **Investissement bourse** (Investissement Bourse) ; Objectifs ➜ Bourse Enfant avec « Épargné à ce jour (fichier importé) ».
- [ ] Feuil1 : les cellules #VALUE! sont lues comme 0 (avertissement ℹ en haut de l'Explorateur) ; aucune ligne Bourse / DIVIDENTE perdue.

### 4 bis. Réimport après modification du fichier Excel
- [ ] Modifier dans Excel : un budget « Prévu (moy.) », un montant de Saisie, une ligne Épargne et une enveloppe ; enregistrer (Excel recalcule les formules à l'enregistrement).
- [ ] Explorateur ➜ réimporter en **Fusionner / Mettre à jour** : le message indique « N mis à jour » ; Catégories, Finances, Investissements et Tableau de bord affichent les nouveaux montants **sans recharger la page** ; aucune ligne en double.
- [ ] Réimporter via **Remplacer toutes les données par ce fichier (Purge + Import)** : confirmation explicite ; tout est remplacé ; « ↩ Annuler le remplacement » rétablit l'état précédent.
- [ ] Réglages ➜ « Effacer les données de mon compte » : plus aucune valeur nulle part ; Historique vide ; « Annuler la dernière action » (Ctrl+Z) ne ressuscite rien ; après rechargement de la page, rien n'est réinjecté.
- [ ] F12 ➜ Application ➜ Local Storage : seules les clés `lumina.data.<id>` (profil + marqueurs) restent pour le compte ; `lumina.hist.<id>` a disparu.

## 5. Bac à sable, sauvegarde, volume (≈ 6 min)
- [ ] Bac à sable KYC (bandeau **SIMULATION** visible). Admin : déposer un dossier fictif ➜ statut « en attente » ; l'Admin n'a **aucun** bouton d'approbation.
- [ ] **Basculer vers** le Relecteur (mot de passe demandé) ➜ approuver. Le relecteur ne peut pas valider son propre dossier. Revenir à l'Admin : « Validé par … ».
- [ ] Dépôt 100 000 puis retrait 40 000 (frais 400) ➜ solde 59 600 ; numéro finissant par `0000` ➜ refus simulé ; plafond 200 000 / opération respecté.
- [ ] Journal d'audit : « intégrité vérifiée ».
- [ ] Sauvegarde & restauration : exporter un JSON chiffré ; le fichier ne contient aucun texte lisible ; modifier une donnée ; restaurer avec un **mauvais** mot de passe (refusé) puis le bon (état identique) ; ↩ annule la restauration.
- [ ] Export Excel : le fichier se rouvre dans l'Explorateur sans perte.
- [ ] Volume : importer/saisir > 5 Mo de données ➜ message « stockées dans IndexedDB », rien n'est perdu après rechargement (F12 ➜ Application ➜ IndexedDB ➜ `lumina`).

## 6. Gabarit pour les binaires Windows (quand `desktop/` existera)
À exécuter sur une machine Windows **propre** (VM) pour `LUMENA-Setup-0.1.0.exe` puis `LUMENA-portable-0.1.0.exe` :
- [ ] Signature / SmartScreen : éditeur affiché ; empreinte SHA-256 du fichier notée.
- [ ] Installation sans droits administrateur ; désinstallation propre ; le mode portable n'écrit **rien** hors de son dossier et de `%APPDATA%\LUMENA`.
- [ ] Premier lancement hors-ligne : sections 3 à 5 ci-dessus identiques.
- [ ] Clés protégées par DPAPI : copier `%APPDATA%\LUMENA` vers un autre compte Windows ➜ les clés sont **illisibles**.
- [ ] Aucun trafic réseau au démarrage (Wireshark / pare-feu) hors fonctions IA/météo activées par l'utilisateur.
- [ ] Mise à jour par-dessus une installation existante : données conservées.

## 4 quater — Import adaptatif, champs personnalisés, barre supérieure (v19)

- [ ] Importer un classeur dont l'onglet `⚙ Catégories` liste les enveloppes **sans aucune écriture** : « Projets & Enveloppes » affiche chaque enveloppe avec son budget moyen mensuel et 0 réalisé (plus de « Pas encore dans vos catégories »).
- [ ] Importer un fichier avec des colonnes inconnues (Mode de paiement, Compte, Bénéficiaire…) : récapitulatif « champs personnalisés », puis colonnes visibles dans Saisies, le formulaire et **Import & Données ➜ Champs personnalisés** ; « + Ajouter un champ » fonctionne.
- [ ] Barre du haut d'origine conservée : Ajout rapide, Importer, Épargne & Bourse, Actualiser, Annuler, Alertes, Aide, Thème, Compte, Déconnexion (et zoom).
- [ ] Modifier des montants dans le fichier puis « Fusionner / Mettre à jour » : Budget, Catégories, Projets & Enveloppes et Tableau de bord affichent les nouveaux montants, sans ancienne valeur.

## 4 quinquies — Zéro friction : démarrage guidé et rechargement intelligent (v19b)

- [ ] Compte neuf : l'écran d'accueil propose 3 choix (importer mon fichier / modèle Excel / commencer vierge). Le modèle `LUMINA-modele.xlsx` se télécharge (onglets Saisie, Budget, Épargne & Bourse, Projets, Mode d'emploi) et se réimporte.
- [ ] Après un import, la barre « Dernier import : fichier · date » apparaît sous le menu avec **🔄 Recharger / Mettre à jour** (1 clic, ouvre le sélecteur de fichier).
- [ ] Recharger le même fichier modifié : bandeau « Format reconnu », colonnes déjà assignées, boutons « Synchroniser & Mettre à jour (Recommandé) » et « Remplacer intégralement par ce fichier ». Aucun doublon, saisies manuelles conservées (Synchroniser) ou purgées (Remplacer).
- [ ] Fichier avec formules non calculées : message « Ouvrez votre fichier dans Excel, Ctrl+S, puis rechargez-le ».

## 4 sexies — Mobile d'abord et thème (v20)

- [ ] Téléphone (360–412 px) : en-tête sur UNE ligne (☰ + titre · + Ajouter · 🔔), aucun défilement horizontal de la page, ruban de sous-onglets défilant, barre basse à 5 icônes sans masquer la dernière ligne.
- [ ] ☰ ouvre le menu complet ; « Réglages & Affichage » (en bas du menu) ouvre la feuille : thème, A−/A+, exporter, guide, actualiser, annuler, compte, déconnexion.
- [ ] Thème : le bouton bascule vraiment clair ⇄ sombre (fond, texte, cartes, barre basse) et le choix est mémorisé.
