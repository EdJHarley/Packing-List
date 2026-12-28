/* The Trip page: trip setup, the packing list, ticks, quantities for this trip, and starting a new trip. */
'use strict';

function tripView() {
  if (!S.items.length && !S.trip.extras.length) return `<div class="empty"><p>Your master list is empty. Add the things you pack, then come back here to tick them off.</p><button class="btn primary" data-action="tab" data-tab="master">Open master list</button>${templateOffer()}</div>`;
  const items = shownItems();
  const packed = items.filter(it => st(it.id).packed).length;
  const bedOnly = items.filter(it => st(it.id).bed && !st(it.id).packed).length;
  const pct = n => items.length ? (n / items.length * 100).toFixed(1) : 0;
  const groups = {};
  items.forEach(it => (groups[groupFor(it)] ||= []).push(it));
  const order = ['_ess', ...S.categories.map(c => c.id), '_none', '_extra'].filter(k => groups[k]);
  const nnItems = allTripItems().filter(it => inTrip(it) && st(it.id).nn).sort(byName);
  const gname = k => k === '_ess' ? 'Essentials' : k === '_extra' ? 'Just for this trip' : catName(k);
  const gstyle = k => k === '_ess' ? '--cc:var(--green)' : k === '_extra' ? '--cc:var(--blue)' : cc(k);
  return `<div class="trip">
    <input class="trip-name" data-input="tripname" value="${esc(S.trip.name)}" placeholder="Name this trip" aria-label="Trip name">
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
  </section>
  <div class="trip-list">
  <div class="list" id="triplist">
    ${order.length ? order.map(k => {
      const coll = !!folded[k]; const g = groups[k]; const done = g.filter(it => st(it.id).packed).length;
      return `<section class="group sheet" aria-label="${esc(gname(k))}">
      <button class="ghead" style="${gstyle(k)}" data-action="collapse" data-g="${k}" aria-expanded="${!coll}">
        <span class="gt">${I.chev}<span class="dot"></span><span class="gn"><h3>${esc(gname(k))}</h3><span class="gc num${done === g.length ? ' all' : ''}">${done === g.length ? 'All packed' : `${done} of ${g.length}`}</span></span></span><span class="col">On bed</span><span class="col">Packed</span><span></span>
      </button>
      ${coll ? '' : g.map(rowHtml).join('')}
    </section>`; }).join('') : `<div class="empty"><p>No essentials yet. Pick the categories this trip needs above.</p></div>`}
  </div>
  <form class="quickadd" data-form="quickadd">
    <input class="input" name="name" placeholder="Add something just for this trip" aria-label="Add an item just for this trip" autocomplete="off">
    <button class="btn">Add</button>
  </form>
  <p class="quickadd-note">Items added here disappear when you start a new trip. To keep an item for every trip, add it in the master list.</p>
  ${nnItems.length ? `<details class="nnsec" data-toggle="nn" ${ui.nnOpen ? 'open' : ''}><summary>${I.chev}<span>Not needed for this trip (${nnItems.length})</span></summary>
    <div class="sheet">${nnItems.map(it => `<div class="nnrow"><span>${esc(it.name)}</span><button class="btn small" data-action="restore" data-id="${it.id}">Bring back</button></div>`).join('')}</div>
  </details>` : ''}
  <div class="trip-actions">
    <button class="btn" data-action="newtrip">Start a new trip</button>
    <span class="kbd-hint">Keys: <kbd>↑</kbd><kbd>↓</kbd> move, <kbd>B</kbd> on bed, <kbd>P</kbd> packed, <kbd>+</kbd><kbd>−</kbd> quantity, <kbd>N</kbd> not needed</span>
  </div></div></div>`;
}

