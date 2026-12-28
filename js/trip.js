/* The Trip page: trip setup, the packing list, ticks, quantities for this trip, and adding, switching and deleting trips.
   The Left to pack page and the Check pop-up are in left.js. */
'use strict';

/* What the Trip and Left to pack pages show when there is no trip to open, or '' */
function noTripView() {
  if (!S.items.length && !S.trip.extras.length && !S.others.length) return `<div class="empty"><p>Your master list is empty. Add the things you pack, then come back here to tick them off.</p><button class="btn primary" data-action="tab" data-tab="master">Open master list</button>${templateOffer()}</div>`;
  return trips().length ? '' : `<div class="empty"><p>You have no trips. Add one to start packing.</p><button class="btn primary" data-action="newtrip">New trip</button></div>`;
}

function tripView() {
  const none = noTripView(); if (none) return none;
  const items = shownItems();
  const packed = items.filter(it => st(it.id).packed).length;
  const bedOnly = items.filter(it => st(it.id).bed && !st(it.id).packed).length;
  const pct = n => items.length ? (n / items.length * 100).toFixed(1) : 0;
  return `${keysHint()}${tripsBar()}<div class="trip${tripQuery() ? ' searching' : ''}">
    <div class="trip-head"><input class="trip-name" data-input="tripname" data-id="${S.trip.id}" value="${esc(S.trip.name)}" placeholder="Name this trip" aria-label="Trip name"><button class="btn checkbtn" data-action="check" aria-label="Check what's left to pack">${I.check}Check</button><button class="iconbtn del" data-action="deltrip" title="Delete this trip" aria-label="Delete this trip">${I.bin}</button></div>
  <div class="tripsearch"><input class="input" type="search" data-input="tripsearch" value="${esc(ui.tripSearch)}" placeholder="Search this trip" aria-label="Search this trip" enterkeyhint="search" autocomplete="off"><button class="iconbtn" data-action="cleartripsearch" aria-label="Clear search">${I.cross}</button></div>
  <section class="setup" aria-label="Trip setup">
      <div class="nights"><span class="label" id="nights-l">Nights</span>
        <span class="stepper big" role="group" aria-labelledby="nights-l">
          <button data-action="nights" data-d="-1" aria-label="One fewer night" ${S.trip.nights <= 0 ? 'disabled' : ''}>−</button>
          <span class="val num" aria-live="polite">${S.trip.nights}</span>
          <button data-action="nights" data-d="1" aria-label="One more night">+</button>
        </span></div>
  <div class="progress">
    <span class="count num">${items.length && packed === items.length ? '<span class="done-note">Everything is packed.</span>' : `<b>${packed}</b> of ${items.length} items packed`}</span>
    <div class="bar" role="progressbar" aria-label="Packed" aria-valuenow="${Math.round(pct(packed))}" aria-valuemin="0" aria-valuemax="100"><i class="p" style="width:${pct(packed)}%"></i><i class="b" style="width:${pct(bedOnly)}%"></i></div>
    <div class="legend"><span><i class="p"></i>${packed} packed</span><span><i class="b"></i>${bedOnly} on the bed</span></div>
  </div>
    <div class="cats-pick"><span class="label">Categories for this trip</span>${catsLine()}${catChips(S.trip.cats, 'tripcat')}</div>
    ${templateLine()}
  </section>
  <div class="trip-list">
  <div class="list" id="triplist">${tripListHtml()}</div>
  <form class="quickadd" data-form="quickadd">
    <input class="input" name="name" placeholder="Add something just for this trip" aria-label="Add an item just for this trip" autocomplete="off">
    <button class="btn">Add</button>
  </form>
  <p class="quickadd-note">Items added here are only on this trip. To have an item on every trip, add it in the master list.</p>
  <div id="nnlist">${notNeededHtml()}</div>
  </div></div>`;
}

/* ---------- the list, and searching it ---------- */
const tripQuery = () => ui.tripSearch.trim().toLowerCase();

