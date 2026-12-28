/* Pop-up dialogs, and the short messages at the bottom of the screen. */
'use strict';

const modalRoot = document.getElementById('modal-root');

let lastFocus = null;

/* Tapping outside a pop-up, or Escape, closes it, unless something was typed or chosen there that isn't saved yet.
   Check and "Items in" save as they go, so they always close. */
let changed = false;
const CHOICES = ['ecat', 'eess', 'erule', 'eamount', 'itemcat', 'ntnights', 'ntcat', 'nttpl', 'rulekind', 'bflip', 'bsetrule', 'resetall'];
modalRoot.addEventListener('input', () => { changed = true; });
modalRoot.addEventListener('click', e => { if (CHOICES.includes(e.target.closest('[data-action]')?.dataset.action)) changed = true; });
function leaveModal() {
  if (changed && !ui.check && !ui.catItems) toast('Not saved yet. Save it, or choose Cancel.'); else closeModal();
}

function openModal(html) {
  lastFocus = document.activeElement; changed = false;
  modalRoot.innerHTML = `<div class="backdrop" data-action="closemodal-bg"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const f = modalRoot.querySelector('input,button.primary,button'); if (f) f.focus();
}

function setModal(html) { const m = modalRoot.querySelector('.modal'); if (m) m.innerHTML = html; }

function closeModal() { modalRoot.innerHTML = ''; ui.edit = ui.nt = ui.deltrip = ui.rule = ui.catItems = ui.reset = ui.check = ui.restore = null; ui.confirmDelete = false; if (lastFocus && document.contains(lastFocus)) lastFocus.focus(); }

let toastTimer;

function toast(msg, undo) {
  const root = document.getElementById('toast-root');
  root.innerHTML = `<div class="toast" role="status"><span>${esc(msg)}</span>${undo ? '<button data-action="undo">Undo</button>' : ''}</div>`;
  toast.undo = undo;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { root.innerHTML = ''; toast.undo = null; }, 4500);
}

Object.assign(onClick, {
  closemodal() { closeModal(); },
  undo() { if (toast.undo) toast.undo(); document.getElementById('toast-root').innerHTML = ''; },
});
