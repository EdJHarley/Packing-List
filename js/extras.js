/* Trip-only items: the pop-up when one is tapped, and moving it to the master list. The item pop-up itself is in master.js. */
'use strict';

const extraById = id => S.trip.extras.find(e => e.id === id);

/* Puts the new master list item in the trip-only item's place, with its ticks and quantity. `from` is { trip, id }.
   Returns what Undo has to do. */
function replaceExtra(from, it) {
  const t = trips().find(x => x.id === from.trip), pos = t ? t.extras.findIndex(e => e.id === from.id) : -1;
  if (pos < 0) return null; // removed on another device meanwhile
  const [extra] = t.extras.splice(pos, 1), was = t.states[extra.id];
  t.states[it.id] = { bed: false, packed: false, nn: false, ...was }; delete t.states[extra.id];
  if (!inTrip(it, t)) t.states[it.id].add = true; // its categories aren't on this trip, but the item is
  return () => {
    S.items = S.items.filter(i => i.id !== it.id); trips().forEach(x => { delete x.states[it.id]; });
    const now = trips().find(x => x.id === from.trip);
    if (now) { now.extras.splice(pos, 0, extra); if (was) now.states[extra.id] = was; }
    save(); render();
  };
}

Object.assign(onClick, {
  extra(t, id) {
    const e = extraById(id); if (!e) return;
    ui.focusId = id;
    openModal(`<h2>${esc(e.name)}</h2><p class="lead">This is only on ${esc(tripName(S.trip))}. Move it to your master list to have it for other trips too. It stays on this one, with its ticks.</p>
      <div class="actions"><button class="btn quiet" data-action="closemodal">Cancel</button><button class="btn primary" data-action="extramove" data-id="${id}">Move to master list</button></div>`);
  },
  extramove(t, id) {
    const e = extraById(id); if (!e) { closeModal(); return; }
    ui.edit = { id: null, from: { trip: S.trip.id, id }, name: e.name, note: '', rule: plainRule().id, essential: false, cats: [] }; setModal(editModal());
    modalRoot.querySelector('.modal').scrollTop = 0;
  },
});