function tripListHtml() {
  const q = tripQuery(), groups = tripGroups(shownItems().filter(it => matches(it, q)));
  if (!groups.length) return `<div class="empty"><p>${q ? `Nothing on this trip matches “${esc(ui.tripSearch.trim())}”.` : 'No essentials yet. Pick the categories this trip needs above.'}</p></div>`;
  return groups.map(([k, g]) => {
    const coll = !!folded[k] && !q; const done = g.filter(it => st(it.id).packed).length; // a search shows what it finds, folded or not
    return `<section class="group sheet" data-g="${k}" aria-label="${esc(groupName(k))}">
      <div class="gtop"><button class="ghead" style="${groupStyle(k)}" data-action="collapse" data-g="${k}" aria-expanded="${!coll}">
        <span class="gt">${I.chev}<span class="dot"></span><span class="gn"><h3>${esc(groupName(k))}</h3>${q ? '' : `<span class="gc num${done === g.length ? ' all' : ''}">${done === g.length ? 'All packed' : `${done} of ${g.length}`}</span>`}</span></span><span class="col">On bed</span><span class="col">Packed</span><span></span>
      </button>${!q && S.trip.cats.includes(k) ? `<button class="nn catoff" data-action="catoff" data-cat="${k}" title="Take this category off this trip" aria-label="Take ${esc(groupName(k))} off this trip">${I.remove}</button>` : ''}</div>
      ${coll ? '' : g.map(rowHtml).join('')}
    </section>`; }).join('');
}

function notNeededHtml() {
  const q = tripQuery(), items = allTripItems().filter(it => inTrip(it) && st(it.id).nn && matches(it, q)).sort(byName);
  return items.length ? `<details class="nnsec" data-toggle="nn" ${ui.nnOpen || q ? 'open' : ''}><summary>${I.chev}<span>Not needed for this trip (${items.length})</span></summary>
    <div class="sheet">${items.map(it => `<div class="nnrow"><span>${esc(it.name)}<span class="tags">${itemTags(it)}</span></span><button class="btn small" data-action="restore" data-id="${it.id}">Bring back</button></div>`).join('')}</div>
  </details>` : '';
}

/* Redraws only what was found, so the search box keeps the keyboard */
function showTripSearch() {
  document.getElementById('triplist').innerHTML = tripListHtml(); document.getElementById('nnlist').innerHTML = notNeededHtml();
  app.querySelector('.trip').classList.toggle('searching', !!tripQuery());
}

/* Computers only: the keyboard shortcuts, handled at the end of this file */
function keysHint() {
  const keys = [[['Q'], 'on bed'], [['E'], 'packed'], [['W'], 'previous category'], [['S'], 'next category'], [['↑', '↓'], 'move'], [['+', '−'], 'quantity'], [['N'], 'not needed']];
  return `<p class="kbd-hint" aria-label="Keyboard shortcuts">${keys.map(([k, does]) => `<span>${k.map(x => `<kbd>${x}</kbd>`).join('')} ${does}</span>`).join('')}</p>`;
}

/* Phones only: the chosen categories in one line, which opens and closes the choices */
function catsLine() {
  const names = S.trip.cats.filter(cat).sort((a, b) => catOrder(a) - catOrder(b)).map(catName);
  const line = names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ') || 'Only essentials so far';
  return `<button class="catsopen" data-action="catsopen" aria-expanded="${ui.catsOpen}"><span><b>Categories for this trip</b><small>${esc(line)}</small></span>${I.chev}</button>`;
}

