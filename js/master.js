/* The Master list page: searching the list, and adding, editing and deleting items. */
'use strict';

function masterView() {
  const seg = `<div class="seg" role="tablist">
    ${[['items', `Items (${S.items.length})`], ['bulk', 'Bulk edit'], ['import', 'Import']].map(([k, l]) => `<button data-action="mtab" data-m="${k}" aria-current="${ui.mtab === k}">${l}</button>`).join('')}
  </div>`;
  let body = '';
  if (ui.mtab !== 'import') {
    body = `<div class="toolbar">
      <input class="input" type="search" data-input="search" placeholder="Search items" value="${esc(ui.search)}" aria-label="Search items">
      <select class="input" data-input="mfilter" aria-label="Filter by category">
        <option value="">All items</option>
        <option value="_ess" ${ui.mfilter === '_ess' ? 'selected' : ''}>Essentials</option>
        ${S.categories.map(c => `<option value="${c.id}" ${ui.mfilter === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
        <option value="_none" ${ui.mfilter === '_none' ? 'selected' : ''}>Uncategorised</option>
      </select>
    </div><div id="mlist">${masterBody()}</div>`;
  } else {
    body = ui.preview ? previewView() : importView();
  }
  return `<div class="page-head"><h1>Master list</h1>${ui.mtab !== 'import' ? '<button class="btn primary" data-action="additem">Add item</button>' : ''}</div>${seg}${body}`;
}

/* `under`: the group it is listed in, which needs no tag */
function itemTags(it, under) {
  const cats = itemCats(it).filter(c => c !== under);
  return (it.essential && under !== '_ess' ? '<span class="tag ess">Essential</span>' : '')
    + (cats.length ? cats.map(c => `<span class="tag" style="${cc(c)}"><span class="dot"></span>${esc(catName(c))}</span>`).join('')  : it.essential || under ? '' : '<span class="tag">Uncategorised</span>');
}

const masterBody = () => ui.mtab === 'bulk' ? bulkView() : masterList(); // bulkView is in bulk.js

/* The items that match the search and filter, plus the one with the id in `keep` */
function masterItems(keep) {
  const q = ui.search.trim().toLowerCase(), f = ui.mfilter;
  return S.items.filter(it => it.id === keep || matches(it, q)
    && (!f || (f === '_ess' ? it.essential : f === '_none' ? !itemCats(it).length : it.cats.includes(f)))).sort(byName);
}

function masterList() {
  const list = masterItems();
  if (!S.items.length) return `<div class="empty"><p>Nothing here yet. Add items one by one, or bring in a whole list from Excel.</p><button class="btn" data-action="mtab" data-m="import">Import a list</button>${templateOffer()}</div>`;
  if (!list.length) return `<div class="empty"><p>No items match.</p></div>`;
  const groups = groupItems(list, it => ui.mfilter ? [ui.mfilter] : [...(it.essential ? ['_ess'] : []), ...itemCats(it)]);
  return groups.map(([k, items]) => {
    const shut = !!mfold[k] && !ui.search.trim() && !ui.mfilter; // a search or filter always shows what it finds
    return `<section class="group sheet" aria-label="${esc(groupName(k))}"><div class="gtop"><button class="ghead mhead" style="${groupStyle(k)}" data-action="mfold" data-g="${k}" aria-expanded="${!shut}">
      <span class="gt">${I.chev}<span class="dot"></span><span class="gn"><h3>${esc(groupName(k))}</h3><span class="gc num">${items.length}</span></span></span></button>
      <button class="nn gadd" data-action="additem" data-g="${k}" aria-label="Add an item to ${esc(groupName(k))}">${I.plus}</button></div>${shut ? '' : items.map(it => masterRow(it, k)).join('')}</section>`;
  }).join('');
}

/* Items split by category, in the order set in Settings: [[group, items], ...]. keysOf gives the groups an item belongs in. */
function groupItems(list, keysOf) {
  const groups = {};
  list.forEach(it => { const keys = keysOf(it); (keys.length ? keys : ['_none']).forEach(k => (groups[k] ||= []).push(it)); });
  return ['_ess', ...S.categories.map(c => c.id), '_none'].filter(k => groups[k]).map(k => [k, groups[k]]);
}
const groupName = k => k === '_ess' ? 'Essentials' : k === '_extra' ? 'Just for this trip' : catName(k);
const groupStyle = k => k === '_ess' ? '--cc:var(--green)' : k === '_extra' ? '--cc:var(--blue)' : cc(k);
const MFOLD_KEY = LOOK_KEY + '-master';
const mfold = read(MFOLD_KEY) || {}; // groups folded on the Items tab, separately on each device

function masterRow(it, k) {
  return `<button class="mrow" data-action="edititem" data-id="${it.id}">
    <span class="mwhat"><span class="mname">${esc(it.name)}</span><span class="tags">${itemTags(it, k)}</span></span>
    <span class="mrule">${ruleOf(it).kind !== 'none' ? esc(ruleText(it)) : ''}</span>
    <span class="chev">${I.chev}</span></button>`;
}

function editModal() {
  const e = ui.edit;
  return `<form data-form="item" autocomplete="off">
    <h2>${e.id ? 'Edit item' : e.from ? 'Move to master list' : 'Add item'}</h2>
    ${e.onTrip ? '<p class="lead">This changes your master list, so it counts for every trip. To change how many you take on this trip only, use − and + in the list.</p>' : ''}
    <div class="field"><label for="ename">Name</label><input class="input" id="ename" name="name" value="${esc(e.name)}" required></div>
    <div class="field"><label for="enote">Note</label><input class="input" id="enote" name="note" value="${esc(e.note)}" placeholder="Optional, e.g. check expiry date"></div>
    <button type="button" class="switch" data-action="eess" aria-pressed="${e.essential}"><span class="knob"></span><span>Essential<small>On every trip, whatever categories you pick</small></span></button>
    <div class="field"><span class="label">How many to pack</span><div class="rules" role="group" aria-label="How many to pack">
      ${S.rules.map(r => ruleBox(r, e)).join('')}
    </div></div>
    <div class="field"><span class="label">Categories</span><div class="chips">
      ${S.categories.map(c => `<button type="button" class="chip" style="${cc(c.id)}" data-action="ecat" data-cat="${c.id}" aria-pressed="${e.cats.includes(c.id)}"><span class="dot"></span>${esc(c.name)}</button>`).join('')}
    </div>${!e.cats.length && !e.essential ? '<p class="nocat"><b>Uncategorised.</b> It shows on every trip until you pick a category.</p>' : ''}<div class="quickadd"><input class="input" name="newcat" form="newcat" value="${esc(e.newcat)}" maxlength="60" placeholder="New category" aria-label="New category name"><button class="btn" form="newcat">Add</button></div></div>
    <div class="actions">
      ${e.id ? `<button type="button" class="btn danger left${ui.confirmDelete ? ' solid' : ''}" data-action="delitem">${ui.confirmDelete ? 'Tap again to delete' : 'Delete'}</button>` : ''}
      <button type="button" class="btn quiet" data-action="closemodal">Cancel</button>
      <button class="btn primary">${e.id ? 'Save changes' : e.from ? 'Move item' : 'Add item'}</button>
    </div></form><form id="newcat" data-form="itemcat" autocomplete="off"></form>`; // its own form, so Enter adds the category and doesn't save the item
}

/* One choice under "How many to pack". "Set number" rules such as Choose each trip also hold − and + for the amount this
   item starts at on every trip. The name button is stretched over the whole box in the CSS, so buttons aren't nested. */
function ruleBox(r, e) {
  const on = ruleOf(e) === r, n = on && e.amount || r.amount;
  const pick = inner => `<button type="button" class="rulepick" data-action="erule" data-rule="${r.id}" aria-pressed="${on}">${esc(r.name)}${inner}</button>`;
  if (r.kind !== 'fixed') return pick(`<small>${describeRule(r)}</small>`);
  const step = (d, sign, label, stop) => `<button type="button" data-action="eamount" data-rule="${r.id}" data-d="${d}" aria-label="${label}" ${stop ? 'disabled' : ''}>${sign}</button>`;
  return `<div class="rulebox">${pick('')}<span class="stepper" role="group" aria-label="Usual amount for ${esc(r.name)}">${step(-1, '−', 'Fewer', n <= 1)}<span class="val num" aria-live="polite">${n}</span>${step(1, '+', 'More', n >= 99)}</span></div>`;
}

/* Keeps what is typed in the item pop-up while it is redrawn or swapped for a question */
function keepEdit() {
  const form = modalRoot.querySelector('form[data-form="item"]');
  if (form) { ui.edit.name = form.elements.name.value; ui.edit.note = form.elements.note.value; }
  ui.edit.newcat = newCatInput().value;
}
function rerenderEdit() { keepEdit(); setModal(editModal()); }

const newCatInput = () => modalRoot.querySelector('[name="newcat"]');

/* Adds the typed category to the whole list, or finds it if it exists, and puts the open item in it. False if the name can't be used. */
function addItemCat() {
  const name = newCatInput().value.trim(); if (!name) return true;
  if (isEss(name)) { toast('Use the Essential switch for that'); return false; }
  const id = ensureCat(name);
  if (!ui.edit.cats.includes(id)) ui.edit.cats = [...ui.edit.cats, id];
  newCatInput().value = ''; return true;
}

Object.assign(onClick, {
  mtab(t) { ui.mtab = t.dataset.m; ui.tab = 'master'; render(); refocus(t); },
  mfold(t) { const g = t.dataset.g; mfold[g] = !mfold[g]; write(MFOLD_KEY, mfold); document.getElementById('mlist').innerHTML = masterBody(); app.querySelector(`.mhead[data-g="${g}"]`).focus({ preventScroll: true }); },
  additem(t) { // the + on a category heading starts it in that category, the one at the top in the category filtered by
    const g = t?.dataset.g || ui.mfilter;
    ui.edit = { id: null, name: '', note: '', rule: plainRule().id, essential: g === '_ess', cats: g && !g.startsWith('_') ? [g] : [] }; openModal(editModal());
  },
  edititem(t, id) { const it = S.items.find(i => i.id === id); ui.edit = { ...it, cats: [...it.cats] }; openModal(editModal()); },
  tripitem(t, id) { ui.focusId = null; onClick.edititem(t, id); ui.edit.onTrip = true; setModal(editModal()); }, // the pencil on the Trip and Left to pack pages
  ecat(t) { ui.edit.cats = toggleIn(ui.edit.cats, t.dataset.cat); rerenderEdit(); },
  eess() { ui.edit.essential = !ui.edit.essential; rerenderEdit(); },
  erule(t) { if (ruleOf(ui.edit).id !== t.dataset.rule) setAmount(ui.edit); ui.edit.rule = t.dataset.rule; rerenderEdit(); },
  eamount(t) { // also picks the rule, if it wasn't yet
    const { rule, d } = t.dataset, usual = S.rules.find(r => r.id === rule).amount, now = ruleOf(ui.edit).id === rule && ui.edit.amount || usual;
    const n = Math.min(99, Math.max(1, now + Number(d)));
    ui.edit.rule = rule; setAmount(ui.edit, n === usual ? 0 : n); rerenderEdit();
    const b = d => modalRoot.querySelector(`[data-action="eamount"][data-rule="${rule}"][data-d="${d}"]`), same = b(d); (same.disabled ? b(-d) : same).focus();
  },
  delitem() {
    if (!ui.confirmDelete) { ui.confirmDelete = true; rerenderEdit(); return; }
    const { id } = ui.edit; deleteItems([id], `${(itemById(id) || ui.edit).name} deleted`);
  },
});

Object.assign(onSubmit, {
  itemcat() { if (newCatInput().value.trim() && addItemCat()) { save(); render(); rerenderEdit(); } newCatInput().focus(); },
  item(v) {
    const e2 = ui.edit; const name = v('name').trim(); if (!name) return;
    if (!e2.id && e2.sure !== name) { keepEdit(); if (askDuplicate(name)) return; }
    if (!addItemCat()) return; // a category typed but not yet added counts too
    const data = { name, note: v('note').trim(), rule: e2.rule, essential: e2.essential, cats: e2.cats };
    if (e2.from) { // was only on one trip, see extras.js
      const it = setAmount({ id: uid(), ...data }, ownAmount(e2)); S.items.push(it); const undo = replaceExtra(e2.from, it);
      ui.focusId = it.id; save(); closeModal(); render(); toast(`${name} is now on your master list`, undo); return;
    }
    const existing = S.items.find(i => i.id === e2.id); // gone if another device deleted it meanwhile
    if (existing) setAmount(Object.assign(existing, data), ownAmount(e2));
    else S.items.push(setAmount({ id: uid(), ...data }, ownAmount(e2)));
    if (e2.onTrip) ui.focusId = e2.id;
    save(); closeModal(); render(); toast(e2.onTrip && existing && !inTrip(existing) ? `Saved. ${name} isn't in this trip's categories, so it has left this trip.` : e2.id ? 'Changes saved' : `${name} added${e2.cats.length || e2.essential ? '' : ' under Uncategorised'}`);
  },
});

Object.assign(onInput, {
  search(t) { ui.search = t.value; document.getElementById('mlist').innerHTML = masterBody(); },
});

Object.assign(onChange, {
  mfilter(t) { ui.mfilter = t.value; document.getElementById('mlist').innerHTML = masterBody(); },
});
