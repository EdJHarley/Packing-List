/* Signing in and out, and full-page messages such as "You're offline". */
'use strict';

const PROBLEMS = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.',
  'auth/unauthorized-domain': `Firebase doesn't recognise this address yet. Add ${location.hostname} under Authentication > Settings > Authorized domains.`,
  'auth/operation-not-allowed': 'Google sign-in is switched off in Firebase. Turn it on under Authentication > Sign-in method.',
  'auth/network-request-failed': "Couldn't reach Google. Check your connection and try again.",
  'resource-exhausted': "Today's free Firebase allowance is used up. Your changes stay on this device until it resets.",
};

/* Opened from the Home Screen, without the browser around it */
const isApp = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isIPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function gateView() {
  const u = account.user, button = (action, label, cls = 'primary') => `<button class="btn ${cls}" data-action="${action}">${label}</button>`;
  const views = {
    loading: `<p class="lede">Opening…</p>`,
    signedout: `<p class="lede">${isApp && isIPhone ? "Sign in once here and this app stays signed in. It doesn't share Safari's sign-in." : 'Sign in once on this device and it stays signed in.'}</p>
      ${button('signin', 'Continue with Google')}
      <div class="err" role="alert">${esc(account.problem)}</div>
      <p class="preview-hint">${PREVIEW ? 'This is a preview, so the button skips the real Google sign-in and opens a sample list.' : 'Your lists are private to your account. <a href="privacy.html">Privacy</a>'}</p>${isApp && isIPhone ? '<p class="preview-hint">If the Google window gets stuck, close it and try again. You can also use the site in Safari.</p>' : ''}`,
    waiting: `<p class="lede">${navigator.onLine ? 'Fetching your lists…' : "You're offline. Connect to the internet once so this device can fetch your lists."}</p>${button('signout', 'Sign out', '')}`,
    blocked: `<p class="lede">Your lists couldn't be opened. Try again in a few minutes. If it keeps happening, tell the person who runs this site.</p>${button('reload', 'Try again')}${button('signout', 'Sign out', '')}`,
    failed: `<p class="lede">${esc(account.problem)}</p>${button('reload', 'Try again')}`,
  };
  return `<div class="login"><div class="login-card"><img class="login-icon" src="icons/icon.svg" alt=""><h1>${esc(siteName)}</h1>${views[account.stage]}</div></div>`;
}

function setStage(stage, problem = '') { account.stage = stage; account.problem = problem; render(); }

async function signIn() {
  if (PREVIEW) { write('packing-preview-in', true); setStage('ready'); return; }
  try { await account.sync.signIn(); }
  catch (err) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err.code)) return;
    setStage('signedout', PROBLEMS[err.code] || `Sign-in didn't work (${err.code || err.message}). Try again.`);
  }
}

/* force: leave at once, because the account was deleted on another device */
function signOut(force) {
  if (PREVIEW) { write('packing-preview-in', false); setStage('signedout'); return; }
  if (force !== true && account.stage === 'ready' && account.sync.hasUnsent()) { toast("Some changes haven't synced yet. Sign out once you're back online."); return; }
  account.sync.signOut();
}

Object.assign(onClick, {
  signin() { signIn(); },
  signout() { signOut(); },
  reload() { location.reload(); },
});