function rowHtml(it) {
  const s = st(it.id); const q = qtyOf(it);
  const stepper = q == null ? '' : `<span class="stepper" role="group" aria-label="How many ${esc(it.name)}">
      <button data-action="qty" data-d="-1" data-id="${it.id}" aria-label="Fewer ${esc(it.name)}" ${q <= 1 ? 'disabled' : ''}>−</button>
      <span class="val num">${q}</span>
      <button data-action="qty" data-d="1" data-id="${it.id}" aria-label="More ${esc(it.name)}">+</button></span>
      ${s.qty != null && !it.extra && s.qty !== defaultQty(it) ? `<button class="btn quiet small qreset" data-action="qtyreset" data-id="${it.id}">Reset to ${defaultQty(it)}</button>` : ''}`;
  return `<div class="row${s.packed ? ' is-packed' : ''}" tabindex="0" data-id="${it.id}">
    <div class="iname"><span class="nm">${esc(it.name)}</span>${it.extra ? '<span class="only">Trip only</span>' : ''}${stepper}${it.note ? `<div class="note">${esc(it.note)}</div>` : ''}<button class="rowedit" data-action="${it.extra ? 'extra' : 'tripitem'}" data-id="${it.id}" aria-haspopup="dialog" title="Edit" aria-label="Edit ${esc(it.name)}">${I.pencil}</button></div>
    <button class="tick bed" data-action="bed" data-id="${it.id}" aria-pressed="${s.bed}" aria-label="On bed: ${esc(it.name)}">${I.check}</button>
    <button class="tick packed" data-action="packed" data-id="${it.id}" aria-pressed="${s.packed}" aria-label="Packed: ${esc(it.name)}">${I.check}</button>
    <button class="nn" data-action="nn" data-id="${it.id}" title="${it.extra ? 'Remove from this trip' : 'Not needed for this trip'}" aria-label="${it.extra ? 'Remove' : 'Not needed for this trip'}: ${esc(it.name)}">${I.remove}</button>
  </div>`;
}

function catChips(selected, action) {
  const counts = id => S.items.filter(it => it.cats.includes(id)).length;
  const ids = S.categories.map(c => c.id);
  const all = ids.every(id => selected.includes(id));
  return `<div class="chips" role="group" aria-label="Categories for this trip">
    <span class="chip locked" title="Essential items are on every trip">Essentials, always included</span>${hasUncat() ? '\n    <span class="chip locked plain" title="Items without a category are on every trip">Uncategorised, always included</span>' : ''}
    ${ids.map(id => `<button type="button" class="chip" style="${cc(id)}" data-action="${action}" data-cat="${id}" aria-pressed="${selected.includes(id)}"><span class="dot"></span>${esc(catName(id))}<span class="n num">${counts(id)}</span></button>`).join('')}
    <button type="button" class="chip all" data-action="${action}" data-cat="_all" aria-pressed="${all}">${all ? 'Clear all' : 'Select all'}</button>
  </div>`;
}

function toggleCatList(list, c) {
  if (c !== '_all') return toggleIn(list, c);
  const ids = S.categories.map(x => x.id);
  return ids.every(id => list.includes(id)) ? [] : ids;
}

/* The row after this one, or the one before if it is the last */
function rowBeside(id) {
  const ids = [...app.querySelectorAll('.list .row')].filter(r => r.dataset.id === id || !r.matches('.leaving')).map(r => r.dataset.id), i = ids.indexOf(id);
  return ids[i + 1] || ids[i - 1] || null;
}
/* For Undo: changes the trip that is open now, even if another one is open by then */
function undoOnTrip(id, change) {
  const tid = S.trip.id;
  return () => { const t = trips().find(x => x.id === tid); if (!t) return; change(t); ui.focusId = id; save(); render(); };
}

function setTick(id, kind) {
  const s = st(id), prev = { ...s };
  if (kind === 'bed') { s.bed = !s.bed; if (!s.bed) s.packed = false; }
  if (kind === 'packed') { s.packed = !s.packed; if (s.packed) s.bed = true; }
  const gone = ui.tab === 'left' && s.packed; // it leaves the Left to pack page
  ui.focusId = gone ? rowBeside(id) : id; save();
  if (!gone) { render(); if (kind === 'packed' && s.packed) rowOf(id)?.classList.add('justpacked'); return; }
  rowOf(id)?.querySelectorAll('.tick').forEach(b => b.setAttribute('aria-pressed', true)); leaveRows([id]);
  toast(`${allTripItems().find(i => i.id === id).name} packed`, undoOnTrip(id, t => { t.states[id] = prev; }));
}

function changeQty(id, d) {
  const it = allTripItems().find(i => i.id === id); if (!it) return;
  const q = qtyOf(it); if (q == null) return;
  st(id).qty = Math.max(1, q + d); ui.focusId = id; save(); render();
}

