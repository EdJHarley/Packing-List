/* Bringing a list in from Excel, CSV or pasted text, checking it first, and downloading the list as Excel. */
'use strict';

const filePicker = (label, cls = '') => `<label class="btn file ${cls}">${label}<input type="file" accept=".xlsx,.xlsm,.csv,.txt" data-input="file" class="sr"></label>`;

function importView() {
  return `${templateSection()}<section class="sect"><h2>From Excel</h2><p>Use one row per item. The sheet needs a column headed Item. Categories, Quantity, Essential and Note are optional.</p>
    <div class="toolbar">${filePicker('Upload Excel file', 'primary')}<button class="btn" data-action="template">Download template</button></div></section>
  <section class="sect"><h2>From text</h2><p>A line ending in a colon starts a category. Items under <code>Essentials:</code> go on every trip. Add more categories after a bar, for example <code>Charger | Tech, Hand luggage</code>.</p>
    <textarea class="input" id="imptext" data-input="importtext" aria-label="List to import" placeholder="Essentials:&#10;Toothbrush | Toiletries&#10;&#10;Camping:&#10;Tent&#10;Head torch | Tech">${esc(ui.importText)}</textarea>
    <div class="toolbar" style="margin-top:10px"><button class="btn" data-action="preview">Preview text</button></div></section>`;
}

