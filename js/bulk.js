/* Master list > Bulk edit: every item in one table, sorted by category. An item in several categories is listed once,
   under the first of them in the order set in Settings; one that is only essential is under Essentials. Names, categories, essentials and quantities change in place and save
   as you go; ticked items can be changed or deleted together. The search and filter above the table are in master.js.
   ui.bsel: ids of the ticked items; ui.bopen: the item whose categories are open; ui.bedit: what is chosen in the pop-up so far */
'use strict';

Object.assign(ui, { bsel: [], bopen: null, blast: null, bedit: null });
const itemById = id => S.items.find(i => i.id === id);
const picked = () => S.items.filter(it => ui.bsel.includes(it.id));

function bulkView() {
  const list = masterItems(ui.bopen), chosen = items => tri(items.filter(it => ui.bsel.includes(it.id)).length, items.length);
  if (!list.length) return masterList() + `<div id="bbar" class="bbar">${bulkBar()}</div>`;
  return `<p class="help">Change anything in the table and it saves straight away. Tick items to change several at once.</p>
    <div class="sheet"><table class="bulk"><thead><tr><th class="bsel"><button class="bcheck" data-action="bselall" aria-pressed="${chosen(list)}"><span class="box">${I.check}</span><span class="alltext">Select all</span></button></th>
      <th>Item</th><th>Categories</th><th>Essential</th><th>How many</th><th><span class="sr">More</span></th></tr></thead>
    ${groupItems(list, it => [bulkGroup(it)]).map(([k, items]) => `<tbody data-g="${k}"><tr class="bgroup" style="${groupStyle(k)}"><td colspan="6"><div>
      <button class="bcheck" data-action="bselgroup" data-g="${k}" aria-pressed="${chosen(items)}" aria-label="Select everything under ${esc(groupName(k))}"><span class="box">${I.check}</span></button>
      <span class="dot"></span><h3>${esc(groupName(k))}</h3><span class="gc num">${items.length}</span></div></td></tr>${items.map(bulkRow).join('')}</tbody>`).join('')}</table></div><div id="bbar" class="bbar">${bulkBar()}</div>`;
}

const bulkGroup = it => ui.mfilter || itemCats(it)[0] || (it.essential ? '_ess' : '_none');

