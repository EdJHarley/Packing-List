/* "Sync Master List from Template": copies the site owner's master list into this person's own list, once.
   The copy is theirs to change or delete, and nothing goes back to the owner. sync.js explains where the template is kept. */
'use strict';

const canCopyTemplate = () => account.template === 'ready' && !S.templateAt;
const templateButton = '<button class="btn" data-action="copytemplate">Sync Master List from Template</button>';

const templateOffer = () => canCopyTemplate() ? `<div class="offer"><p>Or start with a ready-made list. It becomes your own copy, to change or delete as you like.</p>${templateButton}</div>` : '';

const templateSection = () => canCopyTemplate() ? `<section class="sect"><h2>From the template</h2><p>Copies a ready-made list into yours. You can do this once. Anything already in your list stays as it is, and you can change or delete what's added.</p>
    <div class="toolbar">${templateButton}</div></section>` : '';

/* Adds what this list doesn't have yet. Nothing already here is changed. Returns how many items were added, or -1 if it won't fit. */
function addTemplate(from) {
  const lower = x => x.name.toLowerCase(), before = snapshot();
  const about = ({ kind, amount, every, extra, max }) => kind === 'none' ? kind : [kind, amount, every, extra, max].join();
  // An untouched new list takes the template's quantity rules as they are, instead of ending up with two sets
  const all = rules => rules.map(r => [r.id, r.name, about(r)].join()).join('\n');
  if (!S.items.length && all(S.rules) === all(PackingSync.defaultRules())) S.rules = from.rules;
  const rules = {}, cats = {};
  from.rules.forEach(r => {
    let mine = S.rules.find(x => about(x) === about(r) && lower(x) === lower(r)) || S.rules.find(x => about(x) === about(r));
    if (!mine) {
      const taken = name => S.rules.some(x => squash(x.name) === squash(name));
      let name = r.name; for (let n = 2; taken(name); n++) name = `${r.name} (${n})`;
      mine = { ...r, id: uid(), name }; S.rules.push(mine);
    }
    rules[r.id] = mine.id;
  });
  from.categories.forEach(c => {
    let mine = S.categories.find(x => lower(x) === lower(c));
    if (!mine) { mine = { ...c, id: uid() }; S.categories.push(mine); }
    cats[c.id] = mine.id;
  });
  const have = new Set(S.items.map(lower)), fresh = from.items.filter(it => !have.has(lower(it)));
  fresh.forEach(({ at, ...it }) => S.items.push({ ...it, id: uid(), rule: rules[it.rule] || plainRule().id, cats: it.cats.map(c => cats[c]).filter(Boolean) }));
  if (S.items.length > MAX_ITEMS || S.categories.length > MAX_CATS || S.rules.length > MAX_CATS) { restore(before); return -1; }
  return fresh.length;
}

let copyingTemplate = false;

async function copyTemplate() {
  if (copyingTemplate || !canCopyTemplate()) return;
  if (!navigator.onLine) { toast('Connect to the internet to copy the template'); return; }
  copyingTemplate = true;
  try {
    const user = account.user, from = await account.sync.template();
    if (account.user !== user || !canCopyTemplate()) return; // signed out, or copied on another device meanwhile
    if (!from || !from.items.length) { toast('The template is empty at the moment. Try again later.'); return; }
    const before = snapshot(), added = addTemplate(from);
    if (added < 0) { toast('Your list is too full to add the template'); return; }
    S.templateAt = Date.now(); ui.tab = 'master'; ui.mtab = 'items'; ui.search = ''; ui.mfilter = '';
    save(); render(); window.scrollTo(0, 0);
    toast(`${plural(added, 'item')} added to your list`, () => { restore(before); S.templateAt = 0; save(); render(); });
  } catch (err) { console.error(err); toast("Couldn't fetch the template. Check your connection and try again."); }
  finally { copyingTemplate = false; }
}

Object.assign(onClick, {
  copytemplate() { copyTemplate(); },
});