function previewView() {
  const { rows, source } = ui.preview, known = rows.filter(r => r.exists).length, fresh = rows.length - known;
  const odd = rows.filter(r => r.rule && r.rule.unknown).length;
  return `<h2 class="ptitle">Check before importing</h2>
  <p class="help">${source ? `<b>${esc(source)}</b> has` : 'Your text has'} ${plural(rows.length, 'item')}: ${fresh} new and ${known} already in your list.${odd ? ` ${odd === 1 ? 'One quantity wasn\'t' : `${odd} quantities weren't`} recognised and will show no number. You can add rules under Settings.` : ''}</p>
  <div class="choices">
    <button class="btn primary" data-action="doimport">Add to my list</button>
    ${S.items.length ? '<button class="btn danger" data-action="askreplace">Replace my list</button>' : ''}
    <button class="btn quiet" data-action="cancelimport">Cancel</button>
  </div>
  ${known ? '<p class="help">Adding updates the items you already have with anything filled in here.</p>' : ''}
  <div class="sheet"><table class="preview"><thead><tr><th>Item</th><th>Categories</th><th>Quantity</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${esc(r.name)}${r.exists ? '<span class="have">In your list</span>' : ''}</td><td><span class="tags">${r.essential ? '<span class="tag ess">Essential</span>' : ''}${r.cats.map(c => `<span class="tag">${esc(c)}</span>`).join('')}${r.exists || r.essential || r.cats.length ? '' : '<span class="tag">Uncategorised</span>'}</span></td><td>${ruleLabel(r.rule)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function ruleLabel(x) {
  if (!x) return '';
  if (x.unknown) return `<span class="warn">“${esc(x.unknown)}” not recognised</span>`;
  return x.id ? esc(ruleText({ rule: x.id, amount: x.amount })) : `Always ${x.fixed}`;
}

/* The same words as in the Quantity column of a download, such as "Choose each trip: 4" for an item with its own amount */
const ruleText = it => ruleOf(it).name + (ownAmount(it) ? `: ${it.amount}` : '');

/* A quantity cell can hold the name of a rule, that name with an amount, or a plain number. */
function readRule(text) {
  const t = squash(text); if (!t) return null;
  const old = { one: 'one', 'nights+1': 'nights1', nights: 'nights', pernight: 'nights', choose: 'pick' }[t];
  const r = S.rules.find(r => squash(r.name) === t) || S.rules.find(r => r.id === old);
  if (r) return { id: r.id };
  if (/^\d{1,2}$/.test(t) && Number(t) > 0) {
    if (Number(t) === 1) return { id: plainRule().id };
    const same = S.rules.find(r => r.kind === 'fixed' && r.amount === Number(t));
    return same ? { id: same.id } : { fixed: Number(t) };
  }
  const own = String(text).match(/^(.+):\s*([1-9]\d?)\s*$/), base = own && S.rules.find(r => r.kind === 'fixed' && squash(r.name) === squash(own[1]));
  if (base) return { id: base.id, amount: Number(own[2]) };
  return { unknown: String(text).slice(0, 40) };
}

function readCats(text) {
  const known = c => S.categories.some(x => x.name.toLowerCase() === c.toLowerCase());
  return String(text).split(/[;|\n]/).flatMap(p => known(p.trim()) ? [p] : p.split(',')).map(c => c.trim().slice(0, 60)).filter(Boolean);
}

const readYes = t => /^(y|yes|true|1|x|✓|✔)$/i.test(t) ? true : /^(n|no|false|0)$/i.test(t) ? false : undefined;

const COLUMNS = { name: /^(items?|item ?name|name|things?( to pack)?)$/i, cats: /^(categor|group|type)/i, rule: /^(quantity|qty|how many|count|number|amount|rule)/i, essential: /^essential/i, note: /^(note|comment)/i };

const findHeader = rows => rows.slice(0, 10).findIndex(r => r.some(c => COLUMNS.name.test(c.trim())));

function rowsToItems(rows) {
  const h = findHeader(rows);
  if (h < 0) {
    if (rows.some(r => r.filter(Boolean).length > 1)) throw new Error('no-header');
    return tidy(rows.map(r => ({ name: r.find(Boolean) || '', cats: [] })));
  }
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, re]) => [k, rows[h].findIndex(c => re.test(c.trim()))]));
  const cell = (r, k) => at[k] < 0 ? '' : (r[at[k]] || '').trim();
  return tidy(rows.slice(h + 1).map(r => ({ name: cell(r, 'name'), cats: readCats(cell(r, 'cats')), rule: readRule(cell(r, 'rule')), essential: readYes(cell(r, 'essential')), note: cell(r, 'note') })));
}

function textToItems(text) {
  const rows = []; let current = null;
  text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(l => {
    if (/:$/.test(l) && !l.includes('|')) { current = l.slice(0, -1).trim(); return; }
    const [name, extra = ''] = l.split('|').map(s => s.trim());
    rows.push({ name: name.replace(/^[-*•]\s*/, ''), cats: [...(current ? [current] : []), ...extra.split(',').map(s => s.trim()).filter(Boolean)] });
  });
  return tidy(rows);
}

/* One entry per name, with "Essentials" as a category turned into the essential mark */
function tidy(rows) {
  const out = new Map();
  rows.filter(r => r.name).forEach(r => {
    const name = r.name.slice(0, 200), k = name.toLowerCase(), was = out.get(k) || { name, cats: [], rule: null, note: '' };
    const cats = [...was.cats, ...r.cats.filter(c => !isEss(c))];
    out.set(k, { ...was, cats: cats.filter((c, i) => cats.findIndex(x => x.toLowerCase() === c.toLowerCase()) === i),
      essential: r.cats.some(isEss) || (r.essential ?? was.essential), rule: r.rule || was.rule, note: (r.note || was.note).slice(0, 500) });
  });
  if (out.size > MAX_ITEMS) throw new Error('too-many');
  if (new Set([...S.categories.map(c => c.name), ...[...out.values()].flatMap(r => r.cats)].map(c => c.toLowerCase())).size > MAX_CATS) throw new Error('too-many-cats');
  return [...out.values()].map(r => ({ ...r, exists: S.items.some(it => it.name.toLowerCase() === r.name.toLowerCase()) }));
}

function csvToRows(text) {
  const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const rows = [[]]; let cur = '', q = false;
  const cell = () => { rows[rows.length - 1].push(cur.trim()); cur = ''; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch !== '"') cur += ch; else if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
    else if (ch === '"') q = true; else if (ch === sep) cell(); else if (ch === '\n') { cell(); rows.push([]); } else if (ch !== '\r') cur += ch;
  }
  cell(); return rows.filter(r => r.some(Boolean));
}

const FILE_PROBLEMS = {
  'no-header': "Couldn't find a column headed Item. Download the template to see the layout.",
  'too-many': `That's more than ${MAX_ITEMS} items, which is too many for one list.`,
  'too-many-cats': `That makes more than ${MAX_CATS} categories. Check that the Categories column holds categories.`,
  'too-big': 'That file is too large.',
  'old-xls': 'That is an older Excel file. In Excel, choose Save As and pick .xlsx, then upload it again.',
  'old-browser': "This browser is too old to open Excel files. Save the sheet as CSV and upload that.",
  'empty': "Couldn't find any items in that file.",
};

