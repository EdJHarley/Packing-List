/* What still has to be packed on the open trip: the Left to pack page, and the Check pop-up on the Trip page.
   ui.check, while the pop-up is open: tid, the trip; was, how each listed item stood before it was marked there. */
'use strict';

const leftToPack = () => shownItems().filter(it => !st(it.id).packed);

/* ---------- the page ---------- */
function leftView() {
  const none = noTripView(); if (none) return none;
  const all = shownItems(), left = leftToPack(), bed = left.filter(it => st(it.id).bed).length;
  const trip = t => { const n = allTripItems(t).filter(it => inTrip(it, t) && !t.states[it.id]?.nn && !t.states[it.id]?.packed).length;
    return `<button class="tripbtn" data-action="opentrip" data-id="${t.id}" ${t === S.trip ? 'aria-current="true"' : ''}><b>${esc(tripName(t))}</b><small class="num">${n ? `${n} left` : 'Nothing left'}</small></button>`; };
  return `${keysHint()}<div class="page-head lefthead"><h1>Left to pack</h1></div>
  <nav class="trips" aria-label="Choose a trip">${trips().map(trip).join('')}</nav>
  ${left.length ? `<p class="help leftsum num" role="status">${left.length} of ${plural(all.length, 'item')} left${bed ? `, ${bed} of them on the bed` : ''}. Items leave this page once they're packed.</p>` : ''}
  <div class="list" id="triplist">${tripGroups(left).map(([k, g]) => `<section class="group sheet" aria-label="${esc(groupName(k))}">
    <div class="ghead" style="${groupStyle(k)}"><span class="gt"><span class="dot"></span><span class="gn"><h3>${esc(groupName(k))}</h3><span class="gc num">${g.length} left</span></span></span><span class="col">On bed</span><span class="col">Packed</span><span></span></div>
    ${g.map(rowHtml).join('')}</section>`).join('') || `<div class="leftdone">${all.length ? `<span class="done-note">Everything is packed.</span>Nothing is left for ${esc(tripName(S.trip))}.` : 'This trip has no items yet. Pick its categories on the Trip page.'}</div>`}</div>`;
}

/* The next row slides under the finger when one leaves, so an accidental second tap must not pack that one too */
let lastLeft = 0;
function leftTapOk() { const now = Date.now(), ok = now - lastLeft > 300; if (ok) lastLeft = now; return ok; }

/* ---------- the Check pop-up ---------- */
const MARKS = { nn: { nn: true, bed: false, packed: false }, packed: { nn: false, bed: true, packed: true } };
const markOf = id => st(id).nn ? 'nn' : st(id).packed ? 'packed' : '';

/* Everything that was left when the pop-up opened, so a marked item stays in view and can be changed back */
function checkGroups() {
  const { was } = ui.check;
  leftToPack().forEach(it => { was[it.id] ||= { ...st(it.id) }; });
  return tripGroups(allTripItems().filter(it => was[it.id] && inTrip(it)));
}

function checkModal() {
  const groups = checkGroups(), n = leftToPack().length;
  const set = (action, as, label, pressed, data, off) => `<button class="cset ${as === 'nn' ? 'nnset' : 'packset'}" data-action="${action}" data-as="${as}" ${data} aria-pressed="${pressed}" ${off ? 'disabled' : ''}>${label}</button>`;
  const row = it => {
    const m = markOf(it.id), q = qtyOf(it), about = [q > 1 ? `Quantity ${q}` : '', !m && st(it.id).bed ? q > 1 ? 'on the bed' : 'On the bed' : ''].filter(Boolean).join(', ');
    const b = (as, label) => set('checkset', as, label, m === as, `data-id="${it.id}" aria-label="${label}: ${esc(it.name)}"`);
    return `<div class="crow${m ? ' done' : ''}"><span><span class="nm">${esc(it.name)}</span>${about ? `<small>${about}</small>` : ''}</span>${b('nn', 'Not needed')}${b('packed', 'Packed')}</div>`;
  };
  const head = (k, items) => {
    const open = items.some(it => !markOf(it.id)), b = (as, label) => { const all = items.every(it => markOf(it.id) === as); return set('checkall', as, label, all, `data-g="${k}" aria-label="${label}: ${esc(groupName(k))}"`, !open && !all); };
    return `<div class="chead" style="${groupStyle(k)}"><h3><span class="dot"></span><span>${esc(groupName(k))}</span></h3>${b('nn', 'All not needed')}${b('packed', 'All packed')}</div>`;
  };
  return `<h2>Check ${esc(tripName(S.trip))}</h2><p class="lead" role="status">${n ? `${plural(n, 'item')} not packed yet.` : groups.length ? 'Nothing left to sort out.' : 'Nothing is left to pack.'}${groups.length ? ' Changes save as you go. Tap a choice again to clear it.' : ''}</p>
    ${groups.map(([k, items]) => `<section class="cgroup" aria-label="${esc(groupName(k))}">${head(k, items)}${items.map(row).join('')}</section>`).join('')}
    <div class="actions"><button class="btn primary" data-action="closemodal">Done</button></div>`;
}

function markChecked(t, ids, as) {
  ids.forEach(id => { const { bed, packed, nn } = ui.check.was[id]; Object.assign(st(id), as ? MARKS[as] : { bed, packed, nn }); });
  save(); render(); redrawCheck(t.dataset);
}

/* Keeps the place in the list, and the keyboard on the button that was pressed */
function redrawCheck({ action, as, id, g } = {}) {
  const m = modalRoot.querySelector('.modal'), y = m.scrollTop; setModal(checkModal()); m.scrollTop = y;
  const same = action && [...m.querySelectorAll(`[data-action="${action}"][data-as="${as}"]`)].find(b => b.dataset.id === id && b.dataset.g === g);
  if (same) same.focus({ preventScroll: true });
}

/* After a change from another device. If that opened another trip, this pop-up no longer fits. */
function refreshCheck() { if (ui.check.tid === S.trip.id) redrawCheck(document.activeElement?.dataset); else closeModal(); }

Object.assign(onClick, {
  check() { ui.focusId = null; ui.check = { tid: S.trip.id, was: {} }; openModal(checkModal()); },
  checkset(t, id) { markChecked(t, [id], markOf(id) === t.dataset.as ? '' : t.dataset.as); },
  /* Marks what is still open in a category, leaving choices already made. When all have this mark, clears it. */
  checkall(t) {
    const ids = checkGroups().find(([k]) => k === t.dataset.g)[1].map(it => it.id), open = ids.filter(id => !markOf(id));
    markChecked(t, open.length ? open : ids, open.length ? t.dataset.as : '');
  },
});
