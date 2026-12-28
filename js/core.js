/* The base every other file builds on: saved data, shared helpers and drawing the page.
   S         this person's lists: items, categories, rules, trips, trip templates and templateAt (see sync.js for how they are stored).
             S.trip is the trip that's open; S.others are the rest. trips() gives them all, oldest first.
             With no trips at all, trips() is empty and S.trip is a blank stand-in that is never shown.
   ui        what is open or being typed on this screen; never saved
   onClick   what each button does. A button with data-action="x" runs onClick.x(button, its data-id, "x").
   onSubmit  forms with data-form="x"; onInput and onChange: fields with data-input="x"
   After changing S: save(), then render(). */
'use strict';

// Sample data, kept in this browser only: when index.html is opened straight from a folder, when ?preview is
// added to the address, or when config.js has no Firebase settings
const PREVIEW = !firebaseConfig.apiKey || location.protocol === 'file:' || new URLSearchParams(location.search).has('preview');

const KEY = 'packing-preview-v4';
const LOOK_KEY = 'packing-look'; // which groups are folded, separately on each device
const COLOURS = 8;
const MAX_ITEMS = 1500, MAX_CATS = 200, MAX_TRIPS = 20; // for imports; firestore.rules has the hard limits, set a little higher

const onClick = {}, onSubmit = {}, onInput = {}, onChange = {};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const squash = t => String(t).toLowerCase().replace(/\s+/g, '');
const isEss = c => /^essentials?$/i.test(c.trim());
const byName = (a, b) => a.name.localeCompare(b.name);
const matches = (it, q) => !q || it.name.toLowerCase().includes(q) || it.note.toLowerCase().includes(q); // q in small letters
const toggleIn = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };

let S = PREVIEW ? read(KEY) || seed() : PackingSync.emptyState();
S.others ||= []; S.templates ||= []; // previews saved before there were these
let folded = read(LOOK_KEY) || {};
const save = () => { if (PREVIEW) write(KEY, S); else if (account.sync) account.sync.push(S); };

/* stage: loading, signedout, waiting (signed in, lists not here yet), ready, blocked, failed */
const account = { stage: 'loading', user: null, status: 'synced', sync: null, problem: '', template: '' }; // template: see onTemplate in sync.js

const ui = { tab: 'trip', tripSearch: '', catsOpen: false, mtab: 'items', search: '', mfilter: '', nnOpen: false, focusId: null, importText: '', preview: null, edit: null, nt: null, deltrip: null, confirmDelete: false, stab: 'general', rule: null, catItems: null, reset: null, check: null, restore: null };

/* Everything the master list is made of, for Undo */
const snapshot = () => JSON.stringify({ items: S.items, categories: S.categories, rules: S.rules, trip: S.trip, others: S.others });
const restore = json => Object.assign(S, JSON.parse(json));

/* ---------- looking things up ---------- */
const trips = () => [S.trip, ...S.others].filter(t => t.id !== PackingSync.NO_TRIP).sort((a, b) => (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1));
const st = id => (S.trip.states[id] ||= { bed:false, packed:false, nn:false });
const cat = id => S.categories.find(c => c.id === id);
const catOrder = id => S.categories.findIndex(c => c.id === id);
const catName = id => id === '_none' ? 'Uncategorised' : (cat(id) || {}).name || '';
const cc = id => { const c = cat(id); return c ? `--cc:var(--c${c.color % COLOURS})` : ''; };
const itemCats = it => it.cats.filter(id => catOrder(id) > -1).sort((a, b) => catOrder(a) - catOrder(b));
const inCat = (it, c) => c === '_ess' ? it.essential : it.cats.includes(c);
const hasUncat = () => S.items.some(it => !itemCats(it).length && !it.essential);
const plainRule = () => S.rules.find(r => r.kind === 'none') || S.rules[0];
const ruleOf = it => S.rules.find(r => r.id === it.rule) || plainRule();

function allTripItems(t = S.trip) {
  return [...S.items, ...t.extras.map(e => ({ ...e, cats: [], essential: false, note: '', extra: true }))];
}