async function openFile(file) {
  try {
    if (file.size > 5e6) throw new Error('too-big');
    if (/\.xls$/i.test(file.name)) throw new Error('old-xls');
    let items;
    if (/\.xls[xm]$/i.test(file.name)) {
      const sheets = (await PackingXlsx.read(await file.arrayBuffer())).filter(s => s.rows.length);
      const sheet = sheets.find(s => findHeader(s.rows) >= 0) || sheets[0];
      items = sheet ? rowsToItems(sheet.rows) : [];
    } else {
      const text = (await file.text()).replace(/^\ufeff/, ''), rows = csvToRows(text);
      items = /\.csv$/i.test(file.name) || findHeader(rows) === 0 ? rowsToItems(rows) : textToItems(text);
    }
    if (!items.length) throw new Error('empty');
    ui.preview = { rows: items, source: file.name }; ui.tab = 'master'; ui.mtab = 'import'; render(); window.scrollTo(0, 0);
  } catch (err) { console.error(err); render(); toast(FILE_PROBLEMS[err.message] || "Couldn't read that file. Check it opens in Excel, then try again."); }
}

function ensureCat(name) {
  let c = S.categories.find(c => c.name.toLowerCase() === name.toLowerCase());
  if (!c) { c = { id: uid(), name, color: S.categories.length % COLOURS }; S.categories.push(c); } // new ones go last
  return c.id;
}

/* replace: the list becomes exactly what was imported. Items with the same name keep their ticks. */
function applyImport(replace) {
  const before = snapshot(); let added = 0;
  const ruleId = x => {
    if (!x || x.unknown) return null;
    if (x.id) return x.id;
    let r = S.rules.find(r => r.kind === 'fixed' && r.amount === x.fixed);
    if (!r) { r = { ...PackingSync.newRule(), id: uid(), name: `Always ${x.fixed}`, kind: 'fixed', amount: x.fixed }; S.rules.push(r); }
    return r.id;
  };
  const rows = ui.preview.rows.map(r => ({ r, was: S.items.find(it => it.name.toLowerCase() === r.name.toLowerCase()), cats: r.cats.map(ensureCat), rule: ruleId(r.rule), own: r.rule && r.rule.amount }));
  if (replace) {
    const keep = new Set(rows.map(x => x.was && x.was.id));
    S.items.forEach(it => { if (!keep.has(it.id)) trips().forEach(t => { delete t.states[it.id]; }); });
    S.items = rows.map(({ r, was, cats, rule, own }) => setAmount({ id: was ? was.id : uid(), name: r.name, note: r.note, rule: rule || plainRule().id, essential: !!r.essential, cats }, own));
  } else {
    if (S.items.length + rows.filter(x => !x.was).length > MAX_ITEMS) { toast(FILE_PROBLEMS['too-many']); restore(before); return; }
    rows.forEach(({ r, was, cats, rule, own }) => {
      if (!was) { S.items.push(setAmount({ id: uid(), name: r.name, note: r.note, rule: rule || plainRule().id, essential: !!r.essential, cats }, own)); added++; return; }
      was.cats = [...new Set([...was.cats, ...cats])];
      if (rule) { if (own || rule !== was.rule) setAmount(was, own); was.rule = rule; }
      if (r.note) was.note = r.note;
      if (r.essential !== undefined) was.essential = r.essential;
    });
  }
  ui.preview = null; ui.importText = ''; ui.mtab = 'items'; ui.search = ''; ui.mfilter = ''; save(); closeModal(); render(); window.scrollTo(0, 0);
  toast(replace ? `List replaced with ${plural(rows.length, 'item')}` : `${added} added, ${rows.length - added} updated`, () => { restore(before); save(); render(); });
}

