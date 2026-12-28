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

function itemTags(it) {
  return (it.essential ? '<span class="tag ess">Essential</span>' : '')
    + (itemCats(it).length ? itemCats(it).map(c => `<span class="tag" style="${cc(c)}"><span class="dot"></span>${esc(catName(c))}</span>`).join('') : it.essential ? '' : '<span class="tag">Uncategorised</span>');
}

const masterBody = () => ui.mtab === 'bulk' ? bulkView() : masterList(); // bulkView is in bulk.js

/* The items that match the search and filter, plus the one with the id in `keep` */
function masterItems(keep) {
  const q = ui.search.trim().toLowerCase(), f = ui.mfilter;
  return S.items.filter(it => it.id === keep || (!q || it.name.toLowerCase().includes(q) || it.note.toLowerCase().includes(q))
    && (!f || (f === '_ess' ? it.essential : f === '_none' ? !itemCats(it).length : it.cats.includes(f)))).sort(byName);
}

function masterList() {
  const list = masterItems();
  if (!S.items.length) return `<div class="empty"><p>Nothing here yet. Add items one by one, or bring in a whole list from Excel.</p><button class="btn" data-action="mtab" data-m="import">Import a list</button>${templateOffer()}</div>`;
  if (!list.length) return `<div class="empty"><p>No items match.</p></div>`;
  return `<div class="sheet">${list.map(it => `<button class="mrow" data-action="edititem" data-id="${it.id}">
    <span class="mwhat"><span class="mname">${esc(it.name)}</span><span class="tags">${itemTags(it)}</span></span>
    <span class="mrule">${ruleOf(it).kind !== 'none' ? esc(ruleText(it)) : ''}</span>
    <span class="chev">${I.chev}</span></button>`).join('')}</div>`;
}

function editModal() {
  const e = ui.edit;
  return `<form data-form="item" autocomplete="off">
    <h2>${e.id ? 'Edit item' : 'Add item'}</h2>
    <div class="field"><label for="ename">Name</label><input class="input" id="ename" name="name" value="${esc(e.name)}" required></div>
    <div class="field"><label for="enote">Note</label><input class="input" id="enote" name="note" value="${esc(e.note)}" placeholder="Optional, e.g. check expiry date"></div>
    <button type="button" class="switch" data-action="eess" aria-pressed="${e.essential}"><span class="knob"></span><span>Essential<small>On every trip, whatever categories you pick</small></span></button>
    <div class="field"><span class="label">How many to pack</span><div class="rules" role="group" aria-label="How many to pack">
      ${S.rules.map(r => `<button type="button" data-action="erule" data-rule="${r.id}" aria-pressed="${ruleOf(e) === r}">${esc(r.name)}<small>${describeRule(ruleOf(e) === r && e.amount ? { ...r, amount: e.amount } : r)}</small></button>`).join('')}
    </div>${amountPicker(e)}</div>
    <div class="field"><span class="label">Categories</span><div class="chips">
      ${S.categories.map(c => `<button type="button" class="chip" style="${cc(c.id)}" data-action="ecat" data-cat="${c.id}" aria-pressed="${e.cats.includes(c.id)}"><span class="dot"></span>${esc(c.name)}</button>`).join('')}
    </div><div class="quickadd"><input class="input" name="newcat" form="newcat" value="${esc(e.newcat)}" maxlength="60" placeholder="New category" aria-label="New category name"><button class="btn" form="newcat">Add</button></div></div>
    <div class="actions">
      ${e.id ? `<button type="button" class="btn danger left${ui.confirmDelete ? ' solid' : ''}" data-action="delitem">${ui.confirmDelete ? 'Tap again to delete' : 'Delete'}</button>` : ''}
      <button type="button" class="btn quiet" data-action="closemodal">Cancel</button>
      <button class="btn primary">${e.id ? 'Save changes' : 'Add item'}</button>
    </div></form><form id="newcat" data-form="itemcat" autocomplete="off"></form>`; // its own form, so Enter adds the category and doesn't save the item
}