function bulkRow(it) {
  const name = esc(it.name), cats = itemCats(it), open = ui.bopen === it.id, rule = ruleOf(it), on = ui.bsel.includes(it.id);
  return `<tr class="brow${on ? ' on' : ''}" data-id="${it.id}">
    <td class="bsel"><button class="bcheck" data-action="bsel" data-id="${it.id}" aria-pressed="${on}" aria-label="Select ${name}"><span class="box">${I.check}</span></button></td>
    <td class="bname"><input class="input" data-input="bname" data-id="${it.id}" value="${name}" maxlength="200" enterkeyhint="next" autocomplete="off" aria-label="Name"></td>
    <td class="bcats">${open ? `<div class="chips" role="group" aria-label="Categories of ${name}">${S.categories.map(c => `<button class="chip" style="${cc(c.id)}" data-action="bcat" data-id="${it.id}" data-cat="${c.id}" aria-pressed="${it.cats.includes(c.id)}"><span class="dot"></span>${esc(c.name)}</button>`).join('')}
        <button class="btn small" data-action="bcats" data-id="${it.id}">Done</button></div>`
      : `<button class="bopen" data-action="bcats" data-id="${it.id}" aria-label="Change categories of ${name}: ${esc(cats.map(catName).join(', ')) || 'Uncategorised'}">${cats.map(c => `<span class="tag" style="${cc(c)}"><span class="dot"></span>${esc(catName(c))}</span>`).join('') || '<span class="muted">Uncategorised</span>'}</button>`}</td>
    <td class="bess"><button class="bcheck" data-action="bess" data-id="${it.id}" aria-pressed="${!!it.essential}" aria-label="Essential: ${name}"><span class="box">${I.check}</span><span class="esstext">Essential</span></button></td>
    <td class="bqty"><span><select class="input" data-input="brule" data-id="${it.id}" aria-label="How many ${name}">${S.rules.map(r => `<option value="${r.id}" ${r === rule ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>${rule.kind === 'fixed' ? `<input class="input num" type="number" inputmode="numeric" min="1" max="99" data-input="bamount" data-id="${it.id}" value="${it.amount ?? rule.amount}" aria-label="Usual amount of ${name}">` : ''}</span></td>
    <td class="bmore"><button class="iconbtn" data-action="edititem" data-id="${it.id}" aria-label="More about ${name}">${I.chev}</button></td></tr>`;
}

function bulkBar() {
  const n = picked().length; if (!n) return '';
  const shown = masterItems(ui.bopen).filter(it => ui.bsel.includes(it.id)).length;
  return `<div class="bbox"><span role="status"><b>${n} selected</b>${shown < n ? `<small>${n - shown} not in view</small>` : ''}</span>
    <button class="btn quiet" data-action="bclear">Clear</button><button class="btn danger" data-action="bdel">Delete</button><button class="btn primary" data-action="bedit">Edit ${plural(n, 'item')}</button></div>`;
}

/* Redraws one row, so the rest of the table, and the order, stay put while it is being edited */
function redrawRow(id, focus) {
  const row = app.querySelector(`.brow[data-id="${id}"]`), it = itemById(id); if (!row || !it) return;
  row.outerHTML = bulkRow(it);
  const f = focus && app.querySelector(`.brow[data-id="${id}"] ${focus}`); if (f) f.focus({ preventScroll: true });
}

/* Moves an item to its new place once its group has changed. The row `anchor` stays where it is on the screen. */
function settle(id, anchor, focus) {
  const row = app.querySelector(`.brow[data-id="${id}"]`), it = itemById(id);
  if (!row || !it || ui.bopen === id || row.closest('tbody').dataset.g === bulkGroup(it)) return;
  const find = () => app.querySelector(`.brow[data-id="${anchor}"]`), top = () => find()?.getBoundingClientRect().top ?? 0, was = top();
  document.getElementById('mlist').innerHTML = bulkView();
  window.scrollBy({ top: top() - was, behavior: 'instant' });
  find()?.querySelector(focus)?.focus({ preventScroll: true });
  toast(`${it.name} is now under ${groupName(bulkGroup(it))}`);
}
/* The row after this one, or the one before if it is the last */
function besideRow(id) {
  const ids = [...app.querySelectorAll('.brow')].map(r => r.dataset.id), i = ids.indexOf(id);
  return ids[i + 1] || ids[i - 1];
}

function drawPicked() {
  app.querySelectorAll('.brow').forEach(r => { const on = ui.bsel.includes(r.dataset.id); r.classList.toggle('on', on); r.querySelector('.bsel button').setAttribute('aria-pressed', on); });
  markAll(); document.getElementById('bbar').innerHTML = bulkBar();
}

/* The boxes at the top of the table and of each category: ticked, empty, or part ticked */
function markAll() {
  const all = app.querySelector('[data-action="bselall"]'); if (!all) return;
  const mark = (box, rows) => box.setAttribute('aria-pressed', tri(rows.filter(r => ui.bsel.includes(r.dataset.id)).length, rows.length));
  mark(all, [...app.querySelectorAll('.brow')]);
  app.querySelectorAll('[data-action="bselgroup"]').forEach(b => mark(b, [...b.closest('tbody').querySelectorAll('.brow')]));
}
const tri = (n, all) => !n ? 'false' : n === all ? 'true' : 'mixed';

/* ---------- several items at once ---------- */
/* Each choice starts as it is now: on, off, or mixed when the items differ. Only what is changed here is saved. */
function bulkState(key) {
  const d = ui.bedit, set = key === '_ess' ? d.essential : d.cats[key], list = picked();
  return set === undefined ? tri(list.filter(it => inCat(it, key)).length, list.length) : String(set);
}
function bulkFlip(key) {
  const now = bulkState(key), d = ui.bedit, set = v => { if (key === '_ess') d.essential = v; else d.cats[key] = v; };
  set(undefined); const was = bulkState(key);
  if (was === 'mixed') set(now === 'mixed' ? true : now === 'true' ? false : undefined);
  else if (now === was) set(was !== 'true');
}

function bulkModal() {
  const list = picked(), d = ui.bedit, some = key => bulkState(key) === 'mixed' ? `${list.filter(it => inCat(it, key)).length} of ${list.length}` : '';
  const rule = d.rule || (list.every(it => ruleOf(it) === ruleOf(list[0])) ? ruleOf(list[0]).id : '');
  return `<h2>Edit ${plural(list.length, 'item')}</h2><p class="lead">Only what you change here is changed. Everything else about each item stays as it is.</p>
    <div class="field"><span class="label">Categories</span><div class="chips">${S.categories.map(c => `<button class="chip" style="${cc(c.id)}" data-action="bflip" data-cat="${c.id}" aria-pressed="${bulkState(c.id)}"><span class="dot"></span>${esc(c.name)}${some(c.id) ? `<span class="n">${some(c.id)}</span>` : ''}</button>`).join('') || '<span class="muted">Add categories in Settings first.</span>'}</div></div>
    <button class="switch" data-action="bflip" data-cat="_ess" aria-pressed="${bulkState('_ess')}"><span class="knob"></span><span>Essential<small>${some('_ess') ? `${some('_ess')} at the moment` : 'On every trip, whatever categories you pick'}</small></span></button>
    <div class="field"><span class="label">How many to pack</span><div class="rules" role="group" aria-label="How many to pack">${S.rules.map(r => `<button data-action="bsetrule" data-id="${r.id}" aria-pressed="${r.id === rule}">${esc(r.name)}<small>${describeRule(r)}</small></button>`).join('')}</div></div>
    <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn primary" data-action="bsave">Save changes</button></div>`;
}

function bulkSave() {
  const { cats, essential, rule } = ui.bedit, list = picked(), chosen = Object.entries(cats).filter(([c, v]) => v !== undefined && cat(c));
  if (!list.length || (!chosen.length && essential === undefined && !rule)) { closeModal(); return; }
  const before = list.map(it => ({ ...it, cats: [...it.cats] }));
  list.forEach(it => {
    chosen.forEach(([c, on]) => { if (on !== it.cats.includes(c)) it.cats = toggleIn(it.cats, c); });
    if (essential !== undefined) it.essential = essential;
    if (rule) setRule(it, rule);
  });
  ui.bsel = []; save(); closeModal(); render();
  toast(`${plural(list.length, 'item')} changed`, () => { // puts back only what was changed here, in case a row was edited since
    before.forEach(was => {
      const it = itemById(was.id); if (!it) return;
      if (chosen.length) it.cats = was.cats;
      if (essential !== undefined) it.essential = was.essential;
      if (rule) { it.rule = was.rule; setAmount(it, was.amount); }
    });
    save(); render();
  });
}

/* Also used by the item pop-up. Undo puts items back in their places, with their ticks on every trip. */
function deleteItems(ids, message) {
  const gone = S.items.map((it, i) => [it, i]).filter(([it]) => ids.includes(it.id)), ticks = trips().map(t => [t.id, ids.filter(id => t.states[id]).map(id => [id, t.states[id]])]);
  S.items = S.items.filter(it => !ids.includes(it.id)); trips().forEach(t => ids.forEach(id => { delete t.states[id]; }));
  save(); closeModal(); render();
  toast(message, () => {
    gone.forEach(([it, i]) => { if (!itemById(it.id)) S.items.splice(i, 0, it); });
    ticks.forEach(([id, states]) => { const t = trips().find(x => x.id === id); if (t) states.forEach(([k, s]) => { t.states[k] = s; }); });
    save(); render();
  });
}

function bulkDelete() { const ids = picked().map(it => it.id); ui.bsel = []; deleteItems(ids, `${plural(ids.length, 'item')} deleted`); }

const setRule = (it, id) => { if (ruleOf(it).id !== id) setAmount(it); it.rule = id; };

let shiftHeld = false; // Shift and click ticks everything in between
document.addEventListener('click', e => { shiftHeld = e.shiftKey; }, true);

Object.assign(onClick, {
  bsel(t, id) {
    const ids = [...app.querySelectorAll('.brow')].map(r => r.dataset.id), a = ids.indexOf(ui.blast), b = ids.indexOf(id), on = !ui.bsel.includes(id);
    const span = shiftHeld && a > -1 ? ids.slice(Math.min(a, b), Math.max(a, b) + 1) : [id];
    ui.bsel = on ? [...new Set([...ui.bsel, ...span])] : ui.bsel.filter(x => !span.includes(x));
    ui.blast = id; drawPicked();
  },
  bselgroup(t) { onClick.bselall(t, null, '', t.closest('tbody')); },
  bselall(t, id, a, within = app) {
    const ids = [...within.querySelectorAll('.brow')].map(r => r.dataset.id), all = t.getAttribute('aria-pressed') === 'true';
    ui.bsel = all ? ui.bsel.filter(x => !ids.includes(x)) : [...new Set([...ui.bsel, ...ids])]; drawPicked();
  },
  bclear() { ui.bsel = []; drawPicked(); },
  bcats(t, id) {
    const was = ui.bopen, closing = was === id, next = closing ? besideRow(id) : id; ui.bopen = closing ? null : id;
    if (was && was !== id) redrawRow(was);
    redrawRow(id, ui.bopen ? '.chip, .bcats .btn' : '.bopen');
    if (was) settle(was, next, closing ? '.bopen' : '.chip, .bcats .btn');
  },
  bcat(t, id) { const it = itemById(id); if (!it) return; it.cats = toggleIn(it.cats, t.dataset.cat); save(); t.setAttribute('aria-pressed', it.cats.includes(t.dataset.cat)); },
  bess(t, id) { const it = itemById(id); if (!it) return; it.essential = !it.essential; save(); t.setAttribute('aria-pressed', it.essential); settle(id, besideRow(id), '.bess button'); },
  bedit() { ui.bedit = { cats: {} }; openModal(bulkModal()); },
  bflip(t) { bulkFlip(t.dataset.cat); setModal(bulkModal()); modalRoot.querySelector(`[data-action="bflip"][data-cat="${t.dataset.cat}"]`).focus(); },
  bsetrule(t, id) { ui.bedit.rule = ui.bedit.rule === id ? undefined : id; setModal(bulkModal()); modalRoot.querySelector(`[data-action="bsetrule"][data-id="${id}"]`).focus(); },
  bsave() { bulkSave(); },
  bdel() {
    const list = picked(), names = list.slice(0, 5).map(it => esc(it.name)).join(', ');
    openModal(`<h2>Delete ${plural(list.length, 'item')}?</h2><p class="lead">${names}${list.length > 5 ? ` and ${list.length - 5} more` : ''}. They go from your master list and from every trip.</p>
      <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn danger solid" data-action="confirmbdel">Delete ${plural(list.length, 'item')}</button></div>`);
  },
  confirmbdel() { bulkDelete(); },
});

Object.assign(onChange, {
  brule(t) { const id = t.dataset.id, it = itemById(id); if (!it) return; setRule(it, t.value); save(); redrawRow(id, 'select'); },
});

/* Names and amounts are saved on leaving the box. An empty name goes back to what it was. */
app.addEventListener('focusout', e => {
  const t = e.target, kind = t.dataset.input; if (kind !== 'bname' && kind !== 'bamount') return;
  const it = itemById(t.dataset.id); if (!it) return;
  if (kind === 'bname') {
    const v = t.value.trim();
    if (v && v !== it.name) { it.name = v; save(); }
    t.value = it.name;
  } else if (ruleOf(it).kind === 'fixed') {
    const usual = ruleOf(it).amount, was = it.amount ?? usual, n = Math.min(99, Math.max(1, Math.round(Number(t.value)) || was));
    if (n !== was) { setAmount(it, n === usual ? 0 : n); save(); }
    t.value = n;
  }
});

/* Enter and the arrow keys move up and down the names, like a spreadsheet. Escape undoes what was typed. */
app.addEventListener('keydown', e => {
  const t = e.target; if (t.dataset.input !== 'bname' || e.isComposing) return;
  if (e.key === 'Escape') { t.value = (itemById(t.dataset.id) || {}).name || ''; return; }
  const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' || e.key === 'Enter' ? 1 : 0; if (!by) return;
  e.preventDefault();
  const names = [...app.querySelectorAll('[data-input="bname"]')], next = names[names.indexOf(t) + by];
  if (next) { next.focus(); next.select(); } else if (e.key === 'Enter') t.blur();
});
