'use strict';
/* Démarre l'application COMPLÈTE (index.html + tous ses scripts) dans jsdom, servie par tools/serve.js (vrai Host, vraies en-têtes).
   jsdom n'applique pas la CSP : les violations sont contrôlées statiquement par security.test.js. */
const path = require('path');
const { webcrypto } = require('node:crypto');
const { createServer } = require(path.join(__dirname, '..', '..', 'tools', 'serve.js'));

let jsdom = null; try { jsdom = require('jsdom'); } catch (e) { /* absent */ }
const available = !!jsdom;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function bootApp() {
  const { JSDOM, VirtualConsole } = jsdom;
  const server = createServer({ port: 0 }), port = await server.listenLocal();
  const errors = [], captured = { blobs: [], downloads: [], toasts: [] };
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented/i.test(e.message)) errors.push('jsdom: ' + e.message); });
  vc.on('error', m => errors.push('console.error: ' + String(m)));
  const dom = await JSDOM.fromURL('http://localhost:' + port + '/', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      Object.defineProperty(w, 'crypto', { value: webcrypto, configurable: true });
      if (!w.TextEncoder) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; }   /* absents de jsdom 26 */
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
      Object.defineProperty(w.navigator, 'language', { get: () => 'fr-FR' }); Object.defineProperty(w.navigator, 'languages', { get: () => ['fr-FR', 'fr'] });
      /* jsdom n'expose pas form.<nom> (accès par nom des formulaires, présent dans tous les navigateurs) : le formulaire d'accueil historique en dépend */
      ['nom', 'ville', 'email', 'tel', 'lang', 'country', 'currency', 'profil', 'obj', 'sol', 'rev', 'rev2', 'loy', 'cred', 'bud'].forEach(n => { try { Object.defineProperty(w.HTMLFormElement.prototype, n, { get() { return this.elements.namedItem(n); }, configurable: true }); } catch (e) { /* déjà défini */ } });
      w.scrollTo = () => {}; w.fetch = () => Promise.reject(new Error('hors-ligne (test)'));
      if (!w.CSS) w.CSS = { escape: s => String(s).replace(/[^\w-]/g, c => '\\' + c) };
      w.URL.createObjectURL = b => { captured.blobs.push(b); return 'blob:test/' + captured.blobs.length; }; w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function () { captured.downloads.push({ href: this.href, name: this.download }); };
      w.confirm = () => true; w.alert = () => {};
      w.addEventListener('error', e => errors.push('window.onerror: ' + e.message));
      w.addEventListener('unhandledrejection', e => errors.push('unhandledrejection: ' + (e.reason && e.reason.message || e.reason)));
    }
  });
  const w = dom.window;
  if (w.document.readyState !== 'complete') await new Promise(r => w.addEventListener('load', r));
  new w.MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => captured.toasts.push(String(n.textContent))))).observe(w.document.getElementById('toast'), { childList: true });
  const waitFor = async (fn, what, ms = 4000) => { const t0 = Date.now(); for (;;) { let v; try { v = fn(); } catch (e) { v = null; } if (v) return v; if (Date.now() - t0 > ms) throw new Error('délai dépassé : ' + what + (errors.length ? ' | erreurs JS : ' + errors.join(' ; ') : '') + ' | toasts : ' + captured.toasts.join(' / ')); await sleep(25); } };
  const $ = s => w.document.querySelector(s);
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
  const type = (sel, value) => { const el = typeof sel === 'string' ? $(sel) : sel; el.value = value; fire(el, 'input'); fire(el, 'change'); return el; };
  const submit = f => f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  const blobText = b => new Promise((ok, ko) => { const r = new w.FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsText(b); });
  const go = async hash => { w.location.hash = hash; await waitFor(() => w.view === hash || w.eval('view') === hash, 'navigation ' + hash); await sleep(30); };
  const close = () => { try { w.close(); } catch (e) { /* ok */ } server.close(); };
  return { w, errors, captured, waitFor, $, fire, type, submit, blobText, go, sleep, close, port };
}
module.exports = { bootApp, available };
