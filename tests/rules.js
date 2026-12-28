const u = require('@firebase/rules-unit-testing'), f = require('firebase/firestore'), fs = require('fs'), path = require('path');
(async () => {
  const env = await u.initializeTestEnvironment({ projectId: 'demo-rules', firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync(path.join(__dirname, '../firestore.rules'), 'utf8') } });
  await env.clearFirestore();
  const as = (id, sign_in_provider = 'google.com') => env.authenticatedContext(id, { firebase: { sign_in_provider } }).firestore();
  const a = as('a'), b = as('b'), nobody = env.unauthenticatedContext().firestore(), yes = u.assertSucceeds, no = u.assertFails;
  const list = extra => ({ items: {}, categories: {}, rules: {}, trip: { id: 'x', name: '', nights: 3, cats: [] }, packing: {}, ...extra });
  const many = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ['i' + i, 1]));
  const get = (d, p) => f.getDoc(f.doc(d, p)), set = (d, p, v = list()) => f.setDoc(f.doc(d, p), v);
  await yes(set(a, 'users/a')); await yes(get(a, 'users/a')); await yes(set(b, 'users/b')); await yes(f.updateDoc(f.doc(a, 'users/a'), 'items.x', { name: 'Hat' }));
  // other people's records
  await no(get(b, 'users/a')); await no(set(b, 'users/a')); await no(f.deleteDoc(f.doc(b, 'users/a'))); await no(f.getDocs(f.collection(a, 'users')));
  // not signed in, or not through Google
  await no(get(nobody, 'users/a')); await no(set(nobody, 'users/z')); await no(set(as('c', 'anonymous'), 'users/c')); await no(get(as('a', 'password'), 'users/a'));
  // anything that isn't a packing list
  await no(set(a, 'users/a', { x: 1 })); await no(set(a, 'users/a', list({ extra: 1 }))); await no(set(a, 'users/a', list({ items: 'text' }))); await no(set(a, 'users/a', list({ items: many(2001) }))); await yes(set(a, 'users/a', list({ items: many(1500) })));
  await no(set(a, 'users/a/more/x')); await no(set(a, 'other/x')); await yes(f.deleteDoc(f.doc(a, 'users/a')));
  // records saved by earlier versions of the site are still accepted
  for (const file of fs.readdirSync(path.join(__dirname, 'saved'))) await yes(set(a, 'users/a', JSON.parse(fs.readFileSync(path.join(__dirname, 'saved', file), 'utf8'))));
  await yes(set(a, 'users/a', list({ templateAt: 5 }))); await no(set(a, 'users/a', list({ templateAt: 'x' })));
  // the template: closed until the owner is named in the console, then everyone reads and only the owner writes
  const google = (id, email, more) => env.authenticatedContext(id, { email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...more }).firestore();
  const owner = google('o', 'Owner@example.com'), pal = google('p', 'pal@example.com'), T = 'shared/template', master = { items: {}, categories: {}, rules: {} };
  await no(set(owner, T, master)); await no(get(owner, 'site/owner'));
  await env.withSecurityRulesDisabled(c => f.setDoc(f.doc(c.firestore(), 'site/owner'), { email: 'owner@example.com ' }));
  await yes(set(owner, T, master)); await yes(get(owner, 'site/owner')); await yes(get(pal, T));
  await no(get(nobody, T)); await no(get(as('c', 'anonymous'), T)); await no(set(pal, T, master)); await no(f.updateDoc(f.doc(pal, T), 'items.x', { name: 'Hat' })); await no(f.deleteDoc(f.doc(pal, T)));
  for (const more of [{ email_verified: false }, { firebase: { sign_in_provider: 'password' } }]) await no(set(google('q', 'owner@example.com', more), T, master));
  await no(get(pal, 'site/owner')); await no(set(pal, 'site/owner', { email: 'pal@example.com' })); await no(set(owner, 'site/owner', { email: 'x' })); await no(get(pal, 'shared/other')); await no(f.getDocs(f.collection(pal, 'shared')));
  await no(set(owner, T, { ...master, trip: {} })); await no(set(owner, T, { ...master, items: many(2001) }));
  await yes(set(owner, 'users/o')); await no(get(pal, 'users/o')); await no(set(pal, 'users/o')); await no(get(owner, 'users/p')); await yes(f.deleteDoc(f.doc(owner, T)));
  console.log('ok   access rules'); await env.cleanup(); process.exit(0);
})().catch(e => { console.log('FAIL access rules', e); process.exit(1); });