function markNN(id) {
  const it = allTripItems().find(i => i.id === id);
  ui.focusId = rowBeside(id);
  if (it.extra) {
    const pos = S.trip.extras.findIndex(e => e.id === id); const [ex] = S.trip.extras.splice(pos, 1); const prev = { ...st(id) };
    save(); leaveRows([id]);
    toast(`${it.name} removed from this trip`, undoOnTrip(id, t => { t.extras.splice(pos, 0, ex); t.states[id] = prev; }));
    return;
  }
  const s = st(id); const prev = { ...s };
  s.nn = true; s.bed = false; s.packed = false;
  save(); leaveRows([id]);
  toast(`${it.name} marked not needed`, undoOnTrip(id, t => { t.states[id] = prev; }));
}

/* ---------- several trips ---------- */
const tripName = t => t.name.trim() || 'Unnamed trip';
const isUnused = t => !t.name.trim() && !t.cats.length && !t.extras.length && !Object.values(t.states).some(s => s.bed || s.packed || s.nn || s.add || s.qty != null);

function tripProgress(t) {
  const items = allTripItems(t).filter(it => inTrip(it, t) && !t.states[it.id]?.nn);
  return `${items.filter(it => t.states[it.id]?.packed).length} of ${items.length} packed`;
}

function tripsBar() {
  return `<nav class="trips" aria-label="Your trips">
    ${trips().map(t => `<button class="tripbtn" data-action="opentrip" data-id="${t.id}" ${t === S.trip ? 'aria-current="true"' : ''}><b>${esc(tripName(t))}</b><small class="num">${tripProgress(t)}</small></button>`).join('')}
    <button class="tripbtn new" data-action="newtrip">${I.plus}<b>New trip</b></button>
  </nav>`;
}

/* Makes t the open trip. keep: whether the trip that was open stays in the list. */
function showTrip(t, keep) {
  S.others = [...S.others.filter(x => x.id !== t.id), ...(keep && S.trip.id !== PackingSync.NO_TRIP ? [S.trip] : [])];
  S.trip = t; ui.focusId = null; ui.nnOpen = false; ui.catsOpen = false; ui.tripSearch = '';
}

function deleteTrip(id) {
  const gone = trips().find(t => t.id === id); if (!gone) { closeModal(); return; }
  const wasOpen = gone === S.trip, list = trips(), i = list.indexOf(gone);
  if (wasOpen) showTrip(list[i + 1] || list[i - 1] || PackingSync.noTrip(), false);
  else S.others = S.others.filter(t => t !== gone);
  save(); closeModal(); render(); window.scrollTo(0, 0);
  toast(`${tripName(gone)} deleted`, () => {
    if (trips().some(t => t.id === id)) return;
    if (wasOpen) showTrip(gone, !isUnused(S.trip)); else S.others.push(gone);
    save(); render();
  });
}

const newTrip = ({ name, nights, cats }) => ({ id: uid(), at: Math.max(Date.now(), ...trips().map(t => (t.at || 0) + 1)), name, nights, cats, states: {}, extras: [] });

/* Keeps the name typed in the New trip pop-up while it is redrawn */
function keepNewTrip() { const n = document.getElementById('tname'); if (n) ui.nt.name = n.value; }

function newTripModal() {
  const n = ui.nt;
  return `<h2>New trip</h2><p class="lead">${isUnused(S.trip) && !S.others.length ? 'Everything starts unticked.' : 'Everything starts unticked. Your other trips stay as they are.'}</p>
    ${templatePicker()}
    <div class="field"><label for="tname">Trip name (optional)</label><input class="input" id="tname" value="${esc(n.name)}" placeholder="${esc(templateById(n.tpl)?.name || 'e.g. Peak District, May')}"></div>
    <div class="field"><span class="label">Nights</span><span class="stepper big">
      <button type="button" data-action="ntnights" data-d="-1" ${n.nights <= 0 ? 'disabled' : ''} aria-label="One fewer night">−</button><span class="val num">${n.nights}</span><button type="button" data-action="ntnights" data-d="1" aria-label="One more night">+</button></span></div>
    <div class="field"><span class="label">Categories for this trip</span>${catChips(n.cats, 'ntcat')}</div>
    <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn primary" data-action="confirmnewtrip">Add trip</button></div>`;
}

