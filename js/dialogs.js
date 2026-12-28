/* Pop-up dialogs, and the short messages at the bottom of the screen. */
'use strict';

const modalRoot = document.getElementById('modal-root');

let lastFocus = null;

function openModal(html) {
  lastFocus = document.activeElement;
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
