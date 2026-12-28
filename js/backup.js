/* Backups: one file with everything this person has saved, made and restored from Settings > General.
   The file is JSON: { app, saved, site, lists }, where lists is exactly the stored record (toDoc in sync.js). fromDoc reads it
   back the way it reads an old record, so backups keep opening after the site is updated.
   A file can come from anywhere, so readBackup accepts only what SHAPE describes. A field added to toDoc must be added to
   SHAPE too: until it is, making a backup fails, so that no backup is ever missing something. */
'use strict';

const BEFORE_KEY = 'packing-before-restore'; // the lists as they were before the last restore, on this device only
const SITE_VERSION = document.querySelector('meta[name=version]').content;

const isText = v => typeof v === 'string', isFlag = v => typeof v === 'boolean', isNumber = (least = 0) => v => Number.isSafeInteger(v) && v >= least;
const isId = v => isText(v) && /^[\w-]{1,60}$/.test(v), areIds = v => Array.isArray(v) && v.every(isId);
const isKey = v => isId(v) && v[0] !== '_' && !(v in {}); // ids are used as object keys, so never a name like "constructor"
const listOf = shape => v => Array.isArray(v) && v.length <= 2000 && v.map(x => fit(x, shape));
const many = (max, each) => ({ max, each });
const TRIP = { name: isText, nights: isNumber(), cats: areIds, at: isNumber(), from: isId,
  states: many(5000, { bed: isFlag, packed: isFlag, nn: isFlag, add: isFlag, out: isFlag, qty: isNumber(1) }), extras: many(2000, { name: isText, at: isNumber() }) };
const TRIP_TEMPLATE = { template: isFlag, name: isText, nights: isNumber(), cats: areIds,
  items: many(5000, { nn: isFlag, add: isFlag, qty: isNumber(1) }), extras: listOf({ name: isText, qty: isNumber(1) }) };
const SHAPE = { // the most entries of each kind matches firestore.rules
  items: many(2000, { name: isText, note: isText, rule: isId, essential: isFlag, cats: areIds, at: isNumber(), amount: isNumber(1) }),
  categories: many(300, { name: isText, color: isNumber(), pos: isNumber() }),
  rules: many(200, { name: isText, kind: v => ['none', 'fixed', 'nights'].includes(v), amount: isNumber(1), every: isNumber(1), extra: isNumber(), max: isNumber(), pos: isNumber() }),
  trip: { id: isKey, name: isText, nights: isNumber(), cats: areIds },
  packing: many(50, p => fit(p, p && p.template ? TRIP_TEMPLATE : TRIP)), // trips and trip templates are kept together
  templateAt: isNumber(),
};

const BACKUP_PROBLEMS = {
  'not-backup': "That isn't a backup from this site. Choose a file you saved with Download backup.",
  'damaged': 'That backup is damaged, so nothing was changed. Try another copy.',
  'too-big': 'That file is too large to be a backup from this site.',
  'newer': 'That backup was made by a newer version of the site. Reload this page, then try again.',
};

