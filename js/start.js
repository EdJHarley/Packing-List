/* Loaded last: connects clicks and typing to the other files, then opens the site. */
'use strict';

document.addEventListener('click', e => {
  const t = e.target.closest('[data-action]'); if (!t) return;
  const a = t.dataset.action;
  if (a === 'closemodal-bg') { if (e.target === t) closeModal(); return; }
  onClick[a](t, t.dataset.id, a);
});
document.addEventListener('submit', e => {
  const f = e.target; if (!f.dataset.form) return;
  e.preventDefault();
  onSubmit[f.dataset.form](name => (f.elements[name] || {}).value || '', f);
});
document.addEventListener('input', e => onInput[e.target.dataset.input]?.(e.target));
document.addEventListener('change', e => onChange[e.target.dataset.input]?.(e.target));

async function start() {
  document.title = siteName;
  if (PREVIEW) { setStage(read('packing-preview-in') ? 'ready' : 'signedout'); return; }
  render();
  try {
    account.sync = await PackingSync.connect(firebaseConfig, {
      onUser(user) { account.user = user; account.template = ''; if (!user) S = PackingSync.emptyState(); setStage(user ? 'waiting' : 'signedout'); },
      onData(state) { S = state; if (account.stage === 'ready') refresh(); else setStage('ready'); },
      onTemplate(what) { account.template = what; if (account.stage === 'ready') refresh(); },
      onDeleted() { signOut(true); },
      onStatus(status) {
        if (account.status === status) return;
        account.status = status;
        const b = document.getElementById('offline'); if (b) b.hidden = status !== 'offline';
        if (account.stage === 'waiting') render();
        else if (account.stage === 'ready' && ui.tab === 'settings' && !modalRoot.innerHTML) refresh();
      },
      onProblem(code) {
        if (code === 'permission-denied') { closeModal(); setStage('blocked'); }
        else if (account.stage === 'ready') toast(PROBLEMS[code] || `Couldn't sync (${code}). Reload the page to try again.`);
        else setStage('failed', PROBLEMS[code] || `Couldn't fetch your lists (${code}).`);
      },
    });
  } catch (err) { console.error(err); setStage('failed', "Couldn't load the site fully. Check your connection."); }
}

start();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !PREVIEW) navigator.serviceWorker.register('sw.js');
