/* Sign-in and sync through Firebase. The other files talk only to window.PackingSync.
   Everything for one person lives in one document, users/{uid}:
     items      { itemId: { name, note, rule, essential, cats, at, amount } }   amount: only if the item has its own, otherwise its rule's
     categories { categoryId: { name, color, pos } }
     trip       { id, name, nights, cats }
     rules      { ruleId: { name, kind, amount, every, extra, max, pos } }
     packing    { tripId: { states: { itemId: {...} }, extras: { itemId: { name, at } } } }
   Only the fields that changed are sent, so two devices can tick different items at once,
   even offline, without undoing each other.
   firestore.rules lets each person open only their own document, and limits what it can hold. */
(() => {
'use strict';
const SDK = document.querySelector('link[href$="firebase-app.js"]').href.replace('firebase-app.js', ''); // the Firebase version is set in index.html
const LOCAL_WAIT = 400; // ms to group quick changes, such as typing a trip name

const clone = o => JSON.parse(JSON.stringify(o));
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);
const same = (a, b) => stable(a) === stable(b);
const byAt = (a, b) => a.at - b.at || (a.id < b.id ? -1 : 1);
const toList = (map, sort) => Object.entries(map || {}).map(([id, v]) => ({ ...v, id })).sort(sort);

/* kind: none, fixed (amount) or nights (amount for every `every` nights, plus extra, at most max; 0 means no limit) */
const newRule = () => ({ kind: 'none', amount: 1, every: 1, extra: 0, max: 0 });
const defaultRules = () => [
  { ...newRule(), id: 'one', name: 'Just one' },
  { ...newRule(), id: 'nights1', name: 'Nights + 1', kind: 'nights', extra: 1 },
  { ...newRule(), id: 'nights', name: 'One per night', kind: 'nights' },
  { ...newRule(), id: 'pick', name: 'Choose each trip', kind: 'fixed' },
];
function emptyState() {
  return { items: [], categories: [], rules: defaultRules(), trip: { id: 'first', name: '', nights: 3, cats: [], states: {}, extras: [] } };
}

/* App state to stored document. Items keep the order they were added through `at`. */
function toDoc(S) {
  const d = { items: {}, categories: {}, rules: {}, trip: { id: S.trip.id, name: S.trip.name, nights: S.trip.nights, cats: [...S.trip.cats] }, packing: {} };
  const stamp = (list, out, pick) => { let last = 0; list.forEach(x => { x.at ??= Math.max(Date.now(), last + 1); last = Math.max(last, x.at); out[x.id] = pick(x); }); };
  stamp(S.items, d.items, it => ({ name: it.name, note: it.note || '', rule: it.rule || 'one', essential: !!it.essential, cats: [...it.cats], at: it.at, ...(it.amount && { amount: it.amount }) }));
  S.categories.forEach((c, pos) => { d.categories[c.id] = { name: c.name, color: c.color, pos }; });
  S.rules.forEach((r, pos) => { const { name, kind, amount, every, extra, max } = { ...newRule(), ...r }; d.rules[r.id] = { name, kind, amount, every, extra, max, pos }; });
  const states = {}, extras = {};
  Object.entries(S.trip.states).forEach(([id, s]) => {
    const o = {};
    ['bed', 'packed', 'nn'].forEach(k => { if (s[k]) o[k] = true; });
    if (s.qty != null) o.qty = s.qty;
    if (Object.keys(o).length) states[id] = o;
  });
  stamp(S.trip.extras, extras, e => ({ name: e.name, at: e.at }));
  d.packing[S.trip.id] = { states, extras };
  return d;
}
function fromDoc(d) {
  const e = emptyState(), t = { ...e.trip, ...(d.trip || {}) };
  const p = (d.packing || {})[t.id] || {};
  const states = {};
  Object.entries(p.states || {}).forEach(([id, s]) => { states[id] = { bed: false, packed: false, nn: false, ...s }; });
  const byPos = (a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1);
  const rules = toList(d.rules, byPos).filter(r => r.name).map(({ pos, ...r }) => ({ ...newRule(), ...r }));
  return {
    items: toList(d.items, byAt).filter(it => it.name).map(it => ({ note: '', rule: 'one', essential: false, cats: [], ...it })),
    categories: toList(d.categories, byPos).filter(c => c.name).map(({ pos, ...c }) => ({ color: 0, ...c })),
    rules: rules.length ? rules : e.rules,
    trip: { id: t.id, name: t.name, nights: t.nights, cats: t.cats, states, extras: toList(p.extras, byAt).filter(x => x.name) },
  };
}

/* The changes from one document to another, as [path, value] pairs. undefined means delete. */
function diff(from, to) {
  const out = [];
  const maps = (path, a = {}, b = {}, deep) => {
    Object.keys(b).forEach(id => {
      if (!(id in a)) out.push([[...path, id], b[id]]);
      else if (!same(a[id], b[id])) {
        if (deep) maps([...path, id], a[id], b[id], false); else out.push([[...path, id], b[id]]);
      }
    });
    Object.keys(a).forEach(id => { if (!(id in b)) out.push([[...path, id], undefined]); });
  };
  maps(['items'], from.items, to.items, true);
  maps(['categories'], from.categories, to.categories, true);
  maps(['rules'], from.rules, to.rules, true);
  const tid = to.trip.id;
  if (from.trip.id !== tid) { out.push([['trip'], to.trip], [['packing'], to.packing]); return out; }
  maps(['trip'], from.trip, to.trip, false);
  maps(['packing', tid, 'states'], from.packing[tid].states, to.packing[tid].states, true);
  maps(['packing', tid, 'extras'], from.packing[tid].extras, to.packing[tid].extras, true);
  return out;
}

/* handlers: onUser(user|null), onData(state), onDeleted() when the account was deleted on another device,
   onStatus('synced'|'saving'|'offline'), onProblem(code) */
async function connect(config, handlers) {
  const [appM, authM, fsM] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`)));
  const app = appM.initializeApp(config);
  const auth = authM.getAuth(app);
  const db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }) });
  let ref = null, stop = null, base = null, local = null, timer = null, pending = false, creating = false;

  const problem = err => { console.error(err); handlers.onProblem(err.code || 'unknown'); };
  const status = () => handlers.onStatus(!navigator.onLine ? 'offline' : pending || timer ? 'saving' : 'synced');

  function flush() {
    clearTimeout(timer); timer = null;
    if (!ref || !base || !local) return;
    const next = clone(toDoc(local)), changes = diff(base, next);
    base = next;
    if (!changes.length) return;
    pending = true;
    const args = changes.flatMap(([path, v]) => [new fsM.FieldPath(...path), v === undefined ? fsM.deleteField() : v]);
    fsM.updateDoc(ref, ...args).catch(problem);
  }
  function push(state) {
    if (!base) return;
    local = state;
    clearTimeout(timer); timer = setTimeout(() => { flush(); status(); }, LOCAL_WAIT);
    status();
  }
  function received(snap) {
    if (!snap.exists()) {
      if (snap.metadata.fromCache || creating) return;
      if (base) { handlers.onDeleted(); return; }
      creating = true;
      fsM.runTransaction(db, async tx => { if (!(await tx.get(ref)).exists()) tx.set(ref, toDoc(emptyState())); }).catch(problem).finally(() => { creating = false; });
      return;
    }
    if (timer) flush(); // send this device's own edits first, so the incoming copy can't drop them
    pending = snap.metadata.hasPendingWrites;
    const state = fromDoc(snap.data()), doc = clone(toDoc(state));
    const changed = !base || !same(base, doc);
    if (changed && !(base && pending)) { base = doc; local = state; handlers.onData(state); }
    status();
  }
  function close() { if (stop) stop(); clearTimeout(timer); stop = ref = base = local = timer = null; pending = false; }

  const provider = new authM.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  /* Signs out and clears the lists kept on this device for offline use */
  async function leave() {
    close();
    await authM.signOut(auth);
    await fsM.terminate(db);
    await fsM.clearIndexedDbPersistence(db).catch(() => {}); // refused while another tab is open
    location.reload();
  }

  authM.onAuthStateChanged(auth, user => {
    close();
    handlers.onUser(user && { email: user.email, name: user.displayName });
    if (!user) return;
    ref = fsM.doc(db, 'users', user.uid);
    stop = fsM.onSnapshot(ref, { includeMetadataChanges: true }, received, problem);
  });
  addEventListener('online', status); addEventListener('offline', status);
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) flush(); });

  return {
    push,
    hasUnsent: () => !!(pending || timer),
    signIn: () => authM.signInWithPopup(auth, provider),
    signOut: leave,
    /* Google confirms who is asking before anything is deleted */
    async deleteAccount() {
      const user = auth.currentUser, mine = ref;
      await authM.reauthenticateWithPopup(user, provider);
      close();
      await fsM.deleteDoc(mine);
      await authM.deleteUser(user);
      await leave();
    },
  };
}
window.PackingSync = { connect, emptyState, defaultRules, newRule, toDoc, fromDoc, diff };
})();
