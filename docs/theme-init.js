/* Thème avant le premier affichage (évite le flash) — fichier externe : aucun script inline (CSP stricte). */
try{document.documentElement.dataset.theme=localStorage.getItem('lumina.theme')||'dark'}catch(e){document.documentElement.dataset.theme='dark'}
try{if(document.documentElement.dataset.theme==='light')document.querySelector('meta[name=theme-color]').setAttribute('content','#f4f1f8')}catch(e){}
