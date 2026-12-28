const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const SITE = path.join(__dirname, '..'), SDK = path.dirname(require.resolve('firebase/package.json'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const CONFIG = "const siteName = 'Packing list'; const firebaseConfig = { apiKey: 'demo', authDomain: 'demo-pack.firebaseapp.com', projectId: 'demo-pack', appId: 'x' };";

/* Serves the site with a stand-in config.js, so tests never reach the real project */
const serve = port => new Promise(done => {
  const server = http.createServer((req, res) => {
    let p = req.url.split('?')[0].replace('/packing', ''); if (p.endsWith('/')) p += 'index.html';
    const file = path.join(SITE, p); if (!fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'text/plain');
    res.end(p === '/config.js' ? CONFIG : fs.readFileSync(file));
  }).listen(port, '127.0.0.1', () => done(server));
});

/* Serves the Firebase SDK from node_modules. emulated: also points it at the emulators and skips the Google window. */
const route = (context, emulated) => context.route(/gstatic|googleapis\.com\/css/, r => {
  const u = new URL(r.request().url()); if (!u.pathname.startsWith('/firebasejs')) return r.abort();
  const name = path.basename(u.pathname); let body = fs.readFileSync(path.join(SDK, name), 'utf8');
  const wrap = code => `export * from '${u}?real'; import * as R from '${u}?real'; ${code}`;
  if (emulated && !u.search && name === 'firebase-auth.js') body = wrap(`export function getAuth(a) { const x = R.getAuth(a); R.connectAuthEmulator(x, 'http://127.0.0.1:9099', { disableWarnings: true }); return x; }
    export function signInWithPopup(a) { const e = window.__email; return R.signInWithCredential(a, R.GoogleAuthProvider.credential(JSON.stringify({ sub: e, email: e, email_verified: true, name: 'T' }))); }
    export const reauthenticateWithPopup = async u => u;`);
  if (emulated && !u.search && name === 'firebase-firestore.js') body = wrap(`export function initializeFirestore(a, s) { const d = R.initializeFirestore(a, s); R.connectFirestoreEmulator(d, '127.0.0.1', 8080); return d; }`);
  return r.fulfill({ body, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
});
const launch = () => chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

/* Runs named checks in order and stops at the first failure, printing what was on screen */
async function run(checks, pages) {
  const only = process.env.ONLY && new RegExp(process.env.ONLY); // to run again just what failed; some checks carry on from the one before
  for (const [name, check] of checks) {
    if (only && !only.test(name)) continue;
    try { await check(); console.log('ok  ', name); }
    catch (err) {
      console.log('FAIL', name, '\n', err.message);
      for (const p of pages()) console.log('---', await p.evaluate(() => document.body.innerText.slice(0, 600)).catch(() => ''));
      process.exit(1);
    }
  }
}
const row = (p, name) => p.locator('.row', { has: p.locator(`.nm:text-is("${name}")`) });
const tab = async (p, t) => { await p.click(`${(await p.viewportSize()).width >= 900 ? '.sidebar' : '.tabbar'} [data-tab=${t}]`); };
const settings = async (p, s) => { await tab(p, 'settings'); await p.click(`[data-s=${s}]`); };
module.exports = { SITE, serve, route, launch, run, row, tab, settings };
