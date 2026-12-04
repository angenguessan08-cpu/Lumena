/* Enregistrement du service worker — fichier externe (CSP stricte). La notification de mise à jour est dans modules17.js. */
if('serviceWorker' in navigator)navigator.serviceWorker.register('service-worker.js').catch(()=>{});
