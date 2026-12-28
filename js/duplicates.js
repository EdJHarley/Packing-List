/* Before a new item goes on the master list: finds items already there that look like it, and asks. */
'use strict';

const singular = w => w.length < 4 || w.endsWith('ss') ? w : w.replace(/ies$/, 'y').replace(/(ss|sh|ch|x|z)es$/, '$1').replace(/([^s])s$/, '$1');
const wordsOf = t => (t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').match(/[\p{L}\p{N}]+/gu) || []).filter(w => !['the', 'a', 'my', 'and'].includes(w)).map(singular);
/* One letter added, missing, wrong or swapped with its neighbour. Only in longer words: "shirt" and "skirt" are different things. */
function oneSlip(a, b) {
  if (Math.min(a.length, b.length) < 6 || /\d/.test(a + b)) return false;
  let s = 0; while (s < a.length && a[s] === b[s]) s++;
  let e = 0; while (e < Math.min(a.length, b.length) - s && a.at(-1 - e) === b.at(-1 - e)) e++;
  const x = a.slice(s, a.length - e), y = b.slice(s, b.length - e);
  return (x.length < 2 && y.length < 2) || (x.length === 2 && x === y[1] + y[0]);
}
const sameName = (a, b) => {
  const x = a.join(''), y = b.join('');
  if (!x || !y) return false;
  return x === y || [...a].sort().join() === [...b].sort().join() // "Sun cream", "suncream" and "cream, sun"
    || (a.length === b.length ? a.every((w, i) => w === b[i] || oneSlip(w, b[i])) : oneSlip(x, y));
};
const endsWith = (long, short) => short.length > 0 && long.length > short.length && short.every((w, i) => w === long[long.length - short.length + i]);
/* "Hat and scarf" holds "hat" and "scarf"; "Passport (Ed)" and "Socks for hiking" hold "passport" and "socks" */
const partsOf = name => [name.replace(/\(.*?\)/g, ' '), ...name.split(/\s(?:and|for|with)\s|[&+,/(]/i)].map(wordsOf);

/* Items with nearly the same name, closest first. A general name also matches a longer one that ends with it ("Charger" and "Phone charger"). */
function closeMatches(name) {
  const mine = wordsOf(name), parts = partsOf(name), same = name.trim().toLowerCase();
  const score = it => {
    const w = wordsOf(it.name);
    if (it.name.trim().toLowerCase() === same) return 3;
    if (sameName(mine, w)) return 2;
    return endsWith(mine, w) || endsWith(w, mine) || parts.some(p => sameName(p, w)) || partsOf(it.name).some(p => sameName(p, mine)) ? 1 : 0;
  };
  return S.items.map(it => ({ it, n: score(it) })).filter(x => x.n).sort((a, b) => b.n - a.n || byName(a.it, b.it)).map(x => x.it);
}

/* Shown in place of the pop-up the item was typed in, which stays in ui.edit or ui.catItems */
function duplicateModal(name, found) {
  const shown = found.slice(0, 4), more = found.length - shown.length;
  return `<h2>Is this already on your list?</h2><p class="lead">You're adding <b>${esc(name)}</b>. Your master list has:</p>
    <div class="dups">${shown.map(it => `<div><span class="mname">${esc(it.name)}</span><span class="tags">${itemTags(it)}</span></div>`).join('')}${more ? `<p class="muted">and ${plural(more, 'more similar item')}</p>` : ''}</div>
    <div class="actions"><button class="btn quiet" data-action="dupback">Go back</button><button class="btn primary" data-action="dupadd">Add anyway</button></div>`;
}

/* True if there was something to ask about, and the question is now showing */
function askDuplicate(name) {
  const found = closeMatches(name); if (!found.length) return false;
  setModal(duplicateModal(name, found)); modalRoot.querySelector('[data-action="dupback"]').focus(); return true;
}

Object.assign(onClick, {
  dupback() {
    setModal(ui.edit ? editModal() : catItemsModal()); const f = modalRoot.querySelector('input[name="name"]');
    if (ui.catItems) f.value = ui.catItems.search;
    f.focus(); f.select();
  },
  dupadd() {
    if (ui.catItems) { addCatItem(true); return; }
    ui.edit.sure = ui.edit.name.trim(); setModal(editModal());
    const f = modalRoot.querySelector('form[data-form="item"]'); onSubmit.item(k => f.elements[k].value);
  },
});