/* Phones only: the chosen categories in one line, which opens and closes the choices */
function catsLine() {
  const names = S.trip.cats.filter(id => id === '_none' ? hasUncat() : cat(id)).sort((a, b) => (a === '_none') - (b === '_none') || catOrder(a) - catOrder(b)).map(catName);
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
    <div class="iname"><span class="nm">${esc(it.name)}</span>${stepper}${it.note ? `<div class="note">${esc(it.note)}</div>` : ''}</div>
    <button class="tick bed" data-action="bed" data-id="${it.id}" aria-pressed="${s.bed}" aria-label="On bed: ${esc(it.name)}">${I.check}</button>
    <button class="tick packed" data-action="packed" data-id="${it.id}" aria-pressed="${s.packed}" aria-label="Packed: ${esc(it.name)}">${I.check}</button>
    <button class="nn" data-action="nn" data-id="${it.id}" title="${it.extra ? 'Remove from this trip' : 'Not needed for this trip'}" aria-label="${it.extra ? 'Remove' : 'Not needed for this trip'}: ${esc(it.name)}">${I.remove}</button>
  </div>`;
}

function catChips(selected, action) {
  const counts = id => S.items.filter(it => id === '_none' ? !itemCats(it).length && !it.essential : it.cats.includes(id)).length;
  const ids = [...S.categories.map(c => c.id), ...(hasUncat() ? ['_none'] : [])];
  const all = ids.every(id => selected.includes(id));
  return `<div class="chips" role="group" aria-label="Categories for this trip">
    <span class="chip locked" title="Essential items are on every trip">Essentials, always included</span>
    ${ids.map(id => `<button type="button" class="chip" style="${cc(id)}" data-action="${action}" data-cat="${id}" aria-pressed="${selected.includes(id)}"><span class="dot"></span>${esc(catName(id))}<span class="n num">${counts(id)}</span></button>`).join('')}
    <button type="button" class="chip all" data-action="${action}" data-cat="_all" aria-pressed="${all}">${all ? 'Clear all' : 'Select all'}</button>
  </div>`;
}

function toggleCatList(list, c) {
  if (c !== '_all') return toggleIn(list, c);
  const ids = [...S.categories.map(x => x.id), ...(hasUncat() ? ['_none'] : [])];
  return ids.every(id => list.includes(id)) ? [] : ids;
}

function setTick(id, kind) {
  const s = st(id);
  if (kind === 'bed') { s.bed = !s.bed; if (!s.bed) s.packed = false; }
  if (kind === 'packed') { s.packed = !s.packed; if (s.packed) s.bed = true; }
  ui.focusId = id; save(); render();
}

function changeQty(id, d) {
  const it = allTripItems().find(i => i.id === id); if (!it) return;
  const q = qtyOf(it); if (q == null) return;
  st(id).qty = Math.max(1, q + d); ui.focusId = id; save(); render();
}

function markNN(id) {
  const it = allTripItems().find(i => i.id === id);
  const rows = [...app.querySelectorAll('.list .row')]; const idx = rows.findIndex(r => r.dataset.id === id);
  ui.focusId = (rows[idx + 1] || rows[idx - 1] || {}).dataset?.id || null;
  if (it.extra) {
    const pos = S.trip.extras.findIndex(e => e.id === id); const [ex] = S.trip.extras.splice(pos, 1); const prev = { ...st(id) };
    save(); render();
    toast(`${it.name} removed from this trip`, () => { S.trip.extras.splice(pos, 0, ex); S.trip.states[id] = prev; ui.focusId = id; save(); render(); });
    return;
  }
  const s = st(id); const prev = { ...s };
  s.nn = true; s.bed = false; s.packed = false;
  save(); render();
  toast(`${it.name} marked not needed`, () => { S.trip.states[id] = prev; ui.focusId = id; save(); render(); });
}

function newTripModal() {
  const n = ui.nt;
  const ticks = Object.values(S.trip.states).filter(s => s.bed || s.packed).length;
  const nn = Object.values(S.trip.states).filter(s => s.nn).length;
  return `<h2>Start a new trip</h2><p class="lead">This clears ${ticks} ticked item${ticks === 1 ? '' : 's'}, brings back ${nn} not-needed item${nn === 1 ? '' : 's'}, and removes ${S.trip.extras.length} item${S.trip.extras.length === 1 ? '' : 's'} added just for this trip. Your master list stays as it is.</p>
    <div class="field"><label for="tname">Trip name (optional)</label><input class="input" id="tname" value="${esc(n.name)}" placeholder="e.g. Peak District, May"></div>
    <div class="field"><span class="label">Nights</span><span class="stepper big">
      <button type="button" data-action="ntnights" data-d="-1" ${n.nights <= 0 ? 'disabled' : ''} aria-label="One fewer night">−</button><span class="val num">${n.nights}</span><button type="button" data-action="ntnights" data-d="1" aria-label="One more night">+</button></span></div>
    <div class="field"><span class="label">Categories for this trip</span>${catChips(n.cats, 'ntcat')}</div>
    <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn primary" data-action="confirmnewtrip">Start new trip</button></div>`;
}

