/* Loaded last: connects clicks and typing to the other files, then opens the site. */
'use strict';

document.addEventListener('click', e => {
  const t = e.target.closest('[data-action]'); if (!t) return;
  const a = t.dataset.action;
  if (a === 'closemodal-bg') { if (e.target === t) leaveModal(); return; }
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
      onUser(user) { account.user = user; account.template = ''; if (!user) { S = PackingSync.emptyState(); forgetBefore(); } setStage(user ? 'waiting' : 'signedout'); },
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

/* The Home Screen app has no reload button and can stay open for days. When it comes back after half an hour or more,
   it reloads if a newer version of the site is out, unless something is open, being typed or not yet synced. */
if (isApp && !PREVIEW) {
  let left = Date.now();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { left = Date.now(); return; }
    if (Date.now() - left < 30 * 60000 || !navigator.onLine) return;
    const version = html => (html.match(/name="version" content="([^"]+)"/) || [])[1];
    const live = version(await fetch('./', { cache: 'no-cache' }).then(r => r.ok ? r.text() : '').catch(() => ''));
    const busy = modalRoot.innerHTML || document.activeElement.matches('input,textarea,select') || ui.preview || ui.importText || account.sync?.hasUnsent();
    if (live && live !== document.querySelector('meta[name=version]').content && !busy) location.reload();
  });
}