/* For "Set number" rules such as Choose each trip: the amount this item starts at on every trip */
function amountPicker(e) {
  if (ruleOf(e).kind !== 'fixed') return '';
  const n = e.amount ?? ruleOf(e).amount;
  return `<div class="amount"><span id="eamount">Usual amount<small>You can still change it on each trip</small></span><span class="stepper big" role="group" aria-labelledby="eamount">
    <button type="button" data-action="eamount" data-d="-1" aria-label="Fewer" ${n <= 1 ? 'disabled' : ''}>−</button><span class="val num" aria-live="polite">${n}</span>
    <button type="button" data-action="eamount" data-d="1" aria-label="More" ${n >= 99 ? 'disabled' : ''}>+</button></span></div>`;
}

function rerenderEdit() {
  const form = modalRoot.querySelector('form[data-form="item"]');
  if (form) { ui.edit.name = form.elements.name.value; ui.edit.note = form.elements.note.value; }
  ui.edit.newcat = newCatInput().value;
  setModal(editModal());
}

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
  additem() { ui.edit = { id: null, name: '', note: '', rule: plainRule().id, essential: ui.mfilter === '_ess', cats: ui.mfilter && !ui.mfilter.startsWith('_') ? [ui.mfilter] : [] }; openModal(editModal()); },
  edititem(t, id) { const it = S.items.find(i => i.id === id); ui.edit = { ...it, cats: [...it.cats] }; openModal(editModal()); },
  ecat(t) { ui.edit.cats = toggleIn(ui.edit.cats, t.dataset.cat); rerenderEdit(); },
  eess() { ui.edit.essential = !ui.edit.essential; rerenderEdit(); },
  erule(t) { if (ruleOf(ui.edit).id !== t.dataset.rule) setAmount(ui.edit); ui.edit.rule = t.dataset.rule; rerenderEdit(); },
  eamount(t) {
    const usual = ruleOf(ui.edit).amount, n = Math.min(99, Math.max(1, (ui.edit.amount ?? usual) + Number(t.dataset.d)));
    setAmount(ui.edit, n === usual ? 0 : n); rerenderEdit();
    const b = d => modalRoot.querySelector(`[data-action="eamount"][data-d="${d}"]`), same = b(t.dataset.d); (same.disabled ? b(-t.dataset.d) : same).focus();
  },
  delitem() {
    if (!ui.confirmDelete) { ui.confirmDelete = true; rerenderEdit(); return; }
    const name = ui.edit.name; S.items = S.items.filter(i => i.id !== ui.edit.id); trips().forEach(t => { delete t.states[ui.edit.id]; }); save(); closeModal(); render(); toast(`${name} deleted`);
  },
});

Object.assign(onSubmit, {
  itemcat() { if (newCatInput().value.trim() && addItemCat()) { save(); render(); rerenderEdit(); } newCatInput().focus(); },
  item(v) {
    const e2 = ui.edit; const name = v('name').trim(); if (!name || !addItemCat()) return; // a category typed but not yet added counts too
    const data = { name, note: v('note').trim(), rule: e2.rule, essential: e2.essential, cats: e2.cats };
    const existing = S.items.find(i => i.id === e2.id); // gone if another device deleted it meanwhile
    if (existing) setAmount(Object.assign(existing, data), ownAmount(e2));
    else S.items.push(setAmount({ id: uid(), ...data }, ownAmount(e2)));
    save(); closeModal(); render(); toast(e2.id ? 'Changes saved' : `${name} added`);
  },
});

Object.assign(onInput, {
  search(t) { ui.search = t.value; document.getElementById('mlist').innerHTML = masterBody(); },
});

Object.assign(onChange, {
  mfilter(t) { ui.mfilter = t.value; document.getElementById('mlist').innerHTML = masterBody(); },
});
