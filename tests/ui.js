const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { SITE, serve, route, launch, run, row, tab, settings } = require('./lib');
const SHOTS = process.env.SHOTS; // folder for screenshots, if wanted
(async () => {
  const browser = await launch(), errors = []; let p;
  const open = async (viewport, colorScheme = 'light') => {
    const c = await browser.newContext({ viewport, colorScheme }); await route(c); p = await c.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto('file://' + path.join(SITE, 'index.html')); await p.click('[data-action=signin]'); await p.waitForSelector('.row');
  };
  const fits = async what => { const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(over <= 0, `${what} is ${over}px too wide`); };
  const shot = async name => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const upload = (name, buffer) => p.setInputFiles('input[type=file]', { name, mimeType: '', buffer: Buffer.from(buffer) });
  const save = async action => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`[data-action=${action}]`)]); const f = path.join(SHOTS || os.tmpdir(), d.suggestedFilename()); await d.saveAs(f); return f; };
  const items = () => p.evaluate(() => S.items.map(({ at, id, ...it }) => ({ ...it, cats: it.cats.map(catName).sort(), rule: ruleOf(it).name })).sort(byName));
  const sizes = { phone: [{ width: 390, height: 844 }], small: [{ width: 320, height: 600 }], desktop: [{ width: 1280, height: 800 }], dark: [{ width: 390, height: 844 }, 'dark'] };
  await run([
    ...Object.entries(sizes).map(([name, args]) => [`every page fits: ${name}`, async () => {
      await open(...args); await shot(name + '-trip'); await fits('trip');
      await tab(p, 'master'); await fits('master'); await p.click('[data-m=import]'); await shot(name + '-import'); await fits('import');
      for (const s of ['general', 'cats', 'rules']) { await settings(p, s); await shot(`${name}-${s}`); await fits(s); }
    }]),
    ['Excel download and upload keep everything', async () => {
      await open({ width: 390, height: 844 }); const before = await items(); await settings(p, 'general'); const f = await save('export');
      await p.click('[data-action=reset]'); await p.click('[data-action=resetall]'); await p.click('[data-action=confirmreset]'); assert.equal((await items()).length, 0);
      await settings(p, 'general'); await upload('mine.xlsx', fs.readFileSync(f)); await p.waitForSelector('text=Check before importing'); await shot('phone-preview'); await fits('preview');
      await p.click('[data-action=doimport]'); assert.deepEqual(await items(), before);
    }],
    ['replacing a list keeps ticks on items that stay', async () => {
      await tab(p, 'trip'); await p.click('[data-action=catsopen]'); await p.click('.setup [data-cat=_all]'); await row(p, 'Passport').locator('.tick.packed').click();
      await tab(p, 'master'); await p.click('[data-m=import]'); await upload('new.csv', 'Item,Categories,Quantity\nPassport,Documents,\n"Tea, loose",Food,3\nMug,Food,lots');
      await p.waitForSelector('text=not recognised'); await p.click('[data-action=askreplace]'); await p.click('[data-action=confirmreplace]');
      assert.deepEqual((await items()).map(i => [i.name, i.cats.join(), i.rule]), [['Mug', 'Food', 'Just one'], ['Passport', 'Documents', 'Just one'], ['Tea, loose', 'Food', 'Always 3']]);
      await tab(p, 'trip'); assert.equal(await row(p, 'Passport').getAttribute('class'), 'row is-packed');
    }],
    ['bad files are explained', async () => {
      await tab(p, 'master'); await p.click('[data-m=import]');
      for (const [name, body, message] of [['a.xls', 'x', 'older Excel file'], ['a.xlsx', 'not a zip', "Couldn't read that file"], ['a.csv', 'Object,Colour\nHat,Red', 'column headed Item'], ['a.csv', 'Item\n', "Couldn't find any items"]]) { await upload(name, body); await p.waitForSelector(`.toast:has-text("${message}")`); }
    }],
    ['quantity rules: add, use, change, delete', async () => {
      await settings(p, 'rules'); await p.click('[data-action=addrule]'); await p.fill('[name=name]', 'Every other night'); await p.fill('[name=every]', '2'); await p.fill('[name=max]', '3');
      assert.match(await p.textContent('#rexample'), /2 nights: 1\. 7 nights: 3\. 14 nights: 3\./); await shot('phone-rule'); await p.click('.modal .primary');
      await tab(p, 'master'); await p.click('.mrow:has-text("Mug")'); await p.click('.modal [data-action=erule]:has-text("Every other night")'); await p.click('.modal .primary');
      await tab(p, 'trip'); await p.evaluate(() => { S.trip.nights = 4; S.trip.cats = S.categories.map(c => c.id); save(); render(); }); assert.equal(await row(p, 'Mug').locator('.val').textContent(), '2');
      await settings(p, 'rules'); await p.click('[aria-label="Delete Every other night"]'); await p.selectOption('#rmove', { label: 'Nights + 1' }); await p.click('[data-action=confirmruledel]');
      await tab(p, 'trip'); assert.equal(await row(p, 'Mug').locator('.val').textContent(), '5');
    }],
    ['categories: add, fill, rename, delete', async () => {
      await settings(p, 'cats'); await p.fill('[data-form=addcat] input', 'Fishing'); await p.keyboard.press('Enter'); await p.click('[aria-label="Choose items in Fishing"]');
      await p.click('.pick:has-text("Mug")'); await p.fill('[data-input=cisearch]', 'Rod'); await p.keyboard.press('Enter'); await shot('phone-catitems'); await p.click('.modal .primary');
      assert.equal(await p.textContent('[aria-label="Choose items in Fishing"]'), '2 items'); assert.deepEqual((await items()).find(i => i.name === 'Mug').cats, ['Fishing', 'Food']);
      await p.fill('.catrow:last-of-type .input', 'Angling'); await p.keyboard.press('Tab'); await p.click('[aria-label="Choose items in Essentials"]'); await p.click('.pick:has-text("Rod")'); await p.click('.modal .primary');
      assert.equal((await items()).find(i => i.name === 'Rod').essential, true); await p.evaluate(() => render()); await p.click('[aria-label="Delete Angling"]'); await p.click('[data-action=confirmcatdel]'); assert.deepEqual((await items()).find(i => i.name === 'Rod').cats, []);
    }],
    ['trips: add, switch, delete, undo', async () => {
      await open({ width: 390, height: 844 }); const bar = () => p.locator('.tripbtn:not(.new)').allInnerTexts(), before = await bar(); assert.equal(before.length, 2);
      await p.click('[data-action=newtrip]'); await shot('phone-newtrip'); await p.fill('#tname', 'Peak <b>'); await p.click('.modal [data-cat=clothes]'); await p.click('[data-action=confirmnewtrip]');
      assert.equal(await p.locator('.tripbtn[aria-current] b').textContent(), 'Peak <b>'); assert.equal(await p.locator('.is-packed').count(), 0); await shot('phone-trips'); await fits('three trips');
      await p.locator('.row .nn').first().click(); await p.click('.tripbtn:has-text("Lisbon")'); await p.click('[data-action=undo]'); assert.equal(await p.evaluate(() => Object.values(S.others.find(t => t.name.startsWith('Peak')).states).some(s => s.nn)), false);
      assert.deepEqual((await bar()).slice(0, 2), before); await p.click('.tripbtn:has-text("Peak")'); await p.click('[data-action=deltrip]'); await shot('phone-deltrip'); await p.click('[data-action=confirmdeltrip]');
      assert.deepEqual(await bar(), before); await p.click('[data-action=undo]'); assert.equal((await bar()).length, 3); await p.reload(); await p.waitForSelector('.row'); assert.equal((await bar()).length, 3);
      for (let i = 0; i < 3; i++) { await p.click('[data-action=deltrip]'); await p.click('[data-action=confirmdeltrip]'); }
      assert.match((await bar()).join(), /^Unnamed trip/); await p.click('[data-action=newtrip]'); await p.fill('#tname', 'Rome'); await p.click('[data-action=confirmnewtrip]'); assert.equal((await bar()).length, 1);
    }],
    ['the template imports cleanly', async () => {
      await tab(p, 'master'); await p.click('[data-m=import]'); const f = await save('template'); await upload('t.xlsx', fs.readFileSync(f)); await p.waitForSelector('text=Check before importing');
      assert.equal(await p.locator('table.preview tbody tr').count(), 3); assert.equal(await p.locator('.warn').count(), 0);
    }],
    ['opens offline after one visit', async () => {
      const server = await serve(5502), c = await browser.newContext(); await route(c); p = await c.newPage(); await p.goto('http://127.0.0.1:5502/packing/'); await p.waitForSelector('[data-action=signin]');
      await p.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise(r => setTimeout(r, 100)); });
      server.close(); server.closeAllConnections(); await c.unroute(/gstatic|googleapis\.com\/css/); await c.setOffline(true); await p.reload(); await p.waitForSelector('[data-action=signin]', { timeout: 9000 });
    }],
    ['no page errors', async () => assert.deepEqual(errors, [])],
  ], () => [p]);
  await browser.close();
})();
