/* Settings > Quantities: the rules for how many of an item to pack. */
'use strict';

/* How many of an item to pack. Each item points to a rule, and the number itself is worked out per trip.
   People edit their own rules under Settings > Quantities. */
const KINDS = {
  none:   { label: 'No number', hint: 'For things you take one of' },
  nights: { label: 'By nights', hint: 'Follows the length of the trip' },
  fixed:  { label: 'Set number', hint: 'Same start every trip' },
};

function describeRule(r) {
  if (r.kind === 'none') return 'No number shown';
  if (r.kind === 'fixed') return `Starts at ${r.amount}`;
  return (r.every > 1 ? `${r.amount} for every ${r.every} nights` : `${r.amount} per night`) + (r.extra ? `, plus ${r.extra}` : '') + (r.max ? `, up to ${r.max}` : '');
}

function ruleQty(r, nights) {
  if (r.kind === 'none') return null;
  if (r.kind === 'fixed') return r.amount;
  const n = Math.ceil(nights / r.every) * r.amount + r.extra;
  return Math.max(1, r.max ? Math.min(r.max, n) : n);
}

function rulesView() {
  return `<p class="help">These are the choices for how many of an item to pack. Changing one updates every item that uses it, except items with their own amount. You can still change the number for a single trip.</p>
    <div class="sheet">${S.rules.map((r, i) => `<div class="rrow" data-row="${r.id}">
      <button class="rmain" data-action="editrule" data-id="${r.id}"><span>${esc(r.name)}<small>${describeRule(r)}, used by ${plural(S.items.filter(it => ruleOf(it) === r).length, 'item')}</small></span></button>
      <button class="iconbtn" data-action="ruleup" data-id="${r.id}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(r.name)} up">${I.up}</button>
      <button class="iconbtn" data-action="ruledown" data-id="${r.id}" ${i === S.rules.length - 1 ? 'disabled' : ''} aria-label="Move ${esc(r.name)} down">${I.down}</button>
      <button class="iconbtn del" data-action="ruledel" data-id="${r.id}" ${S.rules.length < 2 ? 'disabled' : ''} aria-label="Delete ${esc(r.name)}">${I.bin}</button>
    </div>`).join('')}</div>
    <div style="margin-top:20px"><button class="btn primary" data-action="addrule">Add a rule</button></div>`;
}

function ruleModal() {
  const r = ui.rule, num = (k, label, min, max) => `<div class="field"><label for="r${k}">${label}</label><input class="input" id="r${k}" name="${k}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${r[k] || (min ? min : '')}" data-input="rulenum" ${min ? 'required' : 'placeholder="None"'}></div>`;
  return `<form data-form="rule" autocomplete="off"><h2>${r.id ? 'Edit rule' : 'Add a rule'}</h2>
    <div class="field"><label for="rname">Name</label><input class="input" id="rname" name="name" maxlength="40" value="${esc(r.name)}" placeholder="e.g. Every other night" required></div>
    <div class="field"><span class="label">How it works</span><div class="rules three" role="group" aria-label="How it works">
      ${Object.entries(KINDS).map(([k, x]) => `<button type="button" data-action="rulekind" data-kind="${k}" aria-pressed="${r.kind === k}">${x.label}<small>${x.hint}</small></button>`).join('')}</div></div>
    ${r.kind === 'nights' ? `<div class="pair">${num('amount', 'Pack this many', 1, 99)}${num('every', 'For every … nights', 1, 60)}${num('extra', 'Plus extra', 0, 99)}${num('max', 'No more than', 0, 99)}</div>` : r.kind === 'fixed' ? num('amount', 'Start at', 1, 99) : ''}
    <p class="example" id="rexample" aria-live="polite">${ruleExample(r)}</p>
    <div class="actions"><button type="button" class="btn quiet" data-action="closemodal">Cancel</button><button class="btn primary">${r.id ? 'Save changes' : 'Add rule'}</button></div></form>`;
}

function ruleExample(r) {
  if (r.kind === 'none') return 'The trip page shows no number.';
  if (r.kind === 'fixed') return `Every trip starts at ${ruleQty(r, 0)}, and you can change it on the trip page.`;
  return `2 nights: ${ruleQty(r, 2)}. 7 nights: ${ruleQty(r, 7)}. 14 nights: ${ruleQty(r, 14)}.`;
}

function readRuleForm() {
  const f = modalRoot.querySelector('form[data-form="rule"]'); if (!f) return;
  ui.rule.name = f.elements.name.value;
  [['amount', 1, 99], ['every', 1, 60], ['extra', 0, 99], ['max', 0, 99]].forEach(([k, lo, hi]) => { if (f.elements[k]) ui.rule[k] = Math.min(hi, Math.max(lo, Math.round(Number(f.elements[k].value)) || lo)); });
}

Object.assign(onClick, {
  addrule() { ui.rule = { ...PackingSync.newRule(), id: null, name: '', kind: 'nights' }; openModal(ruleModal()); },
  editrule(t, id) { ui.rule = { ...S.rules.find(r => r.id === id) }; openModal(ruleModal()); },
  rulekind(t) { readRuleForm(); ui.rule.kind = t.dataset.kind; setModal(ruleModal()); },
  ruleup(t, id, a) { move(S.rules, id, -1, a); },
  ruledown(t, id, a) { move(S.rules, id, 1, a); },
  ruledel(t, id) {
    const rule = S.rules.find(r => r.id === id), n = S.items.filter(it => ruleOf(it) === rule).length, rest = S.rules.filter(r => r.id !== id);
    openModal(`<h2>Delete “${esc(rule.name)}”?</h2>${n ? `<div class="field" style="margin:12px 0 0"><label for="rmove">Move its ${plural(n, 'item')} to</label><select class="input" id="rmove">${rest.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></div>` : '<p class="lead">No items use it.</p>'}
      <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn danger solid" data-action="confirmruledel" data-id="${id}">Delete rule</button></div>`);
  },
  confirmruledel(t, id) {
    const to = (document.getElementById('rmove') || {}).value, rule = S.rules.find(r => r.id === id);
    if (rule && S.rules.length > 1) { if (to) S.items.forEach(it => { if (ruleOf(it) === rule) it.rule = to; }); S.rules = S.rules.filter(r => r !== rule); save(); }
    closeModal(); render();
  },
});

Object.assign(onSubmit, {
  rule() {
    readRuleForm(); const r = { ...ui.rule, name: ui.rule.name.trim() }; if (!r.name) return;
    if (S.rules.some(x => x.id !== r.id && squash(x.name) === squash(r.name))) { toast('Another rule has that name'); return; }
    const was = r.id && S.rules.find(x => x.id === r.id);
    if (was) Object.assign(was, r); else S.rules.push({ ...r, id: r.id || uid() });
    save(); closeModal(); render(); toast(was ? 'Changes saved' : `${r.name} added`);
  },
});

Object.assign(onInput, {
  rulenum() { readRuleForm(); document.getElementById('rexample').textContent = ruleExample(ui.rule); },
});