/* A copy of v with only what the shape describes. A shape can be a check, which answers yes, no or the copy to use. Anything of the wrong kind stops the whole restore. */
function fit(v, shape) {
  if (typeof shape === 'function') { const ok = shape(v); if (!ok) throw new Error('damaged'); return typeof ok === 'object' ? ok : v; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('damaged');
  const keys = Object.keys(v);
  if (!shape.each) return Object.fromEntries(keys.filter(k => Object.hasOwn(shape, k)).map(k => [k, fit(v[k], shape[k])]));
  if (keys.length > shape.max || !keys.every(isKey)) throw new Error('damaged');
  return Object.fromEntries(keys.map(k => [k, fit(v[k], shape.each)]));
}

/* The text of a backup file to { saved, lists, state }, where state has the same form as S */
function readBackup(text) {
  let file; try { file = JSON.parse(text); } catch { throw new Error('not-backup'); }
  if (!file || file.app !== 'packing-list' || !file.lists) throw new Error('not-backup');
  if (!isText(file.site) || !isNumber()(Date.parse(file.saved))) throw new Error('damaged');
  if (file.site.localeCompare(SITE_VERSION, 'en', { numeric: true }) > 0) throw new Error('newer');
  const lists = fit(file.lists, SHAPE);
  if (!['items', 'categories', 'rules', 'trip', 'packing'].every(k => lists[k]) || lists.packing[lists.trip.id]?.template) throw new Error('damaged');
  if (new Blob([JSON.stringify(lists)]).size > 1e6) throw new Error('too-big'); // Firebase's limit for one record
  return { saved: new Date(file.saved), lists, state: PackingSync.fromDoc(lists) };
}

function makeBackup() {
  const lists = JSON.stringify(PackingSync.toDoc(S));
  const text = JSON.stringify({ app: 'packing-list', saved: new Date().toISOString(), site: SITE_VERSION, lists: JSON.parse(lists) }, null, 1);
  if (JSON.stringify(readBackup(text).lists) !== lists) throw new Error('incomplete');
  return text;
}
function backupFile() {
  const d = new Date(), two = n => String(n).padStart(2, '0');
  return new File([makeBackup()], `packing-backup-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`, { type: 'application/json' });
}

/* ---------- Settings ---------- */
const whoseBackup = () => PREVIEW ? '' : account.user.email;
const beforeRestore = () => { const was = read(BEFORE_KEY); return was && was.who === whoseBackup() && isText(was.text) ? was : null; };
const forgetBefore = () => { try { localStorage.removeItem(BEFORE_KEY); } catch {} };

function backupSection() {
  return `<section class="sect side"><h2>Backup</h2><p>One file with everything: your master list, categories, quantities, trips with their ticks, and trip templates. Restoring shows you what will change first.</p>
    <div class="toolbar"><button class="btn primary" data-action="backup">Download backup</button><label class="btn file">Restore from backup<input type="file" accept=".json,application/json" data-input="backupfile" class="sr"></label>${beforeRestore() ? '<button class="btn" data-action="gobackrestore">Go back to before the restore</button>' : ''}</div></section>`;
}

const when = d => d.toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function restoreModal() {
  const { saved, state, back } = ui.restore, theirs = [state.trip, ...state.others].filter(t => t.id !== PackingSync.NO_TRIP);
  const some = names => esc(names.slice(0, 5).join(', ')) + (names.length > 5 ? ` and ${names.length - 5} more` : '');
  const without = (mine, kept, key) => { const has = new Set(kept.map(key)); return mine.filter(x => !has.has(key(x))); };
  const items = without(S.items, state.items, it => it.name.toLowerCase()).map(it => it.name), gone = without(trips(), theirs, t => t.id).map(tripName), templates = without(S.templates, state.templates, x => x.id).map(x => x.name);
  const line = (what, now, then) => `<tr><td>${what}</td><td class="num">${now}</td><td class="num">${then}</td></tr>`;
  return `<h2>${back ? 'Go back to before the restore?' : 'Restore this backup?'}</h2><p class="lead">Your lists become exactly as they were on ${when(saved)}, on all your devices.</p>
    <table class="preview"><thead><tr><th></th><th>Now</th><th>After</th></tr></thead><tbody>${line('Items', S.items.length, state.items.length)}${line('Categories', S.categories.length, state.categories.length)}${line('Quantity rules', S.rules.length, state.rules.length)}${line('Trips', trips().length, theirs.length)}${line('Trip templates', S.templates.length, state.templates.length)}</tbody></table>
    ${theirs.length ? `<p class="help"><b>Trips after:</b> ${some(theirs.map(tripName))}</p>` : ''}
    ${items.length ? `<p class="help"><b>${plural(items.length, 'item')} will be removed:</b> ${some(items)}</p>` : ''}
    ${gone.length ? `<p class="help"><b>${plural(gone.length, 'trip')} will be removed:</b> ${some(gone)}</p>` : ''}
    ${templates.length ? `<p class="help"><b>${plural(templates.length, 'trip template')} will be removed:</b> ${some(templates)}</p>` : ''}
    <p class="help">Ticks and any other changes made since then are replaced too. You can go back afterwards from Settings on this device, until you sign out.</p>
    <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn danger solid" data-action="confirmrestore">${back ? 'Go back' : 'Restore'}</button></div>`;
}

function backupProblem(err) { console.error(err); toast(BACKUP_PROBLEMS[err.message] || "Something went wrong with the backup. Nothing was changed."); }

function askRestore(text, back) {
  const found = readBackup(text);
  openModal(''); ui.restore = { ...found, back }; setModal(restoreModal());
  modalRoot.querySelector('.actions button').focus();
}

async function openBackup(input) {
  const file = input.files[0]; input.value = ''; // so the same file can be chosen again
  if (!file) return;
  try {
    if (file.size > 5e6) throw new Error('too-big');
    const user = account.user, text = await file.text();
    if (account.stage === 'ready' && account.user === user) askRestore(text.replace(/^\ufeff/, ''), false);
  } catch (err) { backupProblem(err); }
}

function confirmRestore() {
  const { state } = ui.restore, before = JSON.stringify(S), copied = S.templateAt;
  let now; try { now = makeBackup(); } catch (err) { closeModal(); backupProblem(err); return; }
  write(BEFORE_KEY, { who: whoseBackup(), text: now });
  if (beforeRestore()?.text !== now) { closeModal(); toast("There's no room on this device to keep your current lists, so nothing was changed."); return; }
  Object.assign(S, state); S.templateAt = copied || state.templateAt; // the template can still be copied only once
  ui.preview = null; ui.focusId = null; save(); closeModal(); render();
  toast('Your lists were restored', () => { restore(before); forgetBefore(); save(); render(); });
}

Object.assign(onClick, {
  backup() { try { const f = backupFile(); download(f.name, f, 'Backup saved'); } catch (err) { backupProblem(err); } },
  gobackrestore() { try { askRestore(beforeRestore().text, true); } catch (err) { backupProblem(err); } },
  confirmrestore() { confirmRestore(); },
});

Object.assign(onChange, {
  backupfile(t) { openBackup(t); },
});