Object.assign(onClick, {
  tripcat(t) { S.trip.cats = toggleCatList(S.trip.cats, t.dataset.cat); save(); render(); refocus(t); },
  /* From a category's heading. Its ticks are kept, in case it comes back. */
  catoff(t) {
    const c = t.dataset.cat, g = t.closest('.group'), here = tripGroups(shownItems()).find(([k]) => k === c)[1];
    S.trip.cats = S.trip.cats.filter(x => x !== c); ui.focusId = null; save();
    const on = here.filter(it => inTrip(it)), stay = on.filter(it => groupFor(it) === c).map(it => it.id);
    const above = g.getBoundingClientRect().top; if (above < 0) window.scrollBy(0, above - parseFloat(getComputedStyle(g.querySelector('.gtop')).top)); // or the page would jump further down the list
    if (stay.length) leaveRows(here.map(it => it.id).filter(id => !stay.includes(id))); else leave([g]);
    toast(`${catName(c)} taken off this trip${on.length ? `. ${plural(on.length, 'item')} ${on.length === 1 ? 'stays, as it is' : 'stay, as they are'} essential or needed another way` : ''}`,
      undoOnTrip(null, trip => { if (cat(c) && !trip.cats.includes(c)) trip.cats.push(c); }));
  },
  cleartripsearch() { ui.tripSearch = ''; const x = app.querySelector('[data-input="tripsearch"]'); x.value = ''; showTripSearch(); x.focus({ preventScroll: true }); },
  catsopen(t) { ui.catsOpen = !ui.catsOpen; render(); refocus(t); },
  nights(t) { S.trip.nights = Math.max(0, S.trip.nights + Number(t.dataset.d)); save(); render(); refocus(t); },
  collapse(t) { const g = t.dataset.g; folded[g] = !folded[g]; write(LOOK_KEY, folded); render(); const b = app.querySelector(`.ghead[data-g="${g}"]`); if (b) b.focus({ preventScroll: true }); },
  bed(t, id, a) { setTick(id, a); },
  packed(t, id, a) { if (ui.tab !== 'left' || leftTapOk()) setTick(id, a); },
  qty(t, id) { changeQty(id, Number(t.dataset.d)); },
  qtyreset(t, id) { delete st(id).qty; save(); render(); },
  nn(t, id) { markNN(id); },
  restore(t, id) { st(id).nn = false; delete st(id).out; ui.nnOpen = true; save(); render(); toast('Back on the list'); },
  opentrip(t, id) {
    const next = S.others.find(x => x.id === id); if (!next) return;
    showTrip(next, true); save(); render(); app.querySelector('.tripbtn[aria-current]').focus({ preventScroll: true });
  },
  deltrip() {
    const t = S.trip; ui.deltrip = t.id;
    openModal(`<h2>Delete “${esc(tripName(t))}”?</h2><p class="lead">This deletes its ticks, quantities and trip-only items. Your master list${S.others.length ? ' and other trips stay' : ' stays'} as ${S.others.length ? 'they are' : 'it is'}.</p>
      <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn danger solid" data-action="confirmdeltrip">Delete trip</button></div>`);
  },
  confirmdeltrip() { deleteTrip(ui.deltrip); },
  newtrip() {
    if (trips().length >= MAX_TRIPS) { toast(`You can have ${MAX_TRIPS} trips at once. Delete one first.`); return; }
    ui.nt = { name: '', nights: 3, cats: [] }; openModal(newTripModal());
  },
  ntnights(t) { keepNewTrip(); ui.nt.nights = Math.max(0, ui.nt.nights + Number(t.dataset.d)); setModal(newTripModal()); },
  ntcat(t) { keepNewTrip(); ui.nt.cats = toggleCatList(ui.nt.cats, t.dataset.cat); setModal(newTripModal()); },
  confirmnewtrip() {
    keepNewTrip(); const { nights, cats } = ui.nt, name = ui.nt.name.trim(), tpl = templateById(ui.nt.tpl);
    showTrip(tpl ? tripFromTemplate(tpl, { name: name || tpl.name, nights, cats }) : newTrip({ name, nights, cats }), !isUnused(S.trip)); folded = {}; write(LOOK_KEY, folded);
    save(); closeModal(); render(); window.scrollTo(0, 0); toast('New trip added');
  },
});

