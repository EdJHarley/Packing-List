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
  modalRoot.innerHTML = `<div class="backdrop" data-action="closemodal-bg"><div class="modal" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`;
  let f = modalRoot.querySelector('input,button.primary,button');
  // On a phone, only a box that has to be filled in brings the keyboard up by itself
  if (f?.matches('input') && matchMedia('(hover: none)').matches && !(f.required && !f.value)) f = modalRoot.querySelector('.modal');
  if (f) f.focus();
  fitModal();
}

/* The page behind a pop-up stays still. layout.css stops it scrolling; iPhones also need this, or a swipe past the end
   of the pop-up, or on the dark area around it, moves the page. */
let touchFrom = null;
modalRoot.addEventListener('touchstart', e => { touchFrom = e.touches[0].clientY; }, { passive: true });
modalRoot.addEventListener('touchmove', e => {
  if (e.touches.length > 1 || !e.cancelable) return;
  const dy = e.touches[0].clientY - touchFrom;
  const moves = el => /auto|scroll/.test(getComputedStyle(el).overflowY) && (dy > 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1);
  for (let el = e.target; el && el !== modalRoot; el = el.parentElement) if (moves(el)) return;
  e.preventDefault();
}, { passive: false });

/* Keeps the pop-up, and its buttons, above a phone's keyboard. `full` is the height without one: some phones shrink the
   whole page for the keyboard, so it is the tallest seen at this width. */
let full = { width: 0, height: 0 };
function fitModal() {
  const v = window.visualViewport, b = modalRoot.firstElementChild; if (!v || !b) return;
  if (full.width !== innerWidth) full = { width: innerWidth, height: 0 };
  full.height = Math.max(full.height, document.documentElement.clientHeight, v.height);
  const keyboard = v.scale < 1.05 && full.height - v.height > 120;
  b.classList.toggle('typing', keyboard);
  b.style.top = keyboard ? `${v.offsetTop}px` : ''; b.style.height = keyboard ? `${v.height}px` : ''; b.style.bottom = keyboard ? 'auto' : '';
  const m = b.firstElementChild, el = document.activeElement; if (!keyboard || !m.contains(el) || !el.matches('input,textarea')) return;
  const under = el.getBoundingClientRect().bottom + 12 - (m.querySelector('.actions') || m).getBoundingClientRect().top;
  if (m.querySelector('.actions') && under > 0) m.scrollTop += under;
}
/* A tap on an empty part, or outside, first only puts the keyboard away */
modalRoot.addEventListener('click', e => {
  if (!modalRoot.querySelector('.typing') || e.target.closest('button,input,textarea,select,label,a')) return;
  document.activeElement.blur(); e.stopPropagation();
});
window.visualViewport?.addEventListener('resize', fitModal);
window.visualViewport?.addEventListener('scroll', fitModal);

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