function inTrip(it, t = S.trip) {
  if (it.extra || it.essential || t.states[it.id]?.add) return true; // add: put on this trip by itself, without its category
  const cs = itemCats(it);
  if (!cs.length) return true; // uncategorised items are on every trip, so none can be missed
  return cs.some(c => t.cats.includes(c));
}

const shownItems = () => allTripItems().filter(it => inTrip(it) && !st(it.id).nn);

function groupFor(it) {
  if (it.extra) return '_extra';
  const cs = itemCats(it);
  if (!cs.length) return it.essential ? '_ess' : '_none';
  return cs.find(c => S.trip.cats.includes(c)) || cs[0];
}

/* The open trip's items under their headings, in order: [[group, items], ...] */
function tripGroups(items) {
  const groups = {};
  items.forEach(it => (groups[groupFor(it)] ||= []).push(it));
  return ['_ess', ...S.categories.map(c => c.id), '_none', '_extra'].filter(k => groups[k]).map(k => [k, groups[k]]);
}

function defaultQty(it, nights = S.trip.nights) {
  return it.extra ? 1 : ownAmount(it) ?? ruleQty(ruleOf(it), nights);
}
/* An item on a "Set number" rule can have its own starting amount instead of the rule's */
const ownAmount = it => ruleOf(it).kind === 'fixed' ? it.amount : undefined;
const setAmount = (it, n) => { if (n) it.amount = n; else delete it.amount; return it; };

function qtyOf(it) { const s = st(it.id); return s.qty ?? defaultQty(it); }

/* ---------- drawing the page ---------- */
const app = document.getElementById('app');

function render() {
  if (account.stage !== 'ready') { app.innerHTML = gateView(); return; }
  app.innerHTML = `
  <div class="shell">
    <aside class="sidebar" aria-label="Navigation">
      <div class="brand">${esc(siteName)}</div>
      <nav class="nav">${navButtons()}</nav>
    </aside>
    <main class="main" id="main">${bannerView()}${ui.tab === 'trip' ? tripView() : ui.tab === 'left' ? leftView() : ui.tab === 'master' ? masterView() : settingsView()}</main>
    <nav class="tabbar" aria-label="Tabs">${navButtons()}</nav>
  </div>`;
  if (ui.focusId && !modalRoot.innerHTML) { const r = app.querySelector(`.row[data-id="${ui.focusId}"]`); if (r) r.focus({ preventScroll: true }); }
}

/* ---------- leaving the list ---------- */
const rowOf = id => app.querySelector(`.list .row[data-id="${id}"]`);
const LEAVE_MS = 380;
let leaveTimer;

/* Fades out rows or whole groups and closes the gap, then draws the page. Call it in place of render(), after save(). */
function leave(els) {
  if (!els.length || matchMedia('(prefers-reduced-motion: reduce)').matches) { render(); return; }
  els.forEach(el => {
    const h = `${el.offsetHeight}px`, css = getComputedStyle(el), next = !el.previousElementSibling && el.matches('.group') && el.nextElementSibling;
    el.classList.add('leaving');
    el.animate([
      { height: h, opacity: 1, paddingBlock: css.paddingBlock, marginTop: css.marginTop, marginBottom: '0px' },
      { height: h, opacity: 0, paddingBlock: css.paddingBlock, marginTop: css.marginTop, marginBottom: '0px', offset: .5 },
      { height: '0px', opacity: 0, paddingBlock: '0px', marginTop: '0px', marginBottom: next ? `-${getComputedStyle(next).marginTop}` : '0px' },
    ], { duration: LEAVE_MS - 20, easing: 'ease', fill: 'forwards' });
  });
  if (ui.focusId) rowOf(ui.focusId)?.focus({ preventScroll: true });
  clearTimeout(leaveTimer); leaveTimer = setTimeout(refresh, LEAVE_MS); // starts again for each one, so none is cut short
}