Object.assign(onSubmit, {
  quickadd(v) {
    const name = v('name').trim(); if (!name) return;
    const id = 'x' + uid(); S.trip.extras.push({ id, name }); delete folded._extra; write(LOOK_KEY, folded); save(); render();
    toast(`${name} added to this trip only`);
    const q = app.querySelector('form[data-form="quickadd"] input'); if (q) q.focus();
  },
});

Object.assign(onInput, {
  tripsearch(t) { ui.tripSearch = t.value; ui.focusId = null; showTripSearch(); },
  tripname(t) { S.trip.name = t.value; app.querySelector('.tripbtn[aria-current] b').textContent = tripName(S.trip); save(); },
});

document.addEventListener('toggle', e => { if (e.target.dataset?.toggle === 'nn' && !tripQuery()) ui.nnOpen = e.target.open; }, true);

/* keyboard: shortcuts on the trip page (listed by keysHint), and Escape for dialogs */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modalRoot.innerHTML) { leaveModal(); return; }
  if (e.key === 'Enter' && e.target.dataset?.input === 'tripsearch') { e.target.blur(); return; } // puts the phone's keyboard away
  if (e.ctrlKey || e.metaKey || e.altKey || modalRoot.innerHTML || e.target.matches('input,textarea,select') || !document.getElementById('triplist')) return;
  const k = e.key.toLowerCase();
  if (k === 's' || k === 'w') { jumpCategory(k === 's' ? 1 : -1); return; }
  const row = document.activeElement?.closest('.row'), id = row?.dataset.id;
  if (k === 'arrowdown' || k === 'arrowup') {
    const from = row || document.activeElement?.closest('.ghead'); if (!from) return;
    e.preventDefault(); const stops = [...app.querySelectorAll('.list .row, .list .ghead')].filter(x => x === from || x.matches('.row'));
    const n = stops[stops.indexOf(from) + (k === 'arrowdown' ? 1 : -1)];
    if (n) { n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' }); ui.focusId = n.dataset.id; }
  }
  else if (!row) return;
  else if (k === 'q') setTick(id, 'bed');
  else if (k === 'e') setTick(id, 'packed');
  else if (k === 'n') markNN(id);
  else if (k === '+' || k === '=') changeQty(id, 1);
  else if (k === '-') changeQty(id, -1);
});

/* Goes to the first item of the next or previous category, or to its heading if it's folded. Starts at the top when nothing is selected. */
function jumpCategory(d) {
  const groups = [...app.querySelectorAll('#triplist .group')], i = groups.indexOf(document.activeElement?.closest('.group'));
  const g = groups[i < 0 ? 0 : i + d]; if (!g) return;
  const to = g.querySelector('.row') || g.querySelector('.ghead');
  to.focus({ preventScroll: true }); ui.focusId = to.dataset.id || null;
  const { top, bottom } = g.getBoundingClientRect(); if (top < 0 || bottom > innerHeight) g.scrollIntoView({ block: 'start' });
}

/* swipe left on a row (touch screens) to mark it not needed */
let sw = null;

app.addEventListener('touchstart', e => { const r = e.target.closest('.row'); if (!r || e.target.closest('button')) return; sw = { r, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0 }; }, { passive: true });

app.addEventListener('touchmove', e => {
  if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
  if (Math.abs(dy) > Math.abs(dx) && Math.abs(sw.dx) < 10) { sw = null; return; }
  sw.dx = Math.min(0, dx); sw.r.style.transform = `translateX(${sw.dx}px)`; sw.r.style.transition = 'none';
  sw.r.style.background = sw.dx < -80 ? 'var(--red-tint)' : '';
}, { passive: true });

app.addEventListener('touchend', () => {
  if (!sw) return; const { r, dx } = sw; sw = null;
  const off = dx < -80; // carries on sliding out while the gap closes
  r.style.transition = ''; r.style.transform = off ? 'translateX(-100%)' : ''; r.style.background = '';
  if (off) markNN(r.dataset.id);
});
