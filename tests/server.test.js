'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const path = require('path');
const { createServer, cspFromIndex } = require(path.join(__dirname, '..', 'tools', 'serve.js'));

function get(port, urlPath, { host, method = 'GET' } = {}) {
  return new Promise((ok, ko) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method, headers: { Host: host === undefined ? 'localhost:' + port : host } }, res => {
      let body = ''; res.on('data', c => body += c); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', ko); req.end();
  });
}

test('serveur local : Host vérifié (421), méthodes restreintes, anti-traversée, en-têtes de sécurité', async () => {
  const server = createServer({ port: 0 }), port = await server.listenLocal();
  try {
    const ok = await get(port, '/');
    assert.equal(ok.status, 200); assert.match(ok.body, /LUMINA/);
    const h = ok.headers;
    assert.match(h['content-security-policy'], /script-src 'self'/); assert.match(h['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(h['x-content-type-options'], 'nosniff'); assert.equal(h['x-frame-options'], 'DENY'); assert.equal(h['referrer-policy'], 'no-referrer');
    assert.equal((await get(port, '/', { host: 'evil.example.com' })).status, 421);              /* DNS rebinding */
    assert.equal((await get(port, '/', { host: 'localhost.evil.com:' + port })).status, 421);
    assert.equal((await get(port, '/', { host: 'localhost:' + (port + 1) })).status, 421);
    assert.equal((await get(port, '/', { host: '127.0.0.1:' + port })).status, 200);
    const raw = await new Promise(ok => { const c = require('net').connect(port, '127.0.0.1', () => c.write('GET / HTTP/1.0\r\n\r\n')); let d = ''; c.on('data', x => d += x); c.on('end', () => ok(d)); });
    assert.match(raw, /^HTTP\/1\.1 421/);                                                      /* aucune en-tête Host */
    assert.equal((await get(port, '/', { method: 'POST' })).status, 405);
    assert.equal((await get(port, '/..%2f..%2fREADME.md')).status, 403);
    const dot = await get(port, '/%2e%2e/README.md');            /* l’URL est normalisée en /README.md : reste DANS docs/, jamais le README racine */
    assert.equal(dot.status, 200); assert.equal(dot.body, require('fs').readFileSync(path.join(__dirname, '..', 'docs', 'README.md'), 'utf8'));
    assert.equal((await get(port, '/..%2f..%2f..%2fLICENSE')).status, 403);
    assert.equal((await get(port, '/n-existe-pas.js')).status, 404);
    const js = await get(port, '/import-parser.js'); assert.equal(js.status, 200); assert.match(js.headers['content-type'], /javascript/);
  } finally { server.close(); }
});

test('la CSP du serveur est exactement celle de la balise <meta> (+ frame-ancestors)', () => {
  const c = cspFromIndex(path.join(__dirname, '..', 'docs'));
  assert.ok(c.endsWith("frame-ancestors 'none'")); assert.ok(!/unsafe-inline.*script-src|script-src[^;]*unsafe/.test(c));
});