/* A group goes with its last row */
function leaveRows(ids) {
  const rows = ids.map(rowOf).filter(Boolean); rows.forEach(r => r.classList.add('leaving'));
  const emptied = [...new Set(rows.map(r => r.closest('.group')))].filter(g => !g.querySelector('.row:not(.leaving)'));
  leave([...rows.filter(r => !emptied.includes(r.closest('.group'))), ...emptied]);
}

function navButtons() {
  return [['trip','Trip',I.trip],['left','Left to pack',I.left],['master','Master list',I.list],['settings','Settings',I.gear]]
    .map(([k, label, icon]) => `<button data-action="tab" data-tab="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`).join('');
}

function bannerView() {
  if (PREVIEW) return '<p class="banner">Preview with sample data. Nothing here syncs.</p>';
  return `<p class="banner" id="offline" ${account.status === 'offline' ? '' : 'hidden'}>You're offline. Changes are kept on this device and sync when you reconnect.</p>`;
}

/* Redraw after a change from another device without losing what is being typed here. */
function refresh() {
  if (ui.check) refreshCheck();
  const el = document.activeElement, typing = app.contains(el) && el.matches('input,textarea,select');
  const inputs = () => [...app.querySelectorAll('.main input:not([type=file]),.main textarea')];
  const key = x => [x.dataset.input, x.dataset.id, x.form && x.form.dataset.form, x.name].join('|');
  const keep = typing && { key: key(el), value: el.value, start: el.selectionStart, end: el.selectionEnd };
  const drafts = inputs().filter(x => x.form && x.value).map(x => [key(x), x.value]);
  const y = window.scrollY; render(); window.scrollTo(0, y);
  inputs().forEach(x => { const d = drafts.find(([k]) => k === key(x)); if (d) x.value = d[1]; });
  if (keep) {
    const x = [...app.querySelectorAll('input,textarea,select')].find(x => key(x) === keep.key);
    if (x) { x.value = keep.value; x.focus({ preventScroll: true }); if (keep.start != null) x.setSelectionRange(keep.start, keep.end); }
  }
}

Object.assign(onClick, {
  tab(t) { ui.tab = t.dataset.tab; if (!ui.preview) ui.mtab = 'items'; ui.focusId = null; ui.tripSearch = ''; render(); window.scrollTo(0, 0); },
});

/* Drawing the page again replaces every button, so this puts the keyboard back on the one that was pressed */
function refocus(t) {
  const same = [...app.querySelectorAll(`[data-action="${t.dataset.action}"]`)].find(b => ['cat', 'd', 'm', 's'].every(k => b.dataset[k] === t.dataset[k]));
  if (same) same.focus({ preventScroll: true });
}

/* Moves an entry up or down a list, sliding the rows to their new places from wherever they are now, so quick taps
   run on smoothly. With a mouse or keys, keeps the keyboard on the button that was pressed. */
function move(list, id, by, action) {
  const rows = () => [...app.querySelectorAll('[data-row]')], was = new Map(rows().map(r => [r.dataset.row, r.getBoundingClientRect().top]));
  const i = list.findIndex(x => x.id === id); if (!list[i + by]) return;
  [list[i], list[i + by]] = [list[i + by], list[i]]; save(); render();
  const b = app.querySelector(`[data-action="${action}"][data-id="${id}"]`); if (b && !b.disabled && !matchMedia('(hover: none)').matches) b.focus({ preventScroll: true });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  rows().map(r => [r, was.get(r.dataset.row) - r.getBoundingClientRect().top]).forEach(([r, from]) => {
    if (!from) return;
    const mine = r.dataset.row === id; r.classList.toggle('moving', mine);
    r.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => r.classList.remove('moving');
  });
}

/* ---------- icons ---------- */
const I = {
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  remove:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>',
  trip:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4 12h16"/></svg>',
  left:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5l1.5 1.5L8.5 5M12 6.5h8M12 12.5h8M12 18.5h8"/><circle cx="6" cy="12.5" r="1.6"/><circle cx="6" cy="18.5" r="1.6"/></svg>',
  list:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  bin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  cross:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  pencil:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19 4 20zM14 6.5l3.5 3.5"/></svg>',
  chev:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
};
