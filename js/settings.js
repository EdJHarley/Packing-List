/* The Settings page: its tabs, and the General tab with upload, download, reset and sign-out. */
'use strict';

function settingsView() {
  const tabs = [['general', 'General'], ['cats', 'Categories'], ['rules', 'Quantities']];
  return `<div class="page-head"><h1>Settings</h1></div>
  <div class="seg">${tabs.map(([k, l]) => `<button data-action="stab" data-s="${k}" aria-current="${ui.stab === k}">${l}</button>`).join('')}</div>
  ${{ general: generalView, cats: catsView, rules: rulesView }[ui.stab]()}`;
}

function generalView() {
  const sync = { synced: 'Everything is synced.', saving: 'Saving your latest changes…', offline: "Offline. Changes are kept on this device and sync when you reconnect." };
  return `<section class="sect side"><h2>Your master list</h2><p>${S.items.length ? `${plural(S.items.length, 'item')} in your list.` : 'Your list is empty.'} Use Excel to edit it on a computer. It leaves out your trips, so use Backup below to keep a full copy.</p>
    <div class="toolbar">${filePicker('Upload Excel file', 'primary')}<button class="btn" data-action="export" ${S.items.length ? '' : 'disabled'}>Download as Excel</button><button class="btn danger" data-action="reset">Reset</button></div></section>
  ${templatesSection()}
  ${backupSection()}
  <section class="sect side"><h2>Your account</h2><p>${PREVIEW ? 'Your Google account shows here on the real site.' : `Signed in with Google as <b>${esc(account.user.email)}</b>. Your lists are private to your account.`}</p>
    <div class="toolbar"><button class="btn" data-action="signout">Sign out of this device</button><button class="btn danger" data-action="deleteaccount">Delete my account</button></div></section>
  ${isIPhone && !isApp ? `<section class="sect side"><h2>Add to your Home Screen</h2><p>In Safari, tap the Share button, then Add to Home Screen. If you see Open as Web App, leave it on. Then open Packing from your Home Screen and sign in once more, because the app doesn't share Safari's sign-in.</p></section>` : ''}
  <section class="sect side"><h2>Share this site</h2><p>Anyone with a Google account can use it. ${account.template === 'owner' ? 'They start with an empty list and can copy your master list once, including notes. They never see your trips, and nothing they do changes your list.' : 'They start with their own empty list and never see yours.'}</p>
    <button class="btn" data-action="share">Share link</button></section>
  <section class="sect side"><h2>Sync</h2><p role="status">${PREVIEW ? 'Off in the preview. Changes stay in this browser.' : sync[account.status]}</p>
    ${PREVIEW ? '<button class="btn" data-action="resetdemo">Restore sample data</button>' : ''}</section>
  <p class="help"><a href="privacy.html">Privacy</a>. Site version ${esc(document.querySelector('meta[name=version]').content)}</p>`;
}

function resetModal() {
  return `<h2>Reset your master list?</h2><p class="lead">This deletes all ${plural(S.items.length, 'item')} from your own list, on all your devices. Nobody else's list changes. Your trips keep their names, nights and trip-only items.</p>
    <button type="button" class="switch" data-action="resetall" aria-pressed="${ui.reset.all}"><span class="knob"></span><span>Also reset categories and quantities<small>Deletes your categories and brings back the standard quantity rules</small></span></button>
    <div class="actions"><button class="btn left" data-action="backup">Download a backup first</button><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn danger solid" data-action="confirmreset">Reset</button></div>`;
}

async function deleteAccount() {
  if (PREVIEW) { closeModal(); toast('This only works on the real site'); return; }
  if (!navigator.onLine) { closeModal(); toast('Connect to the internet to delete your account'); return; }
  try { await account.sync.deleteAccount(); }
  catch (err) {
    closeModal();
    toast(err.code === 'auth/user-mismatch' ? 'That was a different Google account. Nothing was deleted.' : err.code === 'auth/popup-closed-by-user' ? 'Nothing was deleted' : PROBLEMS[err.code] || `Couldn't delete your account (${err.code || 'unknown'}). Try again.`);
  }
}

Object.assign(onClick, {
  share() {
    const url = location.origin + location.pathname;
    if (navigator.share) navigator.share({ title: siteName, url }).catch(() => {});
    else navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast(url));
  },
  deleteaccount() {
    openModal(`<h2>Delete your account?</h2><p class="lead">This permanently deletes all your lists on every device. Your Google account itself isn't affected. Google will ask you to sign in once more to confirm it's you.</p>
      <div class="actions"><button class="btn left" data-action="backup">Download a backup first</button><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn danger solid" data-action="confirmdeleteaccount">Delete account</button></div>`);
  },
  confirmdeleteaccount() { deleteAccount(); },
  stab(t) { ui.stab = t.dataset.s; render(); refocus(t); },
  reset() { ui.reset = { all: false }; openModal(resetModal()); },
  resetall() { ui.reset.all = !ui.reset.all; setModal(resetModal()); },
  confirmreset() {
    const before = snapshot();
    S.items.forEach(it => { trips().forEach(t => { delete t.states[it.id]; }); }); S.items = [];
    if (ui.reset.all) { S.categories = []; trips().forEach(t => { t.cats = []; }); S.rules = PackingSync.defaultRules(); }
    ui.preview = null; save(); closeModal(); render();
    toast('Master list reset', () => { restore(before); save(); render(); });
  },
  resetdemo() { S = seed(); ui.preview = null; save(); render(); toast('Sample data restored'); },
});
