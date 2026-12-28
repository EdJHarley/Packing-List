/* Sign-in and sync through Firebase. The other files talk only to window.PackingSync.
   Everything for one person lives in one document, users/{uid}:
     items      { itemId: { name, note, rule, essential, cats, at, amount } }   amount: only if the item has its own, otherwise its rule's
     categories { categoryId: { name, color, pos } }
     trip       { id, name, nights, cats }, the trip that's open. Its id is 'none' when there are no trips
     rules      { ruleId: { name, kind, amount, every, extra, max, pos } }
     packing    { tripId: { name, nights, cats, at, states: { itemId: {...} }, extras: { itemId: { name, at } }, from } }, every trip
                A state holds bed, packed, nn (not needed), add (on this trip without its category), qty,
                and out: nn came from a trip template, so Check still asks about it. Each only if set.
                `from` is the trip template it was made from, if any.
                Trip templates are in here too, as { template: true, name, nights, cats, items, extras }, because firestore.rules
                allows no new top-level field. They have no `at`, so versions from before them leave them alone.
     templateAt when this person copied the template, or absent if they haven't
   People already have lists saved in this shape. Add fields, but never rename, remove or reuse one:
   tests/stored.js checks that. Opening the site never writes to an existing record.
   Records saved before there could be several trips have one entry in packing, with only states and extras. Its name,
   nights and cats are read from trip, and are added to the entry the next time something is saved.
   Only the fields that changed are sent, so two devices can tick different items at once,
   even offline, without undoing each other.
   firestore.rules lets each person open only their own document, and limits what it can hold.
   shared/template is a copy of the site owner's items, categories and rules, without trips. The owner's
   browser keeps it up to date, and everyone else can only read it. site/owner, made by hand in the
   Firebase console, says who the owner is, and only the owner can open it. */