Object.assign(onClick, {
  tripcat(t) { S.trip.cats = toggleCatList(S.trip.cats, t.dataset.cat); save(); render(); refocus(t); },
  catsopen(t) { ui.catsOpen = !ui.catsOpen; render(); refocus(t); },
  nights(t) { S.trip.nights = Math.max(0, S.trip.nights + Number(t.dataset.d)); save(); render(); refocus(t); },
  collapse(t) { const g = t.dataset.g; folded[g] = !folded[g]; write(LOOK_KEY, folded); render(); const b = app.querySelector(`.ghead[data-g="${g}"]`); if (b) b.focus({ preventScroll: true }); },
  bed(t, id, a) { setTick(id, a); },
  packed(t, id, a) { setTick(id, a); },
  qty(t, id) { changeQty(id, Number(t.dataset.d)); },
  qtyreset(t, id) { delete st(id).qty; save(); render(); },
  nn(t, id) { markNN(id); },
  restore(t, id) { st(id).nn = false; ui.nnOpen = true; save(); render(); toast('Back on the list'); },
  newtrip() { ui.nt = { name: '', nights: 3, cats: [] }; openModal(newTripModal()); },
  ntnights(t) { const n = document.getElementById('tname'); ui.nt.name = n ? n.value : ui.nt.name; ui.nt.nights = Math.max(0, ui.nt.nights + Number(t.dataset.d)); setModal(newTripModal()); },
  ntcat(t) { const n = document.getElementById('tname'); ui.nt.name = n ? n.value : ui.nt.name; ui.nt.cats = toggleCatList(ui.nt.cats, t.dataset.cat); setModal(newTripModal()); },
  confirmnewtrip() {
    const name = (document.getElementById('tname') || {}).value || '';
    S.trip = { id: uid(), name: name.trim(), nights: ui.nt.nights, cats: ui.nt.cats, states: {}, extras: [] }; folded = {}; write(LOOK_KEY, folded); ui.nnOpen = false; ui.focusId = null;
    save(); closeModal(); render(); window.scrollTo(0, 0); toast('New trip started');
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
  tripname(t) { S.trip.name = t.value; save(); },
});

document.addEventListener('toggle', e => { if (e.target.dataset?.toggle === 'nn') ui.nnOpen = e.target.open; }, true);

/* keyboard: rows on the trip page, and Escape for dialogs */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modalRoot.innerHTML) { closeModal(); return; }
  const row = document.activeElement?.closest?.('.row');
  if (!row || e.ctrlKey || e.metaKey || e.altKey || modalRoot.innerHTML || e.target.matches('input,textarea,select')) return;
  const rows = [...app.querySelectorAll('.list .row')]; const i = rows.indexOf(row); const id = row.dataset.id;
  const k = e.key.toLowerCase();
  if (k === 'arrowdown' || k === 'arrowup') { e.preventDefault(); const n = rows[i + (k === 'arrowdown' ? 1 : -1)]; if (n) { n.focus(); n.scrollIntoView({ block: 'nearest' }); ui.focusId = n.dataset.id; } }
  else if (k === 'b') setTick(id, 'bed');
  else if (k === 'p') setTick(id, 'packed');
  else if (k === 'n') markNN(id);
  else if (k === '+' || k === '=') changeQty(id, 1);
  else if (k === '-') changeQty(id, -1);
});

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
  r.style.transition = ''; r.style.transform = ''; r.style.background = '';
  if (dx < -80) markNN(r.dataset.id);
});
