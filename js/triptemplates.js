/* Trip templates: a trip's setup saved to start later trips from. Not the master list template, which is in template.js.
   S.templates   [{ id, name, nights, cats, items: { itemId: { nn, add, qty } }, extras: [{ name, qty }] }]
                 items: only what differs from the categories and quantity rules. Ticks are never kept.
   A trip's `from` is the template it was made from or last saved to. Changing a template never changes a trip.
   A template can still name items and categories that were deleted since. tidySetup leaves those out. */
'use strict';

const MAX_TEMPLATES = 20;
const templateById = id => S.templates.find(x => x.id === id);
const templatesByName = () => [...S.templates].sort(byName);
const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* A setup without anything that no longer exists or makes no difference on a trip of this many nights.
   A trip-only item that has since gone on the master list becomes that item. */
function tidySetup({ cats, items, extras }, nights) {
  const out = { cats: S.categories.map(c => c.id).filter(id => cats.includes(id)), items: {}, extras: [] }, all = { ...items };
  extras.forEach(e => {
    const it = S.items.find(i => sameText(i.name, e.name));
    if (it) all[it.id] = { ...e, ...all[it.id], add: true }; else out.extras.push({ name: e.name, ...(e.qty > 1 && { qty: e.qty }) });
  });
  S.items.forEach(it => {
    const s = all[it.id] || {}, keep = {};
    if (s.nn) keep.nn = true;
    if (s.add && !inTrip(it, { cats: out.cats, states: {} })) keep.add = true;
    if (s.qty != null && s.qty !== defaultQty(it, nights)) keep.qty = s.qty;
    if (Object.keys(keep).length) out.items[it.id] = keep;
  });
  return out;
}

const setupOf = t => tidySetup({ cats: t.cats, items: t.states, extras: t.extras.filter(e => !t.states[e.id]?.nn).map(e => ({ name: e.name, qty: t.states[e.id]?.qty })) }, t.nights);

/* How many items were added to this trip, and how many removed, since the template. Quantities and nights don't count. */
function itemChanges(t, tpl) {
  const names = ({ cats, items, extras }) => new Set([...S.items.filter(it => inTrip(it, { cats, states: items }) && !items[it.id]?.nn).map(it => it.id), ...extras.map(e => `x ${e.name.trim().toLowerCase()}`)]);
  const now = names(setupOf(t)), was = names(tidySetup(tpl, t.nights)), missing = (a, b) => [...a].filter(x => !b.has(x)).length;
  return { added: missing(now, was), removed: missing(was, now) };
}

function tripFromTemplate(tpl, { name, nights, cats }) {
  const { items, extras } = tidySetup({ ...tpl, cats }, nights), t = newTrip({ name, nights, cats });
  const state = s => ({ bed: false, packed: false, nn: false, ...s });
  Object.entries(items).forEach(([id, s]) => { t.states[id] = state({ ...s, ...(s.nn && { out: true }) }); });
  t.extras = extras.map(({ name, qty }) => { const id = 'x' + uid(); if (qty) t.states[id] = state({ qty }); return { id, name }; });
  t.from = tpl.id; return t;
}

/* ---------- on the Trip page ---------- */
function templateLine() {
  const tpl = templateById(S.trip.from), { added, removed } = tpl ? itemChanges(S.trip, tpl) : {};
  const since = [added && `${plural(added, 'item')} added`, removed && `${added ? removed : plural(removed, 'item')} removed`].filter(Boolean).join(', ');
  return `<div class="tplline">${tpl ? `<span>From <b>${esc(tpl.name)}</b>${since ? `: ${since}` : ''}</span>` : ''}${since ? `<button class="btn quiet small go" data-action="updatetpl" data-id="${tpl.id}">Update trip template</button>` : ''}<button class="btn quiet small" data-action="savetpl">${tpl ? 'Save as new' : 'Save as trip template'}</button></div>`;
}

function saveTemplateModal() {
  const tpl = templateById(S.trip.from), typed = tpl ? '' : S.trip.name;
  return `<form data-form="triptpl" autocomplete="off"><h2>${tpl ? 'Save to a trip template' : 'Save as a trip template'}</h2>
    <p class="lead">Keeps this trip's categories, nights, quantities, trip-only items and what's not needed. Ticks aren't kept, and your other trips don't change.</p>
    ${tpl ? `<div class="tplupdate"><span>This trip came from <b>${esc(tpl.name)}</b>.</span><button type="button" class="btn primary" data-action="updatetpl" data-id="${tpl.id}">Update it</button></div>` : ''}
    <div class="field"><label for="tplname">${tpl ? 'Or save as a new trip template' : 'Name'}</label><input class="input" id="tplname" name="name" maxlength="100" value="${esc(typed)}" placeholder="e.g. Beach week" required></div>
    <div class="actions"><button type="button" class="btn quiet" data-action="closemodal">Cancel</button><button class="btn${tpl ? '' : ' primary'}">${tpl ? 'Save as new' : 'Save'}</button></div></form>`;
}

