/* Opens every record in saved/ with today's code, and checks nothing is lost and an edit sends only that edit. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const context = vm.createContext({ window: {}, document: { querySelector: () => ({ href: 'https://x/firebase-app.js' }) } });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/sync.js'), 'utf8'), context);
const { toDoc, fromDoc, storedDoc, diff } = context.window.PackingSync, plain = v => JSON.parse(JSON.stringify(v));

/* Everything in `was` must still be in `now`. New fields may be added. */
function kept(was, now, where) {
  if (was && typeof was === 'object' && !Array.isArray(was)) return Object.keys(was).forEach(k => { assert(now && k in now, `${where}.${k} is lost`); kept(was[k], now[k], `${where}.${k}`); });
  assert.deepEqual(now, was, `${where} changed`);
}
for (const file of fs.readdirSync(path.join(__dirname, 'saved')).sort()) {
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'saved', file), 'utf8'));
  const open = () => fromDoc(plain(saved)), base = plain(storedDoc(plain(saved), open()));
  kept(saved, base, file); kept(base, saved, file + ' as read');
  const S = open(); S.items[0].note = 'Changed'; S.trip.nights++;
  const sent = plain(diff(base, plain(toDoc(S)))), at = p => p.reduce((o, k) => o && o[k], saved);
  // Fields the record doesn't have yet may be added. Of what it has, only the edit may be sent.
  const trip = { ...saved.trip, nights: saved.trip.nights + 1 }, own = ['packing', trip.id, 'nights'], edits = [[['items', S.items[0].id, 'note'], 'Changed'], [['trip'], trip]];
  if (at(own) !== undefined) edits.push([own, trip.nights]);
  assert.deepEqual(sent.filter(([p]) => at(p) !== undefined), edits); assert(sent.every(([, v]) => v !== undefined), 'an edit deletes something');
  console.log('ok   lists saved by version', file.replace('.json', ''));
}

/* No trips at all is saved as trip.id 'none'. It must stay that way, but never hide a trip that is there. */
const empty = { items: {}, categories: {}, rules: {}, trip: { id: 'none', name: '', nights: 3, cats: [] }, packing: {} }, back = d => plain(toDoc(fromDoc(plain(d))));
assert.deepEqual([back(empty).trip, back(empty).packing], [empty.trip, {}]);
const trip = { name: 'Oslo', nights: 2, cats: [], at: 5, states: {}, extras: {} };
assert.equal(fromDoc({ ...empty, packing: { t1: trip } }).trip.name, 'Oslo');
console.log('ok   no trips');

/* A trip template is never taken for a trip, and is left alone by edits elsewhere */
const tpl = { template: true, name: 'City', nights: 2, cats: [], items: {}, extras: [] }, only = fromDoc({ ...empty, packing: { p1: tpl } });
assert.deepEqual([only.trip.id, only.others.length, only.templates.length], ['none', 0, 1]); assert.deepEqual(back({ ...empty, packing: { p1: tpl } }).packing, { p1: tpl });
console.log('ok   trip templates');
