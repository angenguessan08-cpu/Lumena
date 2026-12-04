#!/usr/bin/env node
'use strict';
/* Serveur local LUMINA (aucune dépendance) :  node tools/serve.js [port]
   - écoute UNIQUEMENT 127.0.0.1 ;
   - vérifie l'en-tête Host (localhost / 127.0.0.1 / [::1] + le port) → 421 sinon : protège contre le « DNS rebinding » ;
   - lecture seule (GET / HEAD), pas de sortie du dossier docs/ (anti-traversée de chemin) ;
   - en-têtes de sécurité, dont la CSP lue dans index.html (+ frame-ancestors, que la balise <meta> ne sait pas porter). */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'docs');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };

function cspFromIndex(root) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const m = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html);
  if (!m) throw new Error('CSP absente de index.html');
  return m[1] + "; frame-ancestors 'none'";
}

function createServer({ root = ROOT, port = 0 } = {}) {
  const csp = cspFromIndex(root);
  let boundPort = port;
  const hostOk = h => {
    if (!h) return false;
    const m = /^(localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?$/i.exec(h.trim());
    return !!m && (!m[2] || +m[2] === boundPort);
  };
  const server = http.createServer((req, res) => {
    const sec = { 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Cache-Control': 'no-cache' };
    const fail = (code, msg) => { res.writeHead(code, { ...sec, 'Content-Type': 'text/plain; charset=utf-8' }); res.end(msg); };
    if (!hostOk(req.headers.host)) return fail(421, 'Host non autorisé');
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Méthode non autorisée');
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch (e) { return fail(400, 'URL invalide'); }
    if (rel.includes('\0')) return fail(400, 'URL invalide');
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(root, '.' + rel);
    if (file !== root && !file.startsWith(root + path.sep)) return fail(403, 'Accès refusé');
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return fail(404, 'Introuvable');
      res.writeHead(200, { ...sec, 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  });
  server.listenLocal = () => new Promise(ok => server.listen(port, '127.0.0.1', () => { boundPort = server.address().port; ok(boundPort); }));
  return server;
}

module.exports = { createServer, cspFromIndex };

if (require.main === module) {
  const s = createServer({ port: +process.argv[2] || 8080 });
  s.listenLocal().then(p => console.log('LUMINA : http://localhost:' + p + '   (Ctrl+C pour arrêter)'));
}