function workbook(items) {
  const cats = S.categories.map(c => c.name), rules = S.rules.map(r => r.name), rows = Math.max(cats.length, rules.length);
  return PackingXlsx.write([
    { name: 'Items', widths: [32, 36, 22, 12, 40], rows: [['Item', 'Categories', 'Quantity', 'Essential', 'Note'], ...items],
      lists: [{ col: 'C', source: `Options!$A$2:$A$${rules.length + 1}` }, { col: 'D', source: '"Yes,No"' }] },
    { name: 'Options', widths: [28, 28], rows: [['Your quantity rules', 'Your categories'], ...Array.from({ length: rows }, (_, i) => [rules[i] || '', cats[i] || ''])] },
  ]);
}

/* Saves a file, then says so. In the iPhone Home Screen app an ordinary download opens a page with no way back,
   so there the file goes to the iPhone's own save sheet instead, which has Save to Files. */
function download(name, blob, saved) {
  const file = new File([blob], name, { type: blob.type });
  if (isIPhone && isApp && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file] }).then(() => toast(saved), err => { if (err.name !== 'AbortError') { console.error(err); toast("Couldn't save the file. Try again."); } });
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 120000); // iPhones ask first, and need the file until the answer
  toast(saved);
}

Object.assign(onClick, {
  preview() {
    try {
      ui.importText = document.getElementById('imptext').value; const rows = textToItems(ui.importText);
      if (rows.length) { ui.preview = { rows, source: '' }; render(); window.scrollTo(0, 0); } else toast('Type or paste a list first');
    } catch (err) { toast(FILE_PROBLEMS[err.message] || "Couldn't read that list."); }
  },
  cancelimport() { ui.preview = null; render(); },
  doimport() { applyImport(false); },
  askreplace() {
    const names = new Set(ui.preview.rows.map(r => r.name.toLowerCase())), gone = S.items.filter(it => !names.has(it.name.toLowerCase())).length;
    openModal(`<h2>Replace your master list?</h2><p class="lead">Your list becomes the ${plural(ui.preview.rows.length, 'item')} you're importing. ${gone ? `${plural(gone, 'item')} not in the import will be deleted.` : 'Nothing will be deleted.'} Your categories stay.</p>
      <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn danger solid" data-action="confirmreplace">Replace list</button></div>`);
  },
  confirmreplace() { applyImport(true); },
  template() { download('packing-list-template.xlsx', workbook([['Passport', 'Documents; Hand luggage', plainRule().name, 'No', 'Check expiry date'], ['Socks', 'Clothes', (S.rules.find(r => r.kind === 'nights') || plainRule()).name, 'Yes', ''], ['Sun cream', 'Toiletries; Beach', plainRule().name, 'No', '']]), 'Template downloaded'); },
  export() {
    download('packing-master-list.xlsx', workbook([...S.items].sort(byName).map(it => [it.name, itemCats(it).map(catName).join('; '), ruleText(it), it.essential ? 'Yes' : 'No', it.note])), 'Master list downloaded');
  },
});

Object.assign(onInput, {
  importtext(t) { ui.importText = t.value; },
});

Object.assign(onChange, {
  file(t) { if (t.files[0]) openFile(t.files[0]); },
});
