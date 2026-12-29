const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { SITE, serve, route, launch, run, row, tab, settings } = require('./lib');
const SHOTS = process.env.SHOTS; // folder for screenshots, if wanted
(async () => {
  const browser = await launch(), errors = []; let p;
  const open = async (viewport, colorScheme = 'light', more = {}) => { // rows leave at once unless a check asks for movement
    const c = await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce', ...more }); await route(c); p = await c.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto('file://' + path.join(SITE, 'index.html')); await p.click('[data-action=signin]'); await p.waitForSelector('.row');
  };
  const fits = async what => { const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(over <= 0, `${what} is ${over}px too wide`); };
  const shot = async name => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const upload = (name, buffer) => p.setInputFiles('input[data-input=file]', { name, mimeType: '', buffer: Buffer.from(buffer) });
  const save = async action => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`[data-action=${action}]`)]); const f = path.join(SHOTS || os.tmpdir(), d.suggestedFilename()); await d.saveAs(f); return f; };
  const items = () => p.evaluate(() => S.items.map(({ at, id, ...it }) => ({ ...it, cats: it.cats.map(catName).sort(), rule: ruleOf(it).name })).sort(byName));
  const sizes = { iphone16pro: [{ width: 402, height: 874 }], phone: [{ width: 390, height: 844 }], small: [{ width: 320, height: 600 }], desktop: [{ width: 1280, height: 800 }], dark: [{ width: 390, height: 844 }, 'dark'] };
  await run([
    ...Object.entries(sizes).map(([name, args]) => [`every page fits: ${name}`, async () => {
      await open(...args); await shot(name + '-trip'); await fits('trip');
      await tab(p, 'master'); await fits('master'); await p.click('[data-m=import]'); await shot(name + '-import'); await fits('import'); await p.click('[data-m=bulk]'); await p.click('.bopen'); await p.click('.brow:nth-child(3) .bsel button'); await shot(name + '-bulk'); await fits('bulk edit'); await p.click('[data-action=bedit]'); await shot(name + '-bulkedit'); await fits('bulk pop-up'); await p.click('.modal .quiet');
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
    ['categories: add from the item pop-up', async () => {
      const cats = name => p.evaluate(n => S.items.find(i => i.name === n).cats.map(catName).sort(), name), count = () => p.evaluate(() => S.categories.length);
      await tab(p, 'master'); const before = await count(); await p.click('.mrow:has-text("Mug")'); await p.fill('.modal [name=note]', 'Blue one');
      await p.fill('.modal [name=newcat]', 'Sailing'); await p.keyboard.press('Enter'); assert.equal(await p.getAttribute('.modal .chip:has-text("Sailing")', 'aria-pressed'), 'true');
      assert.equal(await p.inputValue('.modal [name=note]'), 'Blue one'); assert.equal(await p.locator('[data-input=mfilter] option:has-text("Sailing")').count(), 1);
      await p.fill('.modal [name=newcat]', 'essentials'); await p.click('.modal .quickadd .btn'); await p.waitForSelector('.toast:has-text("Essential switch")');
      await p.fill('.modal [name=newcat]', 'sailing'); await p.click('.modal .quickadd .btn'); assert.equal(await count(), before + 1);
      await p.locator('.modal .quickadd').scrollIntoViewIfNeeded(); await shot('phone-itemcat'); await fits('item pop-up');
      await p.fill('.modal [name=newcat]', 'Boat'); await p.click('.modal .primary'); // typed, but Add not pressed
      assert.deepEqual(await cats('Mug'), ['Boat', 'Food', 'Sailing']); await settings(p, 'cats'); assert.equal(await p.locator('[aria-label="Choose items in Boat"]').textContent(), '1 item');
      await p.reload(); await p.waitForSelector('.main'); assert.deepEqual(await cats('Mug'), ['Boat', 'Food', 'Sailing']);
    }],
    ["an item's own usual amount: set, trip, Excel, clear", async () => {
      const val = () => row(p, 'Mug').locator('.val').textContent(), openMug = async () => { await tab(p, 'master'); await p.click('.mrow:has-text("Mug")'); };
      const stored = () => p.evaluate(() => { const S2 = PackingSync.fromDoc(JSON.parse(JSON.stringify(PackingSync.toDoc(S)))); return S2.items.find(i => i.name === 'Mug').amount; });
      await openMug(); await p.click('.modal [data-action=erule]:has-text("Nights + 1")'); const pick = p.locator('.modal .rulebox:has-text("Choose each trip")'); assert.equal(await pick.locator('.val').textContent(), '1'); assert.equal(await pick.locator('[data-d="-1"]').isDisabled(), true);
      for (let i = 0; i < 3; i++) await pick.locator('[data-d="1"]').click(); // picks the rule too
      assert.equal(await pick.locator('.rulepick').getAttribute('aria-pressed'), 'true'); assert.equal(await p.evaluate(() => document.activeElement.dataset.action), 'eamount');
      await p.click('.modal [data-action=erule]:has-text("Always 3")'); const bb = await pick.boundingBox(); await p.mouse.click(bb.x + bb.width - 4, bb.y + bb.height - 4); assert.equal(await pick.locator('.rulepick').getAttribute('aria-pressed'), 'true'); assert.equal(await pick.locator('.val').textContent(), '1'); // anywhere in the box picks it
      for (let i = 0; i < 3; i++) await pick.locator('[data-d="1"]').click();
      await pick.scrollIntoViewIfNeeded(); await shot('phone-amount'); await fits('item pop-up'); await p.click('.modal .primary'); await shot('phone-amount-list');
      assert.equal(await p.textContent('.mrow:has-text("Mug") .mrule'), 'Choose each trip: 4'); assert.equal(await stored(), 4);
      await p.evaluate(() => { S.trip.cats = S.categories.map(c => c.id); save(); }); await tab(p, 'trip'); assert.equal(await val(), '4');
      await row(p, 'Mug').locator('[data-d="1"]').click(); assert.equal(await val(), '5'); await p.click('[data-action=qtyreset]'); assert.equal(await val(), '4');
      const before = await items(); await settings(p, 'general'); const f = await save('export');
      for (const how of ['doimport', 'replace']) {
        await settings(p, 'general'); await upload('mine.xlsx', fs.readFileSync(f)); await p.waitForSelector('text=Check before importing');
        assert.equal(await p.locator('.warn').count(), 0); assert.equal(await p.locator('table.preview td:has-text("Choose each trip: 4")').count(), 1);
        if (how === 'replace') { await p.click('[data-action=askreplace]'); await p.click('[data-action=confirmreplace]'); } else await p.click('[data-action=doimport]');
        assert.deepEqual(await items(), before);
      }
      await openMug(); for (let i = 0; i < 3; i++) await p.click('.modal .rulebox:has-text("Choose each trip") [data-d="-1"]'); await p.click('.modal .primary'); assert.equal(await stored(), undefined);
    }],
    ['trips: add, switch, delete, undo', async () => {
      await open({ width: 390, height: 844 }); const bar = () => p.locator('.tripbtn:not(.new)').allInnerTexts(), before = await bar(); assert.equal(before.length, 2);
      await p.click('[data-action=newtrip]'); await shot('phone-newtrip'); await p.fill('#tname', 'Peak <b>'); await p.click('.modal [data-cat=clothes]'); await p.click('[data-action=confirmnewtrip]');
      assert.equal(await p.locator('.tripbtn[aria-current] b').textContent(), 'Peak <b>'); assert.equal(await p.locator('.is-packed').count(), 0); await shot('phone-trips'); await fits('three trips');
      await p.locator('.row .nn').first().click(); await p.click('.tripbtn:has-text("Lisbon")'); await p.click('[data-action=undo]'); assert.equal(await p.evaluate(() => Object.values(S.others.find(t => t.name.startsWith('Peak')).states).some(s => s.nn)), false);
      assert.deepEqual((await bar()).slice(0, 2), before); await p.click('.tripbtn:has-text("Peak")'); await p.click('[data-action=deltrip]'); await shot('phone-deltrip'); await p.click('[data-action=confirmdeltrip]');
      assert.deepEqual(await bar(), before); await p.click('[data-action=undo]'); assert.equal((await bar()).length, 3); await p.reload(); await p.waitForSelector('.row'); assert.equal((await bar()).length, 3);
      for (let i = 0; i < 3; i++) { await p.click('[data-action=deltrip]'); await p.click('[data-action=confirmdeltrip]'); }
      assert.equal((await bar()).length, 0); assert.equal(await p.locator('.trip-name, .row').count(), 0); assert.equal(await p.locator('.main [data-action=newtrip]').count(), 1); await shot('phone-notrips'); await fits('no trips');
      await p.click('[data-action=undo]'); assert.equal((await bar()).length, 1); await p.click('[data-action=deltrip]'); await p.click('[data-action=confirmdeltrip]'); await p.reload(); await p.waitForSelector('text=You have no trips'); await p.click('[data-action=newtrip]'); await p.fill('#tname', 'Rome'); await p.click('[data-action=confirmnewtrip]'); assert.equal((await bar()).length, 1);
    }],
    ['the usual amount applies to every trip, and a change on one trip stays there', async () => {
      const val = () => row(p, 'Mug').locator('.val').textContent(), go = n => p.click(`.tripbtn:has-text("${n}")`);
      const usual = async (d, n) => { await tab(p, 'master'); await p.click('.mrow:has-text("Mug")'); for (let i = 0; i < n; i++) await p.click(`.modal .rulebox:has-text("Choose each trip") [data-d="${d}"]`); await p.click('.modal .primary'); await tab(p, 'trip'); };
      await tab(p, 'master'); await p.click('[data-action=additem]'); await p.fill('#ename', 'Mug'); await p.click('.modal [data-action=erule]:has-text("Choose each trip")'); await p.click('.modal [data-action=eess]'); await p.click('.modal .primary');
      await usual(1, 3); assert.equal(await val(), '4'); await p.click('[data-action=newtrip]'); await p.fill('#tname', 'Oslo'); await p.click('[data-action=confirmnewtrip]'); assert.equal(await val(), '4');
      await row(p, 'Mug').locator('[data-d="1"]').click(); assert.equal(await val(), '5'); await go('Rome'); assert.equal(await val(), '4');
      await usual(1, 2); assert.equal(await val(), '6'); await go('Oslo'); assert.equal(await val(), '5'); await p.click('[data-action=qtyreset]'); assert.equal(await val(), '6');
    }],
    ['adding an item like one already there asks first', async () => {
      await open({ width: 390, height: 844 }); const like = n => p.evaluate(n => closeMatches(n).map(i => i.name), n), count = () => p.evaluate(() => S.items.length), before = await count();
      for (const [name, found] of [['passport', 'Passport'], ['T shirt', 'T-shirts'], ['Suncream', 'Sun cream'], ['Toothbrushes', 'Toothbrush'], ['Pasport', 'Passport'], ['Sungalsses', 'Sunglasses'], ['Charger', 'Phone charger,Laptop and charger'], ['Scarf', 'Hat and scarf'], ['Passport (Sam)', 'Passport'], ['Socks for hiking', 'Socks'], ['House key', 'House keys']]) assert.deepEqual((await like(name)).sort(), found.split(',').sort(), name);
      for (const name of ['Skirt', 'Sleeping pills', 'Toothpicks', 'Beach ball', 'Tent light', 'Hairbrush', 'Books', 'Hand cream', '???', 'Laptop stand']) assert.deepEqual(await like(name), [], name);
      await tab(p, 'master'); await p.click('[data-action=additem]'); await p.fill('#ename', 'Tshirt'); await p.fill('#enote', 'White'); await p.click('.modal [data-action=eess]'); await p.fill('.modal [name=newcat]', 'Gym'); await p.click('.modal .primary');
      await p.waitForSelector('.dups:has-text("T-shirts")'); await shot('phone-duplicate'); await fits('duplicate question'); assert.equal(await count(), before);
      await p.click('[data-action=dupback]'); assert.deepEqual([await p.inputValue('#ename'), await p.inputValue('#enote'), await p.inputValue('.modal [name=newcat]')], ['Tshirt', 'White', 'Gym']); assert.equal(await p.evaluate(() => S.categories.some(c => c.name === 'Gym')), false);
      await p.click('.modal .primary'); await p.click('[data-action=dupadd]'); assert.equal(await p.locator('.modal').count(), 0); const added = (await items()).find(i => i.name === 'Tshirt'); assert.deepEqual([added.note, added.essential, added.cats], ['White', true, ['Gym']]); assert.equal(await count(), before + 1);
      await p.click('.mrow:has-text("Tshirt")'); await p.fill('#enote', 'Grey'); await p.click('.modal .primary'); assert.equal(await p.locator('.modal').count(), 0); // editing doesn't ask
      await p.click('[data-action=additem]'); await p.fill('#ename', 'Kite'); await p.click('.modal .primary'); assert.equal(await count(), before + 2);
      await settings(p, 'cats'); await p.click('[aria-label="Choose items in Beach"]'); await p.fill('[data-input=cisearch]', 'Towel'); await p.click('[data-action=ciadd]'); await p.waitForSelector('.dups:has-text("Beach towel")');
      await p.click('[data-action=dupback]'); assert.equal(await p.inputValue('[data-input=cisearch]'), 'Towel'); await p.keyboard.press('Enter'); await p.click('[data-action=dupadd]'); assert.equal(await count(), before + 3); await p.waitForSelector('#cilist'); await p.click('.modal .primary');
    }],
    ['keyboard shortcuts on a computer', async () => {
      await open({ width: 1280, height: 800 }); const key = k => p.keyboard.press(k), at = () => p.evaluate(() => { const a = document.activeElement, g = a.closest('.group'); return [g && [...app.querySelectorAll('.group')].indexOf(g), a.className.split(' ')[0]]; });
      const ticks = () => p.evaluate(() => [...document.activeElement.querySelectorAll('.tick')].map(t => t.getAttribute('aria-pressed')).join());
      await p.evaluate(() => { S.trip.cats = S.categories.map(c => c.id); S.trip.states = {}; save(); render(); }); assert.equal(await p.isVisible('.kbd-hint'), true); await shot('desktop-keys');
      await key('q'); assert.equal(await p.locator('.tick[aria-pressed=true]').count(), 0); await key('s'); assert.deepEqual(await at(), [0, 'row']);
      await key('q'); assert.equal(await ticks(), 'true,false'); await key('e'); assert.equal(await ticks(), 'true,true'); await key('b'); await key('p'); assert.equal(await ticks(), 'true,true'); await key('q'); assert.equal(await ticks(), 'false,false');
      await key('ArrowDown'); await key('s'); assert.deepEqual(await at(), [1, 'row']); await key('w'); assert.deepEqual(await at(), [0, 'row']); await key('w'); assert.deepEqual(await at(), [0, 'row']);
      await p.locator('.ghead').nth(1).click(); assert.deepEqual(await at(), [1, 'ghead']); await key('ArrowDown'); assert.deepEqual(await at(), [2, 'row']); await key('w'); assert.deepEqual(await at(), [1, 'ghead']); await key('ArrowUp'); assert.deepEqual(await at(), [0, 'row']);
      const n = await p.locator('.group').count(); for (let i = 0; i < n + 2; i++) { await key('s'); const top = await p.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }); assert(top, 'the item jumped to is on screen'); }
      assert.equal((await at())[0], n - 1); await p.waitForTimeout(SHOTS ? 300 : 0); await shot('desktop-keys-jump'); await p.fill('.trip-name', ''); await p.focus('.trip-name'); await p.keyboard.type('swqe'); assert.equal(await p.inputValue('.trip-name'), 'swqe'); assert.equal(await p.locator('.tick[aria-pressed=true]').count(), 0);
      await p.click('[data-action=newtrip]'); await p.evaluate(() => document.activeElement.blur()); await key('s'); assert.equal((await at())[0], null); await key('Escape'); await tab(p, 'master'); await key('s'); await key('w');
      await p.setViewportSize({ width: 390, height: 844 }); await tab(p, 'trip'); assert.equal(await p.isVisible('.kbd-hint'), false);
    }],
    ['trip templates: save, start from, change, update, save as new, rename, delete', async () => {
      await open({ width: 402, height: 874 }); const setup = () => p.evaluate(() => JSON.stringify(setupOf(S.trip))), line = () => p.textContent('.tplline'), reload = async () => { await p.reload(); await p.waitForSelector('.row'); };
      const start = async (name, trip = '') => { await p.click('[data-action=newtrip]'); await p.click(`.tplpick >> text="${name}"`); await p.fill('#tname', trip); await p.click('[data-action=confirmnewtrip]'); };
      await p.click('[data-action=newtrip]'); assert.equal(await p.locator('.tplpick').count(), 0); await p.click('.modal .quiet');
      await row(p, 'Jeans').locator('.nn').click(); await row(p, 'Socks').locator('.stepper [data-d="1"]').click(); await p.fill('.quickadd input', 'Kite'); await p.keyboard.press('Enter'); await row(p, 'Kite').locator('.stepper [data-d="1"]').click(); await row(p, 'Kite').locator('.tick.packed').click();
      const packed = await p.locator('.is-packed').count(), first = await setup(); await p.click('[data-action=savetpl]'); await p.waitForTimeout(SHOTS ? 300 : 0); await shot('iphone-savetpl'); await fits('save trip template'); await p.fill('#tplname', 'City <b>'); await p.keyboard.press('Enter'); assert.match(await line(), /From City <b>/);
      await reload(); await start('City <b>'); assert.equal(await p.inputValue('.trip-name'), 'City <b>'); assert.equal(await setup(), first); assert.equal(await p.locator('.tick[aria-pressed=true]').count(), 0); assert.equal(await row(p, 'Kite').locator('.val').textContent(), '2'); assert.equal(await row(p, 'Jeans').count(), 0); assert.doesNotMatch(await line(), /added|removed|Update/);
      // Check still asks about what the template left out, and remembers the answer
      const check = () => p.click('[data-action=check]'), jeans = p.locator('.crow', { has: p.locator('.nm:text-is("Jeans")') }), done = () => p.click('.modal .actions .primary'); await check();
      assert.equal(await p.locator('.crow').count(), await p.evaluate(() => S.items.length + S.trip.extras.length)); assert.match(await jeans.textContent(), /Left out by the trip template/);
      await jeans.locator('.nnset').click(); assert.equal(await jeans.locator('.nnset').getAttribute('aria-pressed'), 'true'); await jeans.locator('.nnset').click(); assert.match(await jeans.textContent(), /Left out/); await jeans.locator('.nnset').click(); await done(); assert.doesNotMatch(await line(), /added|removed|Update/);
      await reload(); await check(); assert.equal(await jeans.count(), 0); await done();
      // nights and ticks aren't changes, items are
      await p.click('[data-action=nights][data-d="1"]'); await row(p, 'Socks').locator('.tick.bed').click(); await row(p, 'Socks').locator('.stepper [data-d="1"]').click(); assert.doesNotMatch(await line(), /added|removed|Update/); await row(p, 'Jumper').locator('.nn').click(); assert.match(await line(), /: 1 item removed/);
      await p.fill('.quickadd input', 'Drone'); await p.keyboard.press('Enter'); assert.match(await line(), /: 1 item added, 1 removed/); await shot('iphone-updatetpl'); await fits('update trip template');
      const saved = () => p.evaluate(() => JSON.stringify(S.templates)), was = await saved(); await p.click('[data-action=updatetpl]'); assert.notEqual(await saved(), was); assert.doesNotMatch(await line(), /added|removed|Update/);
      await p.click('[data-action=undo]'); assert.equal(await saved(), was); await p.click('[data-action=updatetpl]');
      await p.click('.tripbtn:has-text("Lisbon")'); assert.equal(await setup(), first); assert.equal(await p.locator('.is-packed').count(), packed); // the first trip didn't change
      await p.click('.tripbtn:has-text("City")'); await p.click('[data-action=savetpl]'); await p.fill('#tplname', 'city <B>'); await p.keyboard.press('Enter'); await p.waitForSelector('.toast:has-text("already have")'); await p.fill('#tplname', 'Hike'); await p.keyboard.press('Enter'); assert.match(await line(), /From Hike/);
      // things deleted since are left out, and a trip-only item that joined the master list is used from there
      await p.evaluate(() => { S.items = S.items.filter(i => i.name !== 'Jumper'); S.categories.shift(); S.items.push({ id: 'kite', name: 'kite', note: '', rule: 'one', essential: false, cats: [S.categories.at(-1).id] }); S.trip.cats = []; save(); render(); });
      await p.click('[data-action=newtrip]'); await p.click('.tplpick >> text="Hike"'); await p.waitForTimeout(SHOTS ? 300 : 0); await shot('iphone-newfromtpl'); await fits('new trip from a template'); await p.fill('#tname', 'Alps'); await p.click('.modal [data-action=ntcat][data-cat=_all]'); await p.click('[data-action=confirmnewtrip]'); assert.equal(await p.inputValue('.trip-name'), 'Alps'); assert.equal(await row(p, 'kite').count(), 1); assert.equal(await row(p, 'Kite').count(), 0);
      await settings(p, 'general'); await fits('settings with trip templates'); await p.fill('[data-input=tplname] >> nth=1', 'City <b>'); await p.keyboard.press('Tab'); assert.equal(await p.inputValue('[data-input=tplname] >> nth=1'), 'Hike'); await p.fill('[data-input=tplname] >> nth=1', 'Walk'); await p.keyboard.press('Tab');
      const trips = await p.evaluate(() => S.others.length); await p.click('[data-action=deltpl] >> nth=1'); assert.equal(await p.locator('.tplrow').count(), 1); assert.equal(await p.evaluate(() => S.others.length), trips); await p.click('[data-action=undo]'); assert.equal(await p.locator('.tplrow').count(), 2);
    }],
    ['a trip-only item: flagged, and moved to the master list with its ticks', async () => {
      await open({ width: 402, height: 874 }); await p.fill('.quickadd input', 'Gonk'); await p.keyboard.press('Enter'); const r = row(p, 'Gonk'); assert.equal(await r.locator('.only').count(), 1); assert.equal(await row(p, 'Socks').locator('.only').count(), 0);
      await r.locator('.stepper [data-d="1"]').click(); await r.locator('.tick.bed').click(); const n = await p.evaluate(() => S.items.length), before = await p.evaluate(() => JSON.stringify([S.trip.extras, allTripItems().filter(i => i.extra).map(i => st(i.id))]));
      await r.locator('.rowedit').click(); await p.waitForTimeout(SHOTS ? 300 : 0); await shot('iphone-triponly'); await fits('trip-only pop-up'); await p.click('[data-action=extramove]'); assert.equal(await p.inputValue('#ename'), 'Gonk');
      await p.click('.modal [data-action=ecat] >> text="Camping"'); await p.click('.modal .actions .primary'); // a category this trip doesn't have
      assert.equal(await p.evaluate(() => S.items.length), n + 1); assert.equal(await r.count(), 1); assert.equal(await r.locator('.only').count(), 0); assert.equal(await r.locator('.tick.bed').getAttribute('aria-pressed'), 'true'); assert.equal(await p.evaluate(() => { const i = S.items.at(-1); return [i.name, S.trip.states[i.id].qty].join(); }), 'Gonk,2');
      await p.click('[data-action=undo]'); assert.equal(await p.evaluate(() => S.items.length), n); assert.equal(await p.evaluate(() => JSON.stringify([S.trip.extras, allTripItems().filter(i => i.extra).map(i => st(i.id))])), before);
      await p.fill('.quickadd input', 'Passport'); await p.keyboard.press('Enter'); await p.locator('.row:has(.only):has(.nm:text-is("Passport")) .rowedit').click(); await p.click('[data-action=extramove]'); await p.click('.modal .actions .primary'); await p.waitForSelector('.dups'); await p.click('[data-action=dupback]'); assert.equal(await p.textContent('.modal h2'), 'Move to master list'); await p.click('.modal [data-action=closemodal]');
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
    ['bulk edit: change in place, several at once, undo, delete', async () => {
      await open({ width: 1280, height: 800 }); const all = await items(), it = name => p.evaluate(n => { const i = S.items.find(x => x.name === n); return i && { ...i, cats: i.cats.map(catName).sort(), rule: ruleOf(i).name }; }, name);
      const pick = async (...names) => { for (const n of names) await p.click(`[aria-label="Select ${n}"]`); }, names = () => p.locator('[data-input=bname]').evaluateAll(x => x.map(i => i.value));
      await tab(p, 'master'); await p.click('[data-m=bulk]'); const [a, b, c, d] = await names(); assert.equal((await names()).length, all.length);
      const first = p.locator('[data-input=bname]').first(); await first.fill('Zebra hat'); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => document.activeElement.value), b); assert.equal((await names())[0], 'Zebra hat');
      await first.fill(' '); await p.keyboard.press('Enter'); assert.equal(await first.inputValue(), 'Zebra hat'); await first.fill('Nope'); await p.keyboard.press('Escape'); await first.fill(a); await p.keyboard.press('Tab'); assert.deepEqual(await items(), all);
      const row1 = p.locator('.brow').first(), was = await it(a); await row1.locator('.bopen').click(); const chip = row1.locator('.chip[aria-pressed=false]').first(), cat = (await chip.textContent()).trim(); await chip.click();
      await row1.locator('[data-action=bess]').click(); await row1.locator('select').selectOption({ label: 'Choose each trip' }); await row1.locator('[data-input=bamount]').fill('4'); await p.keyboard.press('Tab');
      const now = await it(a); assert(now.cats.includes(cat)); assert.equal(now.essential, !was.essential); assert.equal(now.rule, 'Choose each trip'); assert.equal(now.amount, 4);
      const mid = await items(); await pick(b); await p.click(`[aria-label="Select ${d}"]`, { modifiers: ['Shift'] }); assert.match(await p.textContent('.bbox'), /3 selected/);
      await p.fill('[data-input=search]', 'zzz'); assert.match(await p.textContent('.bbox'), /3 not in view/); await p.fill('[data-input=search]', '');
      await p.click('[data-action=bedit]'); await p.click('.modal .primary'); assert.deepEqual(await items(), mid); // nothing chosen, nothing changed
      await p.click('[data-action=bedit]'); const cats = p.locator('.modal .chip'), n = await cats.count();
      for (let i = 0; i < n; i++) if (await cats.nth(i).getAttribute('aria-pressed') !== 'true') await cats.nth(i).click();
      await p.click('.modal .rules button:has-text("Nights + 1")'); await p.click('.modal .primary');
      for (const x of [b, c, d]) { const i = await it(x), o = mid.find(y => y.name === x); assert.equal(i.cats.length, n); assert.equal(i.rule, 'Nights + 1'); assert.equal(i.essential, o.essential); assert.equal(i.note, o.note); }
      await p.click('[data-action=undo]'); assert.deepEqual(await items(), mid);
      await p.evaluate(n => { st(S.items.find(i => i.name === n).id).packed = true; save(); }, b); const trip = () => p.evaluate(() => JSON.stringify(S.trip.states)), ticks = await trip();
      await pick(b, c); await p.click('[data-action=bdel]'); await p.click('[data-action=confirmbdel]'); assert.equal((await items()).length, all.length - 2); assert.notEqual(await trip(), ticks);
      await p.click('[data-action=undo]'); assert.deepEqual(await items(), mid); assert.deepEqual(JSON.parse(await trip()), JSON.parse(ticks));
      await p.click('[data-action=bselall]'); assert.match(await p.textContent('.bbox'), new RegExp(`${all.length} selected`)); await p.click('[data-action=bclear]'); assert.equal(await p.locator('.bbox').count(), 0);
      await p.reload(); await p.waitForSelector('.main'); assert.deepEqual(await items(), mid);
    }],
    ['master list by category: every heading an item belongs to, folding, and Bulk edit in the same order', async () => {
      await open({ width: 1280, height: 800 }); await tab(p, 'master'); const heads = sel => p.locator(sel).allTextContents();
      const want = await p.evaluate(() => ({ all: ['Essentials', ...S.categories.map(c => c.name), ...(hasUncat() ? ['Uncategorised'] : [])], rows: S.items.reduce((n, i) => n + (i.essential ? 1 : 0) + (itemCats(i).length || (i.essential ? 0 : 1)), 0), wallet: itemCats(S.items.find(i => i.name === 'Wallet')).length + 1, first: S.categories[0].name, last: hasUncat() ? 'Uncategorised' : S.categories.at(-1).name, items: S.items.length }));
      assert.deepEqual(await heads('.mhead h3'), want.all); assert.equal(await p.locator('.mrow').count(), want.rows); assert.equal(await p.locator('.mrow:has-text("Wallet")').count(), want.wallet);
      const beach = p.locator('.group:has(h3:text-is("Beach"))'); assert.equal(await beach.locator('.tag:text-is("Beach")').count(), 0);
      await beach.locator('.mhead').click(); assert.equal(await beach.locator('.mrow').count(), 0); await p.reload(); await p.waitForSelector('.main'); await tab(p, 'master'); assert.equal(await beach.locator('.mrow').count(), 0);
      await p.fill('[data-input=search]', 'towel'); assert.equal(await beach.locator('.mrow').count(), 1); await p.fill('[data-input=search]', ''); await beach.locator('.mhead').click(); assert(await beach.locator('.mrow').count() > 1);
      await p.selectOption('[data-input=mfilter]', { label: 'Beach' }); assert.deepEqual(await heads('.mhead h3'), ['Beach']); await p.selectOption('[data-input=mfilter]', '');
      await p.click('[data-m=bulk]'); assert.equal(await p.locator('.brow').count(), want.items);
      const order = await p.locator('.brow').evaluateAll(rows => rows.map(r => itemById(r.dataset.id)).map(i => itemCats(i).length ? catOrder(itemCats(i)[0]) : i.essential ? -1 : 99)); assert.deepEqual(order, [...order].sort((a, b) => a - b));
      const last = p.locator('tbody').last(), n = await last.locator('.brow').count(); await last.locator('[data-action=bselgroup]').click(); assert.match(await p.textContent('.bbox'), new RegExp(`^\\s*${n} selected`)); assert.equal(await p.getAttribute('[data-action=bselall]', 'aria-pressed'), 'mixed'); await p.click('[data-action=bclear]');
      const row1 = last.locator('.brow').first(), id = await row1.getAttribute('data-id'), here = p.locator(`.brow[data-id="${id}"]`), home = () => here.evaluate(r => r.closest('tbody').querySelector('h3').textContent);
      await here.locator('.bopen').click(); await here.locator(`.chip:has-text("${want.first}")`).click(); assert.equal(await home(), want.last); // stays put until Done
      await here.locator('.bcats .btn').click(); assert.equal(await home(), want.first); await p.waitForSelector(`.toast:has-text("is now under ${want.first}")`);
      await here.locator('.bopen').click(); while (await here.locator('.chip[aria-pressed=true]').count()) await here.locator('.chip[aria-pressed=true]').first().click();
      await here.locator('.bcats .btn').click(); assert.equal(await home(), 'Uncategorised'); await here.locator('[data-action=bess]').click(); assert.equal(await home(), 'Essentials');
    }],
    ['an item without a category is under Uncategorised on every trip', async () => {
      await open({ width: 402, height: 874 }); const n = await p.evaluate(() => S.trip.cats.includes('_none')); assert.equal(n, false);
      await tab(p, 'master'); await p.click('[data-action=additem]'); await p.waitForSelector('.nocat'); await p.fill('#ename', 'Quilted gonk'); await shot('phone-uncategorised'); await p.click('.modal .primary'); await p.waitForSelector('.toast:has-text("under Uncategorised")');
      const seen = () => p.locator('.group:has(h3:text-is("Uncategorised")) .row:has-text("Quilted gonk")').count(); await tab(p, 'trip'); assert.equal(await seen(), 1); await p.click('.tripbtn:has-text("Lake")'); assert.equal(await seen(), 1);
      await p.click('[data-action=newtrip]'); await p.click('[data-action=confirmnewtrip]'); assert.equal(await seen(), 1); await p.click('[data-action=catsopen]'); assert.equal(await p.locator('.setup .chip.locked').count(), 2); await fits('categories');
      await p.click('.setup [data-cat=_all]'); assert.equal(await p.getAttribute('.setup [data-cat=_all]', 'aria-pressed'), 'true'); await p.click('.setup [data-cat=_all]'); assert.equal(await seen(), 1);
    }],
    ['Check: mark items and whole categories, change back, more than once', async () => {
      for (const [name, size] of [['iphone', { width: 402, height: 874 }], ['small', { width: 320, height: 600 }], ['desktop', { width: 1280, height: 800 }]]) { await open(size); await p.click('[data-action=check]'); await p.waitForTimeout(SHOTS ? 300 : 0); await shot(name + '-check'); await fits('check'); const over = await p.evaluate(() => { const m = document.querySelector('.modal'); return m.scrollWidth - m.clientWidth; }); assert(over <= 0, 'check pop-up is too wide'); }
      await open({ width: 402, height: 874 }); const states = () => p.evaluate(() => JSON.stringify(allTripItems().map(i => [i.name, st(i.id).bed, st(i.id).packed, st(i.id).nn, st(i.id).qty])));
      const left = () => p.evaluate(() => unmarked().length), rowOf = n => p.locator('.crow', { has: p.locator(`.nm:text-is("${n}")`) }), before = await states(), n = await left();
      await p.click('[data-action=check]'); assert.equal(await p.locator('.crow').count(), n); assert.match(await p.textContent('.modal .lead'), new RegExp(`^${n} items not packed`)); assert.equal(await rowOf('Socks').count(), 0);
      await rowOf('Jeans').locator('.packset').click(); assert.equal(await left(), n - 1); await rowOf('Jeans').locator('.packset').click(); assert.equal(await states(), before);
      await rowOf('Jeans').locator('.packset').click(); const clothes = p.locator('.cgroup:has(h3:has-text("Clothes"))'), all = clothes.locator('.chead .nnset'); await all.click();
      assert.equal(await clothes.locator('.crow:not(.done)').count(), 0); assert.equal(await rowOf('Jeans').locator('.packset').getAttribute('aria-pressed'), 'true'); assert.equal(await rowOf('Jumper').locator('.nnset').getAttribute('aria-pressed'), 'true'); assert.equal(await all.isDisabled(), true); // Jeans stays packed
      await p.waitForTimeout(SHOTS ? 300 : 0); await shot('iphone-check-marked');
      const toil = p.locator('.cgroup:has(h3:has-text("Toiletries"))'), was = await states(); await toil.locator('.chead .packset').click(); assert.equal(await toil.locator('.crow.done').count(), await toil.locator('.crow').count()); await toil.locator('.chead .packset').click(); assert.equal(await states(), was);
      await p.click('.modal .actions .primary'); assert.match(await p.textContent('.nnsec summary'), /Not needed/); assert.equal(await row(p, 'Jumper').count(), 0); assert.equal(await row(p, 'Jeans').getAttribute('class'), 'row is-packed');
      await p.reload(); await p.waitForSelector('.row'); const again = await left(); await p.click('[data-action=check]'); assert.equal(await p.locator('.crow').count(), again); assert.equal(await rowOf('Jeans').count(), 0);
      while (await p.locator('.cgroup:has(.crow:not(.done))').count()) await p.locator('.cgroup:has(.crow:not(.done)) .chead .packset').first().click();
      assert.equal(await left(), 0); assert.match(await p.textContent('.modal .lead'), /Nothing left/); await p.click('.modal .actions .primary'); await p.waitForSelector('text=Everything is packed.'); assert.equal(await p.locator('.tripbtn:not(.new)').count(), 2);
      await p.click('[data-action=check]'); assert.equal(await p.locator('.crow').count(), 0); await p.click('.modal .actions .primary');
    }],
    ['Check covers the whole master list, and packing something from it adds it to the trip', async () => {
      await open({ width: 402, height: 874 }); const rowOf = n => p.locator('.crow', { has: p.locator(`.nm:text-is("${n}")`) }), total = await p.evaluate(() => S.items.length + S.trip.extras.length - allTripItems().filter(i => markOf(i.id)).length);
      const off = await p.evaluate(() => S.items.filter(i => !inTrip(i)).map(i => i.name)); assert(off.length > 2); const [a, b] = off; const stored = n => p.evaluate(n => PackingSync.toDoc(S).packing[S.trip.id].states[S.items.find(i => i.name === n).id], n);
      await p.click('[data-action=check]'); assert.equal(await p.locator('.crow').count(), total); assert.match(await p.textContent('.modal .lead'), new RegExp(`${total - off.length} on this trip and ${off.length} from the rest`));
      await p.locator('.crest').scrollIntoViewIfNeeded(); await p.waitForTimeout(SHOTS ? 300 : 0); await shot('iphone-check-rest'); await rowOf(a).locator('.packset').click(); assert.deepEqual(await stored(a), { bed: true, packed: true, add: true });
      await rowOf(a).locator('.nnset').click(); assert.deepEqual(await stored(a), { nn: true }); await rowOf(a).locator('.nnset').click(); assert.equal(await stored(a), undefined); await rowOf(a).locator('.packset').click(); await rowOf(b).locator('.nnset').click();
      await p.click('.modal .actions .primary'); assert.equal(await row(p, a).getAttribute('class'), 'row is-packed'); assert.equal(await row(p, b).count(), 0); await p.reload(); await p.waitForSelector('.row'); await row(p, a).locator('.bed').click(); assert.equal(await row(p, a).getAttribute('class'), 'row'); // unticked, but still on the trip
      await p.click('[data-action=check]'); assert.equal(await rowOf(a).count(), 1); assert.equal(await rowOf(b).count(), 0); await p.click('.modal .actions .primary');
    }],
    ['tapping outside a pop-up keeps what was typed or chosen', async () => {
      await open({ width: 402, height: 874 }); await tab(p, 'master'); const outside = () => p.mouse.click(200, 8), shut = async () => assert.equal(await p.locator('.modal').count(), 0);
      await p.click('[data-action=additem]'); await outside(); await shut(); await p.click('[data-action=additem]'); await p.fill('#ename', 'Kite'); await outside(); assert.equal(await p.inputValue('#ename'), 'Kite'); await p.waitForSelector('.toast:has-text("Not saved yet")'); await shot('iphone-notsaved');
      await p.keyboard.press('Escape'); assert.equal(await p.inputValue('#ename'), 'Kite'); await p.click('.modal .quiet'); await shut();
      await p.click('.mrow'); await outside(); await shut(); await p.click('.mrow'); await p.click('.modal [data-action=eess]'); await outside(); assert.equal(await p.locator('.modal').count(), 1); await p.click('.modal .actions .primary'); await shut();
      await tab(p, 'trip'); await p.click('[data-action=newtrip]'); await p.click('.modal [data-cat=clothes]'); await outside(); assert.equal(await p.getAttribute('.modal [data-cat=clothes]', 'aria-pressed'), 'true'); await p.click('.modal .quiet');
      await p.click('[data-action=check]'); await p.locator('.cset').nth(3).click(); await p.keyboard.press('Escape'); await shut();
    }],
    ['a deleted item can be brought back, with its ticks and place', async () => {
      await open({ width: 402, height: 874 }); const all = () => p.evaluate(() => JSON.stringify([S.items, trips().map(t => t.states)])); await p.evaluate(() => { const id = S.items.find(i => i.name === 'Socks').id; S.others[0].states[id] = { bed: true, packed: true, nn: false }; save(); }); const before = await all();
      await tab(p, 'master'); await p.click('.mrow:has-text("Socks")'); await p.fill('#ename', 'Renamed'); await p.click('[data-action=delitem]'); await p.click('[data-action=delitem]'); await p.waitForSelector('.toast:has-text("Socks deleted")'); assert.notEqual(await all(), before);
      await p.click('[data-action=undo]'); assert.deepEqual(JSON.parse(await all()), JSON.parse(before)); // whatever order the ticks are kept in
    }],
    ['Check follows a change from another device', async () => {
      await open({ width: 402, height: 874 }); await p.click('[data-action=check]'); const n = await p.locator('.crow').count();
      await p.evaluate(() => { const c = JSON.parse(JSON.stringify(S)), id = leftToPack()[0].id; (c.trip.states[id] ||= {}).packed = true; S = c; refresh(); }); assert.equal(await p.locator('.crow').count(), n); assert.equal(await p.locator('.crow.done').count(), 1);
      await p.evaluate(() => { const c = JSON.parse(JSON.stringify(S)); [c.trip, c.others[0]] = [c.others[0], c.trip]; S = c; refresh(); }); assert.equal(await p.locator('.modal').count(), 0);
    }],
    ['Left to pack: choose a trip, tick, undo', async () => {
      for (const [name, size, scheme] of [['desktop', { width: 1280, height: 800 }], ['small', { width: 320, height: 600 }], ['dark', { width: 402, height: 874 }, 'dark'], ['iphone', { width: 402, height: 874 }]]) { await open(size, scheme); await tab(p, 'left'); await shot(name + '-left'); await fits('left to pack'); }
      const n = await p.evaluate(() => leftToPack().length), rows = () => p.locator('.row').count(); assert.equal(await rows(), n); assert.equal(await row(p, 'Socks').count(), 0); assert.match(await p.textContent('.tripbtn[aria-current]'), new RegExp(`${n} left`));
      await row(p, 'Jeans').locator('.bed').click(); assert.equal(await rows(), n); await row(p, 'Jeans').locator('.packed').click(); assert.equal(await rows(), n - 1); await p.locator('.row .tick.packed').first().click(); assert.equal(await rows(), n - 1); // a second tap straight away is ignored
      await p.click('[data-action=undo]'); assert.equal(await rows(), n); assert.equal(await row(p, 'Jeans').locator('.bed').getAttribute('aria-pressed'), 'true');
      await p.click('.tripbtn:has-text("Lake")'); assert.equal(await p.locator('h1').textContent(), 'Left to pack'); assert.equal(await rows(), await p.evaluate(() => shownItems().length)); await row(p, 'Socks').waitFor();
      await p.evaluate(() => { leftToPack().forEach(i => { st(i.id).packed = true; }); save(); render(); }); await p.waitForSelector('.leftdone:has-text("Everything is packed")'); await shot('iphone-left-done');
      await open({ width: 1280, height: 800 }); await tab(p, 'left'); const m = await rows(); await p.keyboard.press('s'); await p.keyboard.press('e'); await p.keyboard.press('e'); assert.equal(await rows(), m - 2); await p.keyboard.press('n'); assert.equal(await rows(), m - 3);
      await p.evaluate(() => { S.others = []; S.trip = PackingSync.noTrip(); save(); render(); }); await p.waitForSelector('text=You have no trips');
    }],
    ['iPhone: how to add the site to the Home Screen, and the app itself', async () => {
      const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1';
      for (const app of [false, true]) {
        const c = await browser.newContext({ userAgent: ua, viewport: { width: 402, height: 874 } }); await route(c); if (app) await c.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
        p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto('file://' + path.join(SITE, 'index.html')); assert.equal((await p.textContent('.login')).includes("Safari's sign-in"), app); if (app) await shot('iphone-app-signin'); await p.click('[data-action=signin]');
        await settings(p, 'general'); assert.equal(await p.locator('h2:text-is("Add to your Home Screen")').count(), app ? 0 : 1); if (!app) await shot('iphone-addhome');
      }
      const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'); for (const [, f] of html.matchAll(/apple-touch-(?:icon|startup-image)" href="([^"]+)"/g)) assert(fs.existsSync(path.join(SITE, f)), f);
    }],
    ['backup: everything comes back, on another device too, and can be undone', async () => {
      await open({ width: 402, height: 874 }); const all = () => p.evaluate(() => JSON.stringify(PackingSync.toDoc(S))), file = (body, name = 'b.json') => p.setInputFiles('[data-input=backupfile]', { name, mimeType: 'application/json', buffer: Buffer.from(body) });
      await tab(p, 'trip'); await row(p, 'Passport').locator('.tick.packed').click(); await p.evaluate(() => { S.items[0].amount = 4; S.trip.name = 'Rome <b>é</b>'; st(S.items[1].id).qty = 7; S.templates = [{ id: 'tplone', name: 'City break', nights: 3, cats: ['clothes'], items: { [S.items[1].id]: { nn: true }, [S.items[2].id]: { add: true, qty: 2 } }, extras: [{ name: 'Kite', qty: 2 }, { name: 'Map' }] }]; S.trip.from = 'tplone'; Object.assign(st(S.items[2].id), { add: true, out: true }); save(); render(); });
      await settings(p, 'general'); await shot('iphone-backup'); await fits('backup'); const was = await all(), text = fs.readFileSync(await save('backup'), 'utf8'); assert.deepEqual(JSON.parse(text).lists, JSON.parse(was)); assert(!/@/.test(text));
      await p.evaluate(() => { S.items.splice(0, 3); S.items.push({ id: 'extra1', name: 'Kite', note: '', rule: 'one', essential: true, cats: [] }); S.trip = newTrip({ name: 'Oslo', nights: 2, cats: [] }); S.templates = [{ ...S.templates[0], id: 'tpltwo', name: 'Skiing' }]; save(); render(); }); const later = await all();
      await file(text); await p.waitForSelector('text=Restore this backup?'); const said = await p.textContent('.modal'); assert(said.includes('1 item will be removed: Kite') && said.includes('1 trip will be removed: Oslo') && said.includes('1 trip template will be removed: Skiing') && said.includes('Rome <b>é</b>')); await shot('iphone-restore'); await fits('restore'); assert.equal(await all(), later);
      await p.click('.modal .quiet'); assert.equal(await all(), later); await file(text); await p.click('[data-action=confirmrestore]'); assert.equal(await all(), was); await p.click('[data-action=undo]'); assert.equal(await all(), later); assert.equal(await p.locator('[data-action=gobackrestore]').count(), 0);
      await file(text); await p.click('[data-action=confirmrestore]'); await p.reload(); await settings(p, 'general'); assert.equal(await all(), was); await p.click('[data-action=gobackrestore]'); await p.waitForSelector('text=Go back to before'); await p.click('[data-action=confirmrestore]'); assert.equal(await all(), later);
      await open({ width: 1280, height: 800 }); await settings(p, 'general'); await shot('desktop-backup'); await file(text); await p.waitForSelector('text=Restore this backup?'); await shot('desktop-restore'); await p.click('[data-action=confirmrestore]'); assert.equal(await all(), was);
    }],
    ['iPhone app: files go to the save sheet, not a download that leaves the app', async () => {
      const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1';
      for (const app of [true, false]) {
        const c = await browser.newContext({ userAgent: ua, viewport: { width: 402, height: 874 } }); await route(c);
        await c.addInitScript(app => { window.shared = []; if (app) Object.defineProperty(navigator, 'standalone', { value: true }); navigator.canShare = () => true; navigator.share = async d => { if (window.cancel) throw new DOMException('', 'AbortError'); window.shared.push([d.files[0].name, await d.files[0].text()]); }; }, app);
        p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); let downloads = 0; p.on('download', () => downloads++); await p.goto('file://' + path.join(SITE, 'index.html')); await p.click('[data-action=signin]'); await settings(p, 'general');
        if (!app) { await save('backup'); assert.equal(await p.evaluate(() => shared.length), 0); continue; }
        await p.evaluate(() => { cancel = true; }); await p.click('[data-action=backup]'); await p.waitForTimeout(200); assert.equal(await p.locator('.toast').count(), 0);
        await p.evaluate(() => { cancel = false; }); await p.click('[data-action=backup]'); await p.waitForSelector('.toast:has-text("Backup saved")'); const [name, text] = await p.evaluate(() => shared[0]); assert.match(name, /^packing-backup-\d{4}-\d\d-\d\d\.json$/); assert.equal(JSON.parse(text).app, 'packing-list');
        await p.click('[data-action=export]'); await p.waitForSelector('.toast:has-text("Master list downloaded")'); assert.equal(await p.evaluate(() => shared[1][0]), 'packing-master-list.xlsx'); assert.equal(downloads, 0);
      }
    }],
    ['backups made from lists saved by every earlier version open', async () => {
      const dir = path.join(__dirname, 'saved'); for (const f of fs.readdirSync(dir)) await p.evaluate(([lists]) => {
        const S2 = readBackup(JSON.stringify({ app: 'packing-list', saved: '2026-12-28T10:00:00Z', site: '2026-12-28', lists })).state, direct = PackingSync.fromDoc(lists);
        if (JSON.stringify(PackingSync.toDoc(S2)) !== JSON.stringify(PackingSync.toDoc(direct))) throw new Error('changed');
        const mine = S; S = direct; try { makeBackup(); } finally { S = mine; }
      }, [JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))]);
    }],
    ['files that are not a good backup change nothing', async () => {
      const before = await p.evaluate(() => JSON.stringify(S)), good = await p.evaluate(() => makeBackup()), G = change => { const o = JSON.parse(good); change(o); return JSON.stringify(o); }, first = o => Object.values(o.lists.items)[0];
      const danger = '"><img src=x onerror=alert(1)>', cases = [['hello', "isn't a backup"], ['null', "isn't a backup"], ['[]', "isn't a backup"], ['{"app":"packing-list"}', "isn't a backup"], [good.slice(0, -40), "isn't a backup"], [G(o => { o.site = '2099-01-01'; }), 'newer version'],
        ...[o => { delete o.site; }, o => { o.saved = 'x'; }, o => { delete o.lists.items; }, o => { o.lists.items = []; }, o => { o.lists.items[danger] = first(o); }, o => { o.lists.items.constructor = first(o); }, o => { o.lists.items.i = null; }, o => { first(o).name = { a: 1 }; }, o => { first(o).cats = 'x'; }, o => { first(o).cats = [danger]; }, o => { first(o).amount = -1; }, o => { o.lists.trip.id = danger; }, o => { o.lists.trip.nights = '3'; }, o => { o.lists.categories.zz = { name: 'x', color: danger, pos: 1 }; }, o => { Object.values(o.lists.rules)[0].kind = 'other'; }, o => { o.lists.packing.tt = { template: true, name: 'x', nights: 1, cats: [], items: {}, extras: {} }; }, o => { o.lists.packing.tt = { template: true, name: 'x', nights: 1, cats: [], items: {}, extras: [{ name: 5 }] }; }, o => { o.lists.packing[o.lists.trip.id] = { template: true, name: 'x' }; }].map(c => [G(c), 'damaged']),
        [good.replace('"items": {', '"items": { "__proto__": {"name":"x"},'), 'damaged'], [G(o => { first(o).note = 'x'.repeat(1.1e6); }), 'too large']];
      for (const [body, message] of cases) { await p.evaluate(() => { document.getElementById('toast-root').innerHTML = ''; }); await p.setInputFiles('[data-input=backupfile]', { name: 'b.json', mimeType: '', buffer: Buffer.from(body) }); await p.waitForSelector(`.toast:has-text("${message}")`, { timeout: 4000 }).catch(() => { throw new Error(`${message}: ${body.slice(0, 80)}`); }); assert.equal(await p.locator('.modal').count(), 0); }
      assert.equal(await p.evaluate(() => JSON.stringify(S)), before);
    }],
    ['search on the trip page', async () => {
      for (const [name, size] of [['desktop', { width: 1280, height: 800 }], ['iphone', { width: 402, height: 874 }]]) {
        await open(size); const rows = () => p.locator('.row .nm').allTextContents(), all = await rows(), box = '[data-input=tripsearch]';
        await p.locator('.ghead').first().click(); await p.fill(box, 'PASSP'); assert.deepEqual(await rows(), ['Passport']); assert.equal(await p.locator('.setup').isVisible(), name === 'desktop'); await shot(name + '-search'); await fits('search');
        assert.equal(await p.evaluate(() => document.activeElement.dataset.input), 'tripsearch'); await row(p, 'Passport').locator('.tick.bed').click(); assert.deepEqual(await rows(), ['Passport']); assert.equal(await p.inputValue(box), 'PASSP');
        await p.fill(box, 'snork'); assert.equal(await p.locator('.nnrow').isVisible(), true); await p.fill(box, 'zzz<b>'); await p.waitForSelector('text=Nothing on this trip matches “zzz<b>”');
        await p.click('[data-action=cleartripsearch]'); assert.equal(await p.inputValue(box), ''); await p.locator('.ghead').first().click(); assert.deepEqual(await rows(), all); assert.equal(await p.locator('.nnsec[open]').count(), 0);
        await p.fill(box, 'pass'); await p.click('.tripbtn:has-text("Lake")'); assert.equal(await p.inputValue(box), '');
      }
    }],
    ['not needed items show their categories', async () => {
      await p.click('.tripbtn:has-text("Lisbon")'); await p.click('.nnsec summary'); assert.match(await p.locator('.nnrow:has-text("Smart shirt")').textContent(), /Clothes/); await p.locator('.nnsec').scrollIntoViewIfNeeded(); await shot('iphone-notneeded'); await fits('not needed');
    }],
    ['take a category off the trip from its heading', async () => {
      await open({ width: 402, height: 874 }); const cats = () => p.evaluate(() => S.trip.cats.join()), before = await cats(), states = await p.evaluate(() => JSON.stringify(S.trip.states)), items = await p.evaluate(() => S.items.length);
      assert.equal(await p.locator('.catoff').count(), await p.evaluate(() => tripGroups(shownItems()).filter(([k]) => !k.startsWith('_')).length)); await p.click('.catoff[data-cat=beach]');
      assert.equal(await cats(), before.replace(',beach', '')); assert.equal(await row(p, 'Beach towel').count(), 0); assert.equal(await p.evaluate(() => S.items.length), items); await p.click('[data-action=undo]'); assert.equal(await row(p, 'Beach towel').count(), 1); assert.equal(await p.evaluate(() => JSON.stringify(S.trip.states)), states);
      await p.click('.catoff[data-cat=clothes]'); assert.match(await p.textContent('.toast'), /stay/); await row(p, 'Socks').waitFor(); assert.equal(await row(p, 'Jeans').count(), 0); assert.equal(await p.locator('.catoff[data-cat=clothes]').count(), 0); // essentials stay
    }],
    ['item pop-up on a phone: only from the pencil, on both pages', async () => {
      await open({ width: 402, height: 874 }, 'light', { hasTouch: true, isMobile: true }); await row(p, 'Jeans').locator('.nm').tap(); assert.equal(await p.locator('.modal').count(), 0);
      await row(p, 'Jeans').locator('.rowedit').tap(); assert.equal(await p.inputValue('#ename'), 'Jeans'); assert.equal(await p.evaluate(() => document.activeElement.className), 'modal'); await shot('iphone-tripitem'); await fits('item pop-up');
      await p.locator('.modal [data-action=ecat] >> text="Tech"').tap(); await p.locator('.modal [data-action=erule]:has-text("Nights + 1")').tap(); await p.locator('.modal .actions .primary').tap();
      assert.equal(await row(p, 'Jeans').locator('.val').textContent(), '5'); assert.deepEqual(await p.evaluate(() => S.items.find(i => i.name === 'Jeans').cats.sort()), ['clothes', 'tech']);
      await tab(p, 'left'); await row(p, 'Jeans').locator('.rowedit').tap(); for (const c of ['Clothes', 'Tech', 'Camping']) await p.locator(`.modal [data-action=ecat] >> text="${c}"`).tap(); await p.locator('.modal .actions .primary').tap(); assert.equal(await row(p, 'Jeans').count(), 0); assert.match(await p.textContent('.toast'), /left this trip/);
      await tab(p, 'master'); await p.locator('.mrow:has-text("Jeans")').first().tap(); assert.equal(await p.inputValue('#ename'), 'Jeans');
    }],
    ['add an item from a category heading, on phones', async () => {
      await open({ width: 1280, height: 800 }); await tab(p, 'master'); assert.equal(await p.locator('.gadd').first().isVisible(), false);
      await open({ width: 402, height: 874 }, 'light', { hasTouch: true, isMobile: true }); await tab(p, 'master'); const group = n => p.locator(`.group:has(h3:text-is("${n}"))`), y = () => p.evaluate(() => scrollY), got = name => p.evaluate(n => { const i = S.items.find(x => x.name === n); return i && [i.essential, i.cats.map(catName).join()]; }, name);
      const add = async (g, name) => { await group(g).locator('.gadd').tap(); await p.fill('#ename', name); await p.locator('.modal .actions .primary').tap(); };
      const size = await group('Beach').locator('.gadd').boundingBox(); assert(size.width >= 44 && size.height >= 40, 'big enough to tap');
      await group('Beach').locator('.mrow').nth(1).evaluate(r => window.scrollTo(0, r.getBoundingClientRect().top + scrollY - 40)); const at = await y(), rows = await group('Beach').locator('.mrow').count(); assert(at > 200); await shot('iphone-headingadd');
      await group('Beach').locator('.gadd').tap(); assert.equal(await p.locator('.modal .chip[aria-pressed=true]').textContent(), 'Beach'); await p.waitForTimeout(250); await shot('iphone-headingadd-popup'); await p.fill('#ename', 'Quoits'); await p.locator('.modal .actions .primary').tap();
      assert.deepEqual(await got('Quoits'), [false, 'Beach']); assert.equal(await group('Beach').locator('.mrow').count(), rows + 1); assert.equal(await y(), at, 'the page stays where it was'); // and it didn't fold
      await add('Beach', 'Quoit'); await p.locator('[data-action=dupadd]').tap(); assert.deepEqual(await got('Quoit'), [false, 'Beach']); assert.equal(await y(), at);
      await add('Essentials', 'Zither'); assert.deepEqual(await got('Zither'), [true, '']);
      await p.evaluate(() => { S.items.push({ id: 'loose', name: 'Xylophone', note: '', rule: plainRule().id, essential: false, cats: [] }); save(); render(); }); await add('Uncategorised', 'Yoyo'); assert.deepEqual(await got('Yoyo'), [false, '']);
      await group('Beach').locator('.mhead').tap(); assert.equal(await group('Beach').locator('.mrow').count(), 0); await add('Beach', 'Windbreak pegs'); if (await p.locator('[data-action=dupadd]').count()) await p.locator('[data-action=dupadd]').tap(); assert.deepEqual(await got('Windbreak pegs'), [false, 'Beach']); assert.equal(await group('Beach').locator('.mrow').count(), 0); await fits('master list');
    }],
    ['the page stays still behind a pop-up', async () => {
      await open({ width: 402, height: 874 }, 'light', { hasTouch: true, isMobile: true }); await p.evaluate(() => window.scrollTo(0, 200)); const cdp = await p.context().newCDPSession(p), y = () => p.evaluate(() => scrollY);
      const swipe = async (x, from, to) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] }); for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from + (to - from) * i / 10 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(150); };
      await swipe(200, 700, 500); await p.waitForTimeout(600); const at = await y(); assert(at > 300, 'the page itself scrolls'); await p.evaluate(() => onClick.newtrip()); assert.equal(await y(), at); await p.waitForTimeout(250);
      for (let i = 0; i < 4; i++) await swipe(200, 750, 350); await swipe(200, 60, 400); await swipe(200, 300, 20); assert.equal(await y(), at);
      await p.evaluate(() => { closeModal(); onClick.check(); }); await swipe(200, 750, 350); assert(await p.evaluate(() => document.querySelector('.modal').scrollTop) > 100, 'the pop-up itself scrolls'); assert.equal(await y(), at); await p.evaluate(() => closeModal()); await swipe(200, 500, 600); assert(await y() < at);
    }],
    ["pop-ups with a phone's keyboard open: small buttons area, and a tap elsewhere closes the keyboard", async () => {
      await open({ width: 402, height: 874 }, 'light', { hasTouch: true, isMobile: true }); const box = s => p.locator(s).boundingBox();
      // stands in for the keyboard, and for the gap an iPhone asks for at the bottom of the screen
      await p.evaluate(() => { document.head.insertAdjacentHTML('beforeend', '<style id="gap">.backdrop:not(.typing) .modal .actions{padding-bottom:52px}</style>'); window.kb = h => { Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: h, offsetTop: 0, scale: 1 } }); fitModal(); }; });
      const popups = { additem: 'tab master', newtrip: 'tab trip', savetpl: 'tab trip', addrule: 'rules' };
      for (const [action, where] of Object.entries(popups)) {
        if (where === 'rules') await settings(p, 'rules'); else await tab(p, where.slice(4)); await p.evaluate(() => kb(874)); await p.locator(`[data-action=${action}]`).first().tap(); const tall = (await box('.modal .actions')).height;
        const field = p.locator('.modal input:not([type=search])').first(); await field.focus(); await p.evaluate(() => kb(500)); await p.waitForTimeout(220); const acts = await box('.modal .actions'), typed = await field.boundingBox();
        assert(acts.height <= 62 && acts.height < tall, `${action}: ${acts.height}px of buttons`); assert(acts.y + acts.height <= 501, `${action}: buttons above the keyboard`); assert(typed.y > 0 && typed.y + typed.height <= acts.y, `${action}: the box is in view`);
        if (action === 'additem') await shot('iphone-typing');
        await p.locator('.modal h2').tap(); assert.equal(await p.evaluate(() => document.activeElement.matches('input')), false); await field.focus(); await p.touchscreen.tap(200, 3); assert.equal(await p.locator('.modal').count(), 1);
        await p.evaluate(() => kb(874)); assert.equal((await box('.modal .actions')).height, tall); await p.locator('.modal [data-action=closemodal]').tap();
      }
      // the last box in a long pop-up, and a phone that shrinks the whole page for its keyboard
      await tab(p, 'master'); await p.locator('[data-action=additem]').first().tap(); await p.locator('.modal [name=newcat]').focus(); await p.evaluate(() => kb(500)); const last = await box('.modal [name=newcat]'), acts = await box('.modal .actions'); assert(last.y > 0 && last.y + last.height <= acts.y);
      await p.evaluate(() => { kb(874); }); await p.setViewportSize({ width: 402, height: 500 }); await p.evaluate(() => kb(500)); assert((await box('.modal .actions')).height <= 62);
    }],
    ['items fade out when they leave, and quick ticks all count', async () => {
      await open({ width: 402, height: 874 }, 'light', { reducedMotion: 'no-preference' }); await row(p, 'Jeans').locator('.tick.packed').click(); assert.match(await row(p, 'Jeans').getAttribute('class'), /justpacked/); await row(p, 'Jeans').locator('.tick.packed').click();
      await tab(p, 'left'); const n = await p.locator('.row').count(), h = (await row(p, 'Jeans').boundingBox()).height; await row(p, 'Jeans').locator('.tick.packed').click(); assert.equal(await p.evaluate(() => st(S.items.find(i => i.name === 'Jeans').id).packed), true);
      assert.equal(await row(p, 'Jeans').count(), 1); await p.waitForTimeout(310); await p.evaluate(() => setTick(S.items.find(i => i.name === 'Jumper').id, 'packed')); await p.waitForTimeout(250); const mid = await row(p, 'Jumper').boundingBox(); assert(mid.height > 0 && mid.height < h, 'part way'); await p.waitForTimeout(300); assert.equal(await p.locator('.row').count(), n - 2);
      await tab(p, 'trip'); await p.evaluate(() => document.querySelector('.group:nth-child(3)').scrollIntoView()); await p.evaluate(() => window.scrollBy(0, 150)); const next = await p.locator('.group').nth(3).getAttribute('data-g'); await p.locator('.group').nth(2).locator('.catoff').click(); await p.waitForTimeout(600); const top = (await p.locator(`.group[data-g=${next}]`).boundingBox()).y; assert(top > -5 && top < 874, `the next category is in view, at ${top}`);
    }],
    ['moving a category or rule: slides, takes quick taps, and leaves nothing highlighted', async () => {
      const phone = { hasTouch: true, isMobile: true }, order = k => p.evaluate(k => S[k].map(x => x.id), k), swap = (l, i) => { [l[i - 1], l[i]] = [l[i], l[i - 1]]; return l; };
      for (const [tabName, key, up] of [['cats', 'categories', 'catup'], ['rules', 'rules', 'ruleup']]) {
        await open({ width: 402, height: 874 }, 'light', { ...phone, reducedMotion: 'no-preference' }); await settings(p, tabName); const before = await order(key), id = before[2], btn = p.locator(`[data-action=${up}][data-id=${id}]`), place = () => p.evaluate(id => app.querySelector(`[data-row=${id}]`).getBoundingClientRect().top, id);
        const at = await place(), spot = await btn.boundingBox(); await p.touchscreen.tap(spot.x + 20, spot.y + 20); const start = await place(); assert.deepEqual(await order(key), swap([...before], 2)); assert.equal(await p.locator('.moving').count(), 1); assert(start <= at + 1, 'starts from where it was');
        await p.waitForTimeout(400); const end = await place(); assert(end < at - 20); assert.equal(await p.locator('.moving').count(), 0);
        assert.deepEqual(await p.evaluate(([x, y]) => { const b = document.elementFromPoint(x, y).closest('button'), s = getComputedStyle(b); return [s.backgroundColor, s.outlineStyle]; }, [spot.x + 20, spot.y + 20]), ['rgba(0, 0, 0, 0)', 'none']);
        const mid = await p.evaluate(([id, up]) => new Promise(done => { onClick[up.replace('up', 'down')](null, id, up); setTimeout(() => { const y = () => app.querySelector(`[data-row=${id}]`).getBoundingClientRect().top, a = y(); onClick[up](null, id, up); done(Math.abs(y() - a)); }, 90); }), [id, up]); assert(mid < 12, `a quick second tap carries on from there, not ${mid}px away`);
        await p.waitForTimeout(350); assert.deepEqual(await order(key), swap([...before], 2));
      }
      await open({ width: 402, height: 874 }, 'light', phone); await settings(p, 'cats'); await p.locator('[data-action=catdown]').first().tap(); assert.equal(await p.evaluate(() => document.getAnimations().length), 0); // less motion
      await open({ width: 1280, height: 800 }); await settings(p, 'cats'); await p.locator('[data-action=catup]').nth(3).focus(); const id = (await order('categories'))[3]; await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); assert.equal((await order('categories'))[1], id);
      // no hover style outside (hover:hover)
      for (const f of ['theme', 'layout', 'pages']) for (const l of fs.readFileSync(path.join(SITE, 'css', f + '.css'), 'utf8').split('\n')) assert(!/:hover[^)]*\{/.test(l) || /hover:hover/.test(l), `${f}.css: ${l.slice(0, 80)}`);
    }],
    ['no page errors', async () => assert.deepEqual(errors, [])],
  ], () => [p]);
  await browser.close();
})();
