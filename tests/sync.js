const assert = require('assert'), { serve, route, launch, run, row, tab, settings } = require('./lib');
(async () => {
  const server = await serve(5501), browser = await launch(), errors = []; let A, B, F, F2;
  const device = async (email, viewport = { width: 390, height: 844 }) => {
    const c = await browser.newContext({ viewport, serviceWorkers: 'block' }); await route(c, true);
    const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(e => { window.__email = e; }, email); await p.goto('http://127.0.0.1:5501/packing/'); await p.click('[data-action=signin]'); return p;
  };
  const importText = async (p, text) => { await tab(p, 'master'); await p.click('[data-m=import] >> nth=0'); await p.fill('#imptext', text); await p.click('[data-action=preview]'); await p.click('[data-action=doimport]'); };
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
    ['another person gets their own empty list', async () => { F = await device('Pal@example.com'); await F.waitForSelector('text=Your master list is empty'); }],
    ["their list syncs across their devices only", async () => {
      await importText(F, 'Snorkel\nFlippers'); F2 = await device('Pal@example.com'); await tab(F2, 'master'); await F2.waitForSelector('.mrow:has-text("Snorkel")');
      await tab(B, 'master'); assert.equal(await B.locator('.mrow').count(), 6); assert.equal(await B.locator('.mrow:has-text("Snorkel")').count(), 0); assert.equal(await F.locator('.mrow').count(), 2);
    }],
    ["reset clears one person's list on all their devices, and Undo brings it back", async () => {
      const reset = async () => { await settings(F, 'general'); await F.click('[data-action=reset]'); await F.click('[data-action=confirmreset]'); };
      await reset(); await F2.waitForSelector('text=Nothing here yet'); await F.click('[data-action=undo]'); await F2.waitForSelector('.mrow:has-text("Snorkel")');
      await reset(); await F2.waitForSelector('text=Nothing here yet'); assert.equal(await B.locator('.mrow').count(), 6);
    }],
    ['deleting an account removes the record, signs out every device and leaves others alone', async () => {
      await settings(F, 'general'); await F.click('[data-action=deleteaccount]'); await F.click('[data-action=confirmdeleteaccount]');
      for (const p of [F, F2]) await p.waitForSelector('[data-action=signin]');
      const { documents } = await (await fetch('http://127.0.0.1:8080/v1/projects/demo-pack/databases/(default)/documents/users', { headers: { authorization: 'Bearer owner' } })).json();
      assert.equal(documents.length, 1); assert.equal(await B.locator('.mrow').count(), 6);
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
    ['a record from before there were several trips opens unchanged, and keeps its trip when another is added', async () => {
      const url = 'http://127.0.0.1:8080/v1/projects/demo-pack/databases/(default)/documents/users', headers = { authorization: 'Bearer owner', 'content-type': 'application/json' };
      F = await device('old@example.com'); await F.waitForSelector('text=Your master list is empty'); await F.waitForTimeout(800);
      const enc = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
      const { documents } = await (await fetch(url, { headers })).json(), mine = documents.find(d => !Object.keys(d.fields.items.mapValue.fields || {}).length && d.fields.trip.mapValue.fields.id.stringValue === 'first' && d.createTime === documents.map(x => x.createTime).sort().pop());
      const old = { items: { hat: { name: 'Hat', note: '', rule: 'one', essential: true, cats: [], at: 1 } }, categories: {}, rules: { one: { name: 'Just one', kind: 'none', amount: 1, every: 1, extra: 0, max: 0, pos: 0 } },
        trip: { id: 'old1', name: 'Oslo', nights: 6, cats: ['_none'] }, packing: { old1: { states: { hat: { bed: true, packed: true } }, extras: { xmap: { name: 'Map', at: 2 } } } } };
      await fetch('http://127.0.0.1:8080/v1/' + mine.name, { method: 'PATCH', headers, body: JSON.stringify({ fields: enc(old).mapValue.fields }) });
      await F.waitForFunction(() => document.querySelector('.trip-name')?.value === 'Oslo'); assert.equal(await F.locator('.is-packed').count(), 1); await row(F, 'Map').waitFor();
      await F.click('[data-action=newtrip]'); await F.fill('#tname', 'Bergen'); await F.click('[data-action=confirmnewtrip]'); await F.waitForTimeout(1500);
      F2 = await device('old@example.com'); await F2.click('.tripbtn:has-text("Oslo")'); await F2.waitForFunction(() => S.trip.name === 'Oslo' && S.trip.nights === 6 && S.trip.cats[0] === '_none');
      assert.equal(await F2.locator('.is-packed').count(), 1); await row(F2, 'Map').waitFor(); assert.equal(await F2.locator('.tripbtn:not(.new)').count(), 2);
    }],
    ['sign-out clears the copy on this device', async () => {
      await settings(B, 'general'); await B.waitForSelector('text=Everything is synced.'); await B.click('[data-action=signout]'); await B.waitForSelector('[data-action=signin]');
      assert.deepEqual(await B.evaluate(async () => (await indexedDB.databases()).map(d => d.name).filter(n => n.startsWith('firestore'))), []);
    }],
    ['no page errors', async () => assert.deepEqual(errors, [])],
  ], () => [A, B, F, F2].filter(Boolean));
  await browser.close(); server.close();
})();
