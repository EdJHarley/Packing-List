const assert = require('assert'), fs = require('fs'), path = require('path'), { serve, route, launch, run, row, tab, settings } = require('./lib');
(async () => {
  const listed = (p, rows) => p.locator(rows).evaluateAll(x => new Set(x.map(r => r.dataset.id)).size); // an item is listed under each of its categories
  const server = await serve(5501), browser = await launch(), errors = []; let A, B, F, F2, N, O, G, G2;
  const device = async (email, viewport = { width: 390, height: 844 }) => {
    const c = await browser.newContext({ viewport, serviceWorkers: 'block' }); await route(c, true);
    const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(e => { window.__email = e; }, email); await p.goto('http://127.0.0.1:5501/packing/'); await p.click('[data-action=signin]'); return p;
  };
  const importText = async (p, text) => { await tab(p, 'master'); await p.click('[data-m=import] >> nth=0'); await p.fill('#imptext', text); await p.click('[data-action=preview]'); await p.click('[data-action=doimport]'); };
  // The database as the console sees it, past the rules
  const raw = async (doc, fields) => (await fetch(`http://127.0.0.1:8080/v1/projects/demo-pack/databases/(default)/documents/${doc}`, { method: fields ? 'PATCH' : 'GET', headers: { authorization: 'Bearer owner' }, ...(fields && { body: JSON.stringify({ fields }) }) })).json();
  const encode = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(encode) } } : { mapValue: { fields: fieldsOf(v) } };
  const fieldsOf = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, encode(v)]));
  const recordWith = async item => (await raw('users')).documents.find(d => JSON.stringify(d.fields.items || {}).includes(`"${item}"`));
  const templateHas = async item => { for (let i = 0; i < 50; i++) { if (JSON.stringify(await raw('shared/template')).includes(`"${item}"`)) return; await new Promise(r => setTimeout(r, 100)); } throw new Error(`${item} never reached the template`); };
  const names = p => p.locator('.nm').allTextContents();
  await run([
    ['new account starts empty', async () => { A = await device('you@example.com'); await A.waitForSelector('text=Your master list is empty'); }],
    ['second device gets the list in the same order', async () => {
      await importText(A, 'Essentials:\nToothbrush | Toiletries\nSocks | Clothes\n\nClothes:\nJumper\nShirt\nZebra hat\nApron');
      B = await device('you@example.com', { width: 1280, height: 800 }); await B.waitForSelector('.row');
      await tab(A, 'trip'); await A.click('[data-action=catsopen]'); await A.click('.setup [data-cat=_all]'); await row(B, 'Jumper').waitFor(); assert.deepEqual(await names(B), await names(A));
    }],
    ['ticks sync live', async () => { await row(A, 'Jumper').locator('.tick.packed').click(); await B.waitForSelector('.row.is-packed'); }],
    ['typing survives a change from another device', async () => {
      await B.fill('.quickadd input', 'half typed'); await B.focus('.trip-name'); await B.keyboard.type('Rome');
      await row(A, 'Socks').locator('.tick.bed').click(); await B.waitForFunction(() => document.querySelectorAll('.tick.bed[aria-pressed=true]').length === 2);
      assert.equal(await B.inputValue('.quickadd input'), 'half typed'); await B.keyboard.type('!'); assert.equal(await B.inputValue('.trip-name'), 'Rome!');
      await A.waitForFunction(() => document.querySelector('.trip-name').value === 'Rome!'); await B.fill('.quickadd input', '');
    }],
    ['offline ticks on both devices merge, and sign-out waits', async () => {
      await A.context().setOffline(true); await A.waitForSelector('#offline:not([hidden])');
      await row(A, 'Shirt').locator('.tick.packed').click(); await row(B, 'Toothbrush').locator('.tick.packed').click(); await A.waitForTimeout(700);
      await settings(A, 'general'); await A.click('[data-action=signout]'); await A.waitForSelector("text=haven't synced yet");
      await A.context().setOffline(false); await tab(A, 'trip');
      for (const p of [A, B]) await p.waitForFunction(() => document.querySelectorAll('.row.is-packed').length === 3, null, { timeout: 40000 });
    }],
    ['category and rule edits sync', async () => {
      await settings(A, 'cats'); await A.click('[data-action=catdown] >> nth=0'); await A.click('.catrow:not(.fixed) >> nth=1 >> [data-action=catdel]'); await A.click('[data-action=confirmcatdel]');
      await settings(A, 'rules'); await A.click('.rmain >> nth=1'); await A.fill('[name=name]', 'Loads'); await A.fill('[name=extra]', '4'); await A.click('.modal .primary');
      await settings(B, 'rules'); await B.waitForSelector('text=1 per night, plus 4'); await B.click('[data-s=cats]'); assert.equal(await B.locator('.catrow:not(.fixed)').count(), 1);
    }],
    ['a category and a usual amount set in the item pop-up sync, and clearing the amount does too', async () => {
      const edit = async (p, steps) => { await tab(p, 'master'); await p.click('.mrow >> nth=0'); await steps(); await p.click('.modal .primary'); };
      const step = d => A.click(`.modal [data-action=eamount][data-d="${d}"]`);
      await edit(A, async () => { await A.click('.modal [data-action=erule]:has-text("Choose each trip")'); await step(1); await step(1); await A.fill('.modal [name=newcat]', 'Popup'); await A.keyboard.press('Enter'); });
      await tab(B, 'master'); await B.waitForSelector('.mrow:has-text("Popup"):has-text("Choose each trip: 3")');
      await edit(A, async () => { await step(-1); await step(-1); }); await B.waitForFunction(() => !S.items.some(it => 'amount' in it));
      assert.equal(await listed(B, '.mrow:has-text("Popup"):has-text("Choose each trip")'), 1);
    }],
    ['another person gets their own empty list', async () => { F = await device('Pal@example.com'); await F.waitForSelector('text=Your master list is empty'); }],
    ["their list syncs across their devices only", async () => {
      await importText(F, 'Snorkel\nFlippers'); F2 = await device('Pal@example.com'); await tab(F2, 'master'); await F2.waitForSelector('.mrow:has-text("Snorkel")');
      await tab(B, 'master'); assert.equal(await listed(B, '.mrow'), 6); assert.equal(await listed(B, '.mrow:has-text("Snorkel")'), 0); assert.equal(await listed(F, '.mrow'), 2);
    }],
    ["reset clears one person's list on all their devices, and Undo brings it back", async () => {
      const reset = async () => { await settings(F, 'general'); await F.click('[data-action=reset]'); await F.click('[data-action=confirmreset]'); };
      await reset(); await F2.waitForSelector('text=Nothing here yet'); await F.click('[data-action=undo]'); await F2.waitForSelector('.mrow:has-text("Snorkel")');
      await reset(); await F2.waitForSelector('text=Nothing here yet'); assert.equal(await listed(B, '.mrow'), 6);
    }],
    ['deleting an account removes the record, signs out every device and leaves others alone', async () => {
      await settings(F, 'general'); await F.click('[data-action=deleteaccount]'); await F.click('[data-action=confirmdeleteaccount]');
      for (const p of [F, F2]) await p.waitForSelector('[data-action=signin]');
      const { documents } = await (await fetch('http://127.0.0.1:8080/v1/projects/demo-pack/databases/(default)/documents/users', { headers: { authorization: 'Bearer owner' } })).json();
      assert.equal(documents.length, 1); assert.equal(await listed(B, '.mrow'), 6);
      await F.click('[data-action=signin]'); await F.waitForSelector('text=Your master list is empty');
    }],
    ['a new trip opens on the other device', async () => {
      await tab(B, 'trip'); await tab(A, 'trip'); await A.waitForFunction(() => trips().length === 1); await A.click('[data-action=newtrip]'); await A.fill('#tname', 'Leeds'); await A.click('[data-action=confirmnewtrip]');
      await B.waitForFunction(() => document.querySelector('.trip-name').value === 'Leeds'); assert.equal(await B.locator('.is-packed').count(), 0);
    }],
    ['trips keep their own ticks, and switching follows on the other device', async () => {
      await row(A, 'Socks').locator('.tick.bed').click(); await A.click('.tripbtn:has-text("Rome!")'); await B.waitForFunction(() => document.querySelector('.trip-name').value === 'Rome!');
      assert.equal(await B.locator('.is-packed').count(), 3); await B.click('.tripbtn:has-text("Leeds")'); await A.waitForFunction(() => document.querySelector('.trip-name').value === 'Leeds');
      assert.equal(await A.locator('.tick.bed[aria-pressed=true]').count(), 1); assert.equal(await A.locator('.is-packed').count(), 0);
    }],
    ['deleting a trip syncs, and Undo brings it back', async () => {
      await A.click('[data-action=deltrip]'); await A.click('[data-action=confirmdeltrip]'); await B.waitForFunction(() => trips().length === 1 && S.trip.name === 'Rome!'); assert.equal(await B.locator('.is-packed').count(), 3);
      await A.click('[data-action=undo]'); await B.waitForFunction(() => trips().length === 2 && S.trip.name === 'Leeds'); assert.equal(await B.locator('.tick.bed[aria-pressed=true]').count(), 1);
    }],
    ['a trip template syncs, a trip made from it does too, and updating it reaches the other device', async () => {
      const T = await device('tpl@example.com'), U = await device('tpl@example.com'); await importText(T, 'Essentials:\nHat\nCoat\nScarf'); await tab(T, 'trip'); await row(T, 'Coat').locator('.nn').click(); await T.click('[data-action=savetpl]'); await T.fill('#tplname', 'Winter'); await T.keyboard.press('Enter');
      await U.waitForFunction(() => S.templates.length === 1 && S.trip.from === S.templates[0].id); await U.click('[data-action=newtrip]'); await U.click('.tplpick >> text="Winter"'); await U.click('[data-action=confirmnewtrip]'); await T.waitForFunction(() => S.trip.name === 'Winter' && trips().length === 2); assert.equal(await row(T, 'Coat').count(), 0);
      await row(T, 'Scarf').locator('.nn').click(); await T.click('[data-action=savetpl]'); await T.click('[data-action=updatetpl]'); await U.waitForFunction(() => Object.keys(S.templates[0].items).length === 2);
      await U.waitForTimeout(800); await U.reload(); await U.waitForSelector('.row'); assert.deepEqual(await U.evaluate(() => [trips().length, S.templates.length, S.templates[0].name]), [2, 1, 'Winter']); await T.context().close(); await U.context().close();
    }],
    ['with the last trip deleted there are none, on every device and after a reload, and Undo brings it back', async () => {
      const del = async p => { await p.click('[data-action=deltrip]'); await p.click('[data-action=confirmdeltrip]'); }, none = p => p.waitForSelector('text=You have no trips', { timeout: 40000 });
      G = await device('trips@example.com'); await importText(G, 'Essentials:\nHat\nCoat'); await tab(G, 'trip'); await G.fill('.trip-name', 'Oslo'); await row(G, 'Hat').locator('.tick.packed').click();
      G2 = await device('trips@example.com'); await G2.waitForFunction(() => document.querySelector('.trip-name')?.value === 'Oslo'); await del(G); await none(G); await none(G2);
      await G.click('[data-action=undo]'); await G2.waitForSelector('.row.is-packed'); assert.equal(await G2.inputValue('.trip-name'), 'Oslo');
      // deleted offline, while the other device ticks something on that trip
      await G.context().setOffline(true); await G.waitForSelector('#offline:not([hidden])'); await del(G); await none(G); await row(G2, 'Coat').locator('.tick.bed').click(); await G2.waitForTimeout(700);
      await G.context().setOffline(false); await none(G2); await none(G); await G2.waitForTimeout(700); await G2.reload(); await none(G2);
      await G2.click('[data-action=newtrip]'); await G2.fill('#tname', 'Bergen'); await G2.click('[data-action=confirmnewtrip]'); await G.waitForFunction(() => document.querySelector('.trip-name')?.value === 'Bergen'); assert.equal(await G.locator('.tripbtn:not(.new)').count(), 1); assert.equal(await G.locator('.is-packed').count(), 0);
    }],
    ['a trip saved before there were several trips stays complete when another is added', async () => {
      G = await device('older@example.com'); await G.waitForSelector('text=Your master list is empty'); await settings(G, 'general'); await G.waitForSelector('text=Everything is synced.');
      const id = (await raw('users')).documents.sort((a, b) => a.createTime < b.createTime ? 1 : -1)[0].name.split('/').pop();
      await raw(`users/${id}`, fieldsOf(JSON.parse(fs.readFileSync(path.join(__dirname, 'saved/2026-12-28.json'), 'utf8')))); await tab(G, 'trip'); await G.waitForFunction(() => S.trip.name === 'Rome'); const was = await G.evaluate(() => JSON.stringify(S.trip.states));
      await G.click('[data-action=newtrip]'); await G.fill('#tname', 'Bergen'); await G.click('[data-action=confirmnewtrip]'); await G.waitForTimeout(1200);
      G2 = await device('older@example.com'); await G2.click('.tripbtn:has-text("Rome")'); await G2.waitForFunction(() => S.trip.nights === 5 && S.trip.cats.join() === 'c1,_none'); assert.equal(await G2.locator('.tripbtn:not(.new)').count(), 2);
      assert.deepEqual(await G2.evaluate(() => [S.trip.states.i1.packed, S.trip.states.i1.qty, S.trip.states.i2.nn, S.trip.extras[0].name]), [true, 4, true, 'Guidebook']);
    }],
    ['restoring a backup reaches the other device, survives a reload, and signing out forgets the way back', async () => {
      const text = await G.evaluate(() => makeBackup()), lists = p => p.evaluate(() => JSON.stringify(PackingSync.toDoc(S))), sorted = async p => { const sort = v => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v; return sort(JSON.parse(await lists(p))); }, was = await sorted(G);
      await G.click('[data-action=deltrip]'); await G.click('[data-action=confirmdeltrip]'); await importText(G, 'Kite'); await G2.waitForFunction(() => S.items.some(i => i.name === 'Kite') && trips().length === 1);
      await settings(G, 'general'); await G.setInputFiles('[data-input=backupfile]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await G.click('[data-action=confirmrestore]');
      await G2.waitForFunction(() => trips().length === 2 && !S.items.some(i => i.name === 'Kite')); assert.deepEqual(await sorted(G2), was); await G.waitForSelector('text=Everything is synced.'); await G.reload(); await G.waitForSelector('.main'); assert.deepEqual(await sorted(G), was);
      await settings(G, 'general'); assert.equal(await G.locator('[data-action=gobackrestore]').count(), 1); await Promise.all([G.waitForEvent('load'), G.click('[data-action=signout]')]); await G.waitForSelector('[data-action=signin]'); assert.equal(await G.evaluate(() => localStorage.getItem('packing-before-restore')), null);
    }],
    ['no template is offered until the owner is set up', async () => { await tab(F, 'master'); assert.equal(await F.locator('[data-action=copytemplate]').count(), 0); }],
    ["naming the owner shares their master list, not their trips, and leaves their record alone", async () => {
      await settings(A, 'general'); await A.waitForSelector('text=Everything is synced.'); const before = await recordWith('Jumper');
      await raw('site/owner', fieldsOf({ email: 'you@example.com' })); for (const p of [A, B]) { await p.reload(); await p.waitForSelector('.main'); }
      await templateHas('Jumper'); const t = await raw('shared/template');
      assert.deepEqual(Object.keys(t.fields).sort(), ['categories', 'items', 'rules']); assert(!/Leeds|Rome|example\.com/.test(JSON.stringify(t)));
      await settings(A, 'general'); await A.waitForSelector('text=can copy your master list once'); assert.deepEqual(await recordWith('Jumper'), before);
      await tab(A, 'master'); await A.click('[data-m=import]'); assert.equal(await A.locator('[data-action=copytemplate]').count(), 0);
    }],
    ['a new person copies the template as it is at that moment', async () => {
      N = await device('new@example.com'); await N.waitForSelector('[data-action=copytemplate]'); if (process.env.SHOTS) await N.screenshot({ path: path.join(process.env.SHOTS, 'template-trip.png') });
      await tab(A, 'master'); await A.click('[data-action=additem]'); await A.fill('#ename', 'Latest thing'); await A.click('.modal .primary'); await templateHas('Latest thing');
      const before = await recordWith('Latest thing'); await tab(N, 'master'); if (process.env.SHOTS) await N.screenshot({ path: path.join(process.env.SHOTS, 'template-master.png') });
      await N.click('[data-action=copytemplate]'); await N.waitForSelector('.mrow:has-text("Latest thing")'); if (process.env.SHOTS) await N.screenshot({ path: path.join(process.env.SHOTS, 'template-copied.png') });
      const list = p => p.evaluate(() => S.items.map(({ at, id, ...it }) => ({ ...it, cats: it.cats.map(catName).sort(), rule: ruleOf(it).name })).sort(byName));
      assert.deepEqual(await list(N), await list(A)); assert.deepEqual(await N.evaluate(() => S.rules.map(describeRule)), await A.evaluate(() => S.rules.map(describeRule)));
      assert.deepEqual(await recordWith('Latest thing'), before);
    }],
    ['Undo takes the copy out and lets them copy again', async () => { await N.click('[data-action=undo]'); await N.click('[data-action=copytemplate]'); await N.waitForSelector('.mrow:has-text("Latest thing")'); }],
    ['it is offered only once, and later changes on either side stay separate', async () => {
      await N.click('[data-m=import]'); assert.equal(await N.locator('[data-action=copytemplate]').count(), 0);
      await settings(N, 'general'); await N.waitForSelector('text=Everything is synced.'); await N.click('[data-action=reset]'); await N.click('[data-action=confirmreset]'); await tab(N, 'master'); await N.waitForSelector('text=Nothing here yet');
      await N.waitForTimeout(800); await N.reload(); await tab(N, 'master'); await N.waitForSelector('text=Nothing here yet'); await N.waitForTimeout(800); assert.equal(await N.locator('[data-action=copytemplate]').count(), 0);
      await tab(A, 'master'); assert.equal(await listed(A, '.mrow'), 7); await A.click('[data-action=additem]'); await A.fill('#ename', 'Too late'); await A.click('.modal .primary'); await templateHas('Too late'); assert.equal(await listed(N, '.mrow'), 0);
    }],
    ['someone with a list keeps everything they have', async () => {
      await importText(F, 'Pool:\nJumper\nGoggles'); const mine = () => F.evaluate(() => S.items.filter(i => ['Jumper', 'Goggles'].includes(i.name)).map(({ at, ...i }) => i)) /* at is stamped by the first save */, before = await mine();
      assert.equal(before.length, 2); await settings(F, 'general'); await F.waitForSelector('text=Everything is synced.'); await F.reload(); await tab(F, 'master'); await F.click('[data-m=import]'); await F.click('[data-action=copytemplate]'); await F.waitForSelector('.mrow:has-text("Too late")');
      assert.deepEqual(await mine(), before); assert.equal(await listed(F, '.mrow'), 9);
    }],
    ['opening the site leaves an existing record exactly as it was', async () => {
      // An account whose record was saved by an earlier version, plus a field this version doesn't know
      O = await device('old@example.com'); await O.waitForSelector('text=Your master list is empty'); await settings(O, 'general'); await O.waitForSelector('text=Everything is synced.');
      const id = (await raw('users')).documents.sort((a, b) => a.createTime < b.createTime ? 1 : -1)[0].name.split('/').pop();
      const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'saved/2026-12-28.json'), 'utf8')); saved.items.i1.future = 'keep me';
      const before = await raw(`users/${id}`, fieldsOf(saved)); await O.reload(); await tab(O, 'master'); await O.waitForSelector('.mrow:has-text("Socks")'); await O.waitForTimeout(1000);
      assert.deepEqual(await raw(`users/${id}`), before);
      await O.click('.mrow:has-text("Socks")'); await O.fill('#enote', 'Wool'); await O.click('.modal .primary'); await O.waitForTimeout(1000);
      const after = await raw(`users/${id}`); before.fields.items.mapValue.fields.i1.mapValue.fields.note = { stringValue: 'Wool' };
      // The first save also copies the trip's own details in beside its ticks, so there can be several trips
      const { name, nights, cats } = before.fields.trip.mapValue.fields; Object.assign(before.fields.packing.mapValue.fields.t1.mapValue.fields, { name, nights, cats, at: { integerValue: '0' } }); assert.deepEqual(after.fields, before.fields);
    }],
    ['sign-out clears the copy on this device', async () => {
      await settings(B, 'general'); await B.waitForSelector('text=Everything is synced.'); await Promise.all([B.waitForEvent('load'), B.click('[data-action=signout]')]); /* signing out ends with a reload */ await B.waitForSelector('[data-action=signin]');
      assert.deepEqual(await B.evaluate(async () => (await indexedDB.databases()).map(d => d.name).filter(n => n.startsWith('firestore'))), []);
    }],
    ['no page errors', async () => assert.deepEqual(errors, [])],
  ], () => [A, B, F, F2, N, O, G, G2].filter(Boolean));
  await browser.close(); server.close();
})();