(() => {
'use strict';
const SDK = document.querySelector('link[href$="firebase-app.js"]').href.replace('firebase-app.js', ''); // the Firebase version is set in index.html
const TRIP_FIELDS = ['name', 'nights', 'cats', 'at'];
const NO_TRIP = 'none', noTrip = () => ({ id: NO_TRIP, at: 0, name: '', nights: 3, cats: [], states: {}, extras: [] });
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
  return { items: [], categories: [], rules: defaultRules(), trip: { id: 'first', at: 0, name: '', nights: 3, cats: [], states: {}, extras: [] }, others: [], templates: [], templateAt: 0 };
}

/* App state to stored document. Items keep the order they were added through `at`. */
function toDoc(S) {
  const d = { items: {}, categories: {}, rules: {}, trip: { id: S.trip.id, name: S.trip.name, nights: S.trip.nights, cats: [...S.trip.cats] }, packing: {} };
  const stamp = (list, out, pick) => { let last = 0; list.forEach(x => { x.at ??= Math.max(Date.now(), last + 1); last = Math.max(last, x.at); out[x.id] = pick(x); }); };
  stamp(S.items, d.items, it => ({ name: it.name, note: it.note || '', rule: it.rule || 'one', essential: !!it.essential, cats: [...it.cats], at: it.at, ...(it.amount && { amount: it.amount }) }));
  S.categories.forEach((c, pos) => { d.categories[c.id] = { name: c.name, color: c.color, pos }; });
  S.rules.forEach((r, pos) => { const { name, kind, amount, every, extra, max } = { ...newRule(), ...r }; d.rules[r.id] = { name, kind, amount, every, extra, max, pos }; });
  [S.trip, ...(S.others || [])].filter(t => t.id !== NO_TRIP).forEach(t => {
    const states = {}, extras = {};
    Object.entries(t.states).forEach(([id, s]) => {
      const o = {};
      ['bed', 'packed', 'nn', 'add', 'out'].forEach(k => { if (s[k]) o[k] = true; });
      if (s.qty != null) o.qty = s.qty;
      if (Object.keys(o).length) states[id] = o;
    });
    stamp(t.extras, extras, e => ({ name: e.name, at: e.at }));
    d.packing[t.id] = { name: t.name, nights: t.nights, cats: [...t.cats], at: t.at || 0, states, extras, ...(t.from && { from: t.from }) };
  });
  (S.templates || []).forEach(({ id, name, nights, cats, items, extras }) => { d.packing[id] = { template: true, name, nights, cats, items, extras }; });
  if (S.templateAt) d.templateAt = S.templateAt;
  return d;
}
/* A trip deleted on one device while another was offline can leave a few ticks behind. Without `at` they aren't a trip. */
const isTrip = p => typeof p.at === 'number' && !p.template;
function fromDoc(d) {
  const e = emptyState(), packing = d.packing || {}, open = { ...e.trip, ...(d.trip || {}) };
  const readTrip = (id, was) => {
    const p = packing[id] || {}, t = { ...was, ...p }, states = {};
    Object.entries(p.states || {}).forEach(([k, s]) => { states[k] = { bed: false, packed: false, nn: false, ...s }; });
    return { id, at: t.at, name: t.name, nights: t.nights, cats: t.cats, states, extras: toList(p.extras, byAt).filter(x => x.name), ...(p.from && { from: p.from }) };
  };
  // The last trip was deleted here while another was added on a device that was offline: open that one
  const saved = Object.keys(packing).filter(id => id !== NO_TRIP && isTrip(packing[id])).map(id => readTrip(id, e.trip)).sort(byAt);
  const trip = open.id !== NO_TRIP ? readTrip(open.id, open) : saved[saved.length - 1] || noTrip();
  const byPos = (a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1);
  const rules = toList(d.rules, byPos).filter(r => r.name).map(({ pos, ...r }) => ({ ...newRule(), ...r }));
  return {
    items: toList(d.items, byAt).filter(it => it.name).map(it => ({ note: '', rule: 'one', essential: false, cats: [], ...it })),
    categories: toList(d.categories, byPos).filter(c => c.name).map(({ pos, ...c }) => ({ color: 0, ...c })),
    rules: rules.length ? rules : e.rules,
    trip,
    others: saved.filter(t => t.id !== trip.id),
    templates: Object.entries(packing).filter(([, p]) => p.template && p.name).map(([id, { name, nights = 3, cats = [], items = {}, extras = [] }]) => ({ id, name, nights, cats, items, extras })),
    templateAt: d.templateAt || 0,
  };
}

/* What is stored, in the shape toDoc gives. Trip details an older record doesn't have in packing yet are left out,
   so that diff sees they still have to be sent. */
function storedDoc(raw, state) {
  const doc = clone(toDoc(state));
  Object.entries(doc.packing).forEach(([id, p]) => TRIP_FIELDS.forEach(k => { if (!(k in ((raw.packing || {})[id] || {}))) delete p[k]; }));
  return doc;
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
  if (from.templateAt !== to.templateAt) out.push([['templateAt'], to.templateAt]);
  if (!same(from.trip, to.trip)) out.push([['trip'], to.trip]); // whole, so it never mixes two trips
  Object.entries(to.packing).forEach(([id, p]) => {
    const was = from.packing[id];
    if (!was || p.template) { if (!was || !same(was, p)) out.push([['packing', id], p]); return; } // a template whole, so it never mixes two setups
    const { states: s0, extras: x0, ...a } = was, { states, extras, ...b } = p;
    maps(['packing', id], a, b, false);
    maps(['packing', id, 'states'], s0, states, true);
    maps(['packing', id, 'extras'], x0, extras, true);
  });
  Object.keys(from.packing).forEach(id => { if (!to.packing[id]) out.push([['packing', id], undefined]); });
  return out;
}

/* handlers: onUser(user|null), onData(state), onDeleted() when the account was deleted on another device,
   onTemplate('owner'|'ready'|''): this is the owner, there is a template to copy, or neither,
   onStatus('synced'|'saving'|'offline'), onProblem(code) */
async function connect(config, handlers) {
  const [appM, authM, fsM] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`)));
  const app = appM.initializeApp(config);
  const auth = authM.getAuth(app);
  const db = fsM.initializeFirestore(app, { localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }) });
  let ref = null, stop = null, base = null, local = null, timer = null, pending = false, creating = false;
  let role = '', saved = null, shared = null; // the template: who this is, their list as the server has it, and the template as last sent
  const ownerRef = fsM.doc(db, 'site', 'owner'), templateRef = fsM.doc(db, 'shared', 'template');

  const problem = err => { console.error(err); handlers.onProblem(err.code || 'unknown'); };
  const status = () => handlers.onStatus(!navigator.onLine ? 'offline' : pending || timer ? 'saving' : 'synced');

  /* Finds out once per sign-in whether this is the owner. If the rules or site/owner aren't set up, nothing is offered. */
  async function checkTemplate() {
    const mine = ref, gone = () => ref !== mine;
    role = 'checking';
    try {
      const isOwner = await fsM.getDocFromServer(ownerRef).then(s => s.exists(), err => { if (err.code === 'permission-denied') return false; throw err; });
      const found = await fsM.getDocFromServer(templateRef);
      if (gone()) return;
      role = isOwner ? 'owner' : 'other';
      if (isOwner) { shared = found.exists() ? found.data() : null; shareTemplate(); }
      handlers.onTemplate(isOwner ? 'owner' : found.exists() && Object.keys(found.data().items).length ? 'ready' : '');
    } catch (err) { if (!gone()) role = err.code === 'permission-denied' ? 'other' : ''; } // '' tries again at the next change
  }
  /* Only ever writes shared/template, never the owner's own record */
  function shareTemplate() {
    const next = { items: saved.items, categories: saved.categories, rules: saved.rules };
    if (shared && same(shared, next)) return;
    shared = next;
    fsM.setDoc(templateRef, next).catch(err => { console.error(err); shared = null; });
  }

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
    const raw = snap.data(), state = fromDoc(raw), doc = storedDoc(raw, state);
    const changed = !base || !same(base, doc);
    if (changed && !(base && pending)) { base = doc; local = state; handlers.onData(state); }
    if (!pending && !snap.metadata.fromCache) {
      saved = doc;
      if (role === 'owner') shareTemplate(); else if (!role && !doc.templateAt) checkTemplate();
    }
    status();
  }
  function close() { if (stop) stop(); clearTimeout(timer); stop = ref = base = local = timer = saved = shared = null; pending = false; role = ''; }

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
    /* The template as it is right now, in the same form as S, or null if there isn't one */
    async template() { const snap = await fsM.getDocFromServer(templateRef); return snap.exists() ? fromDoc(snap.data()) : null; },
    /* Google confirms who is asking before anything is deleted */
    async deleteAccount() {
      const user = auth.currentUser, mine = ref, isOwner = role === 'owner';
      await authM.reauthenticateWithPopup(user, provider);
      close();
      if (isOwner) await fsM.deleteDoc(templateRef);
      await fsM.deleteDoc(mine);
      await authM.deleteUser(user);
      await leave();
    },
  };
}
window.PackingSync = { NO_TRIP, noTrip, connect, emptyState, defaultRules, newRule, toDoc, fromDoc, storedDoc, diff };
})();
