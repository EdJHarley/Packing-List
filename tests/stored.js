/* Opens every record in saved/ with today's code, and checks nothing is lost and an edit sends only that edit. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const context = vm.createContext({ window: {}, document: { querySelector: () => ({ href: 'https://x/firebase-app.js' }) } });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/sync.js'), 'utf8'), context);
const { toDoc, fromDoc, diff } = context.window.PackingSync, plain = v => JSON.parse(JSON.stringify(v));

/* Everything in `was` must still be in `now`. New fields may be added. */
function kept(was, now, where) {
  if (was && typeof was === 'object' && !Array.isArray(was)) return Object.keys(was).forEach(k => { assert(now && k in now, `${where}.${k} is lost`); kept(was[k], now[k], `${where}.${k}`); });
  assert.deepEqual(now, was, `${where} changed`);
}
for (const file of fs.readdirSync(path.join(__dirname, 'saved')).sort()) {
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'saved', file), 'utf8'));
  const open = () => fromDoc(plain(saved)), base = plain(toDoc(open()));
  kept(saved, base, file);
  assert.deepEqual(plain(diff(base, plain(toDoc(open())))), [], 'opening changes something');
  const S = open(); S.items[0].note = 'Changed'; S.trip.nights++;
  assert.deepEqual(plain(diff(base, plain(toDoc(S)))), [[['items', S.items[0].id, 'note'], 'Changed'], [['trip', 'nights'], saved.trip.nights + 1]]);
  console.log('ok   lists saved by version', file.replace('.json', ''));
}
