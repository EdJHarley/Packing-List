/* Settings > Categories: add, rename, recolour, reorder and delete categories, and choose their items. */
'use strict';

function catsView() {
  const count = id => S.items.filter(it => inCat(it, id)).length;
  const itemsBtn = (id, name) => `<button class="btn small" data-action="catitems" data-id="${id}" aria-label="Choose items in ${esc(name)}">${plural(count(id), 'item')}</button>`;
  return `<p class="help">Tap the item count to choose what's in a category. Tap a dot to change its colour. The order here is the order on the trip page.</p>
    <div class="sheet"><div class="catrow fixed"><span class="swatch" style="--cc:var(--green)"><span class="dot"></span></span><span class="cname">Essentials<small>On every trip</small></span><span class="cacts">${itemsBtn('_ess', 'Essentials')}</span></div>
    ${S.categories.map((c, i) => `<div class="catrow" data-row="${c.id}">
      <button class="swatch" style="${cc(c.id)}" data-action="catcolor" data-id="${c.id}" aria-label="Change colour of ${esc(c.name)}"><span class="dot"></span></button>
      <input class="input" data-input="catname" data-id="${c.id}" value="${esc(c.name)}" maxlength="60" aria-label="Category name">
      <span class="cacts">${itemsBtn(c.id, c.name)}
        <button class="iconbtn" data-action="catup" data-id="${c.id}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(c.name)} up">${I.up}</button>
        <button class="iconbtn" data-action="catdown" data-id="${c.id}" ${i === S.categories.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(c.name)} down">${I.down}</button>
        <button class="iconbtn del" data-action="catdel" data-id="${c.id}" aria-label="Delete ${esc(c.name)}">${I.bin}</button></span>
    </div>`).join('')}</div>
    <form class="quickadd" data-form="addcat"><input class="input" name="name" maxlength="60" placeholder="New category" aria-label="New category name" autocomplete="off"><button class="btn">Add</button></form>`;
}

function catItemsModal() {
  const id = ui.catItems.id, name = id === '_ess' ? 'Essentials' : catName(id);
  return `<h2>Items in ${esc(name)}</h2><p class="lead">Tick what belongs here. Changes save as you go.</p>
    <form data-form="catitem" autocomplete="off"><input class="input" name="name" data-input="cisearch" maxlength="200" placeholder="Search, or type a new item" aria-label="Search items, or type a new one"></form>
    <div id="cilist" class="cilist">${catItemsList()}</div>
    <div class="actions"><button class="btn primary" data-action="closemodal">Done</button></div>`;
}

function catItemsList() {
  const { id, search = '' } = ui.catItems, q = search.trim().toLowerCase();
  const list = S.items.filter(it => !q || it.name.toLowerCase().includes(q)).sort(byName);
  const isNew = q && !S.items.some(it => it.name.toLowerCase() === q);
  return (isNew ? `<button class="pick new" data-action="ciadd">Add “${esc(search.trim())}” as a new item</button>` : '')
    + list.map(it => `<button class="pick" data-action="ciitem" data-id="${it.id}" aria-pressed="${inCat(it, id)}"><span class="box">${I.check}</span>${esc(it.name)}</button>`).join('')
    + (!list.length && !isNew ? '<p class="muted">Your master list is empty. Type an item above to add it.</p>' : '');
}

function addCatItem(sure) {
  const name = (ui.catItems.search || '').trim(), id = ui.catItems.id; if (!name) return;
  const was = S.items.find(it => it.name.toLowerCase() === name.toLowerCase());
  if (!was && !sure && askDuplicate(name)) return;
  const it = was || { id: uid(), name, note: '', rule: plainRule().id, essential: false, cats: [] };
  if (id === '_ess') it.essential = true; else if (!it.cats.includes(id)) it.cats.push(id);
  if (!was) S.items.push(it);
  save(); render(); ui.catItems.search = ''; setModal(catItemsModal()); modalRoot.querySelector('input').focus();
}

Object.assign(onClick, {
  catcolor(t, id) { const c = cat(id); c.color = (c.color + 1) % COLOURS; save(); render(); const b = app.querySelector(`[data-action="catcolor"][data-id="${id}"]`); if (b) b.focus(); },
  catup(t, id, a) { move(S.categories, id, -1, a); },
  catdown(t, id, a) { move(S.categories, id, 1, a); },
  catdel(t, id) {
    const c = cat(id);
    openModal(`<h2>Delete “${esc(c.name)}”?</h2><p class="lead">Its ${S.items.filter(it => it.cats.includes(id)).length} items stay in your master list; they just lose this category.</p>
      <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn danger solid" data-action="confirmcatdel" data-id="${id}">Delete category</button></div>`);
  },
  confirmcatdel(t, id) {
    S.categories = S.categories.filter(c => c.id !== id); S.items.forEach(it => it.cats = it.cats.filter(c => c !== id));
    trips().forEach(t => { t.cats = t.cats.filter(c => c !== id); }); save(); closeModal(); render();
  },
  catitems(t, id) { ui.catItems = { id, search: '' }; openModal(catItemsModal()); },
  ciitem(t, id) {
    const it = S.items.find(i => i.id === id), c = ui.catItems.id; if (!it) return;
    if (c === '_ess') it.essential = !it.essential; else it.cats = toggleIn(it.cats, c);
    t.setAttribute('aria-pressed', inCat(it, c)); save(); render();
  },
  ciadd() { addCatItem(); },
});

Object.assign(onSubmit, {
  addcat(v) {
    const name = v('name').trim(); if (!name) return;
    if (isEss(name) || S.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) { toast('That category already exists'); return; }
    S.categories.push({ id: uid(), name, color: S.categories.length % COLOURS }); save(); render();
    const q = app.querySelector('form[data-form="addcat"] input'); if (q) q.focus();
  },
  catitem() { addCatItem(); },
});

Object.assign(onInput, {
  cisearch(t) { ui.catItems.search = t.value; document.getElementById('cilist').innerHTML = catItemsList(); },
});

Object.assign(onChange, {
  catname(t) {
    const v = t.value.trim(), c = cat(t.dataset.id); if (!c) return;
    if (v && (isEss(v) || S.categories.some(x => x !== c && x.name.toLowerCase() === v.toLowerCase()))) { toast('Another category has that name'); t.value = c.name; }
    else if (v) { c.name = v; save(); } else t.value = c.name;
  },
});
