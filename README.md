# LUMENA / LUMINA

Application personnelle de pilotage (budget, épargne, projets, objectifs), hors-ligne (PWA), sans serveur.

## Structure du dépôt
```
LUMENA/
├── docs/             Application web publiée (index.html, app.js, modules, i18n, PWA, photos)
├── documentation/    Cahier des charges, plan d'action, phase 0 (PDF/Word)
├── data-privee/      Données personnelles (ignoré par Git, jamais publié)
├── .github/workflows/pages.yml   Déploiement automatique GitHub Pages
├── .gitignore  LICENSE  README.md
```
Le guide d'utilisation de l'application est dans [docs/README.md](docs/README.md).

## Lancer en local
```
cd docs
python -m http.server 8080
```
puis ouvrir http://localhost:8080

## Publier sur GitHub Pages
```
git init -b main
git add .
git commit -m "LUMENA : première publication"
git remote add origin https://github.com/<utilisateur>/<depot>.git
git push -u origin main
```
Sur GitHub : **Settings → Pages → Source : GitHub Actions** (le workflow fourni déploie `docs/`).
Variante sans workflow : Source **Deploy from a branch → main → /docs**.

Site : `https://<utilisateur>.github.io/<depot>/`

Attention : GitHub distingue majuscules et minuscules dans les noms de fichiers.

## Explorateur de fichiers (import universel)
Page « Explorateur de fichiers » : lit **toutes les feuilles** d'un classeur (xlsx, xls, ods), ainsi que csv, docx et pdf textuels,
affiche 100 % des lignes (onglets, défilement, recherche) et assigne les colonnes aux champs de l'application.
« Prévu (moy.) » / « Budget cible » alimentent le **budget moyen mensuel** des catégories (jamais un plafond annuel).
- Moteur pur : `docs/import-parser.js` · Interface : `docs/modules15.js` · PDF : `docs/vendor/pdfjs/` (PDF.js 3.11.174, chargé à la demande)
- Les formules sans valeur en cache sont signalées « non calculées » (jamais recalculées).

## Sauvegarde, bac à sable, mode d'emploi
- **Sauvegarde** : JSON chiffré AES-256-GCM (complète) + export Excel relisible par l'Explorateur ; repli automatique sur IndexedDB au-delà de ~5 Mo (`docs/backup.js`, `docs/storage.js`).
- **Bac à sable KYC & Mobile Money** : simulation pédagogique locale, rôles Admin / Utilisateur / Relecteur Conformité (`docs/sandbox.js`, `docs/modules16.js`). Aucune valeur réglementaire.
- **Mode d'emploi** FR/EN, visite guidée, infobulles « ? » (`docs/help-content.js`, `docs/modules17.js`).
- **Sécurité** : CSP stricte côté scripts (aucun script ni gestionnaire inline), serveur local avec contrôle de l'en-tête Host : `node tools/serve.js`.

## Tests
```
node --test                            # 72 tests réussis, 11 sautés sans jsdom
npm i --no-save jsdom && node --test   # 83 tests, dont l'application complète dans jsdom
node tests/make-workbook.js            # écrit tests/classeur-test.xlsx (ignoré par Git) pour l'essayer à la main
```
Checklist de validation manuelle (PWA installée) : [CHECKLIST-VALIDATION.md](CHECKLIST-VALIDATION.md).