/* ---------- in the New trip pop-up ---------- */
function templatePicker() {
  if (!S.templates.length) return '';
  const chip = (id, name) => `<button type="button" class="chip" data-action="nttpl" data-id="${id}" aria-pressed="${(ui.nt.tpl || '') === id}">${esc(name)}</button>`;
  return `<div class="field"><span class="label">Start from</span><div class="chips tplpick" role="group" aria-label="Start from">${chip('', 'Blank trip')}${templatesByName().map(x => chip(x.id, x.name)).join('')}</div>${templateSummary()}</div>`;
}

function templateSummary() {
  const tpl = templateById(ui.nt.tpl); if (!tpl) return '';
  const { items, extras } = tidySetup({ ...tpl, cats: ui.nt.cats }, ui.nt.nights), n = k => Object.values(items).filter(s => s[k]).length;
  const parts = [n('nn') && `${plural(n('nn'), 'item')} marked not needed`, n('add') && `${plural(n('add'), 'extra item')} from your master list`, extras.length && plural(extras.length, 'trip-only item'), n('qty') && `${plural(n('qty'), 'quantity').replace('quantitys', 'quantities')} set`].filter(Boolean);
  return parts.length ? `<p class="help tplsum">Includes ${parts.join(', ')}.</p>` : '';
}

/* ---------- in Settings ---------- */
const templatesSection = () => `<section class="sect"><h2>Trip templates</h2><p>${S.templates.length ? 'Pick one when you add a trip. To change what is in one, change a trip made from it and save.' : 'Save a trip’s setup on the Trip page, then start new trips from it.'}</p>
    ${S.templates.length ? `<div class="sheet">${templatesByName().map(x => `<div class="catrow tplrow"><input class="input" data-input="tplname" data-id="${x.id}" value="${esc(x.name)}" maxlength="100" aria-label="Trip template name"><button class="iconbtn del" data-action="deltpl" data-id="${x.id}" aria-label="Delete ${esc(x.name)}">${I.bin}</button></div>`).join('')}</div>` : ''}</section>`;

Object.assign(onClick, {
  savetpl() { openModal(saveTemplateModal()); },
  updatetpl(t, id) {
    const tpl = templateById(id), trip = S.trip; if (!tpl || trip.from !== id) { closeModal(); return; }
    const was = { ...tpl }; Object.assign(tpl, setupOf(trip), { nights: trip.nights });
    save(); closeModal(); render();
    toast(`${tpl.name} updated`, () => { const now = templateById(id); if (now) { Object.assign(now, was); save(); render(); } });
  },
  nttpl(t, id) {
    const tpl = templateById(id); keepNewTrip();
    ui.nt.tpl = tpl ? id : ''; ui.nt.cats = tpl ? tidySetup(tpl, tpl.nights).cats : []; ui.nt.nights = tpl ? tpl.nights : 3;
    setModal(newTripModal()); modalRoot.querySelector('.tplpick [aria-pressed="true"]').focus();
  },
  deltpl(t, id) {
    const gone = templateById(id); if (!gone) return;
    S.templates = S.templates.filter(x => x !== gone); save(); render();
    toast(`${gone.name} deleted. Trips made from it stay.`, () => { if (!templateById(id)) { S.templates.push(gone); save(); render(); } });
  },
});

Object.assign(onSubmit, {
  triptpl(v) {
    const name = v('name').trim(); if (!name) return;
    if (S.templates.some(x => sameText(x.name, name))) { toast('You already have a trip template with that name'); return; }
    if (S.templates.length >= MAX_TEMPLATES) { toast(`You can have ${MAX_TEMPLATES} trip templates. Delete one in Settings first.`); return; }
    const tpl = { id: 'tpl' + uid(), name, nights: S.trip.nights, ...setupOf(S.trip) };
    S.templates.push(tpl); S.trip.from = tpl.id; save(); closeModal(); render(); toast(`${name} saved. Pick it when you add a trip.`);
  },
});

Object.assign(onChange, {
  tplname(t) {
    const name = t.value.trim(), tpl = templateById(t.dataset.id); if (!tpl) return;
    if (name && S.templates.some(x => x !== tpl && sameText(x.name, name))) { toast('Another trip template has that name'); t.value = tpl.name; }
    else if (name) { tpl.name = name; save(); } else t.value = tpl.name;
  },
});
