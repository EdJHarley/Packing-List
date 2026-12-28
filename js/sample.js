/* Sample lists for the preview, which core.js explains. */
'use strict';

function seed() {
  const cats = [['clothes','Clothes',0],['toil','Toiletries',3],['tech','Tech',1],['docs','Documents',4],['hand','Hand luggage',7],['beach','Beach',5],['cold','Cold weather',2],['camp','Camping',6]]
    .map(([id, name, color]) => ({ id, name, color }));
  // name, categories, rule, essential, note
  const raw = [
    ['Underwear',['clothes'],'nights1',true], ['Socks',['clothes'],'nights1',true], ['T-shirts',['clothes'],'nights',true], ['Pyjamas',['clothes'],'one',true],
    ['Shorts',['clothes','beach'],'pick'], ['Jeans',['clothes'],'one'], ['Smart shirt',['clothes'],'pick'], ['Jumper',['clothes','cold'],'one'],
    ['Trainers',['clothes'],'one'], ['Sandals',['clothes','beach'],'one'], ['Rain jacket',['clothes','cold'],'one'], ['Thermal top',['clothes','cold'],'pick'],
    ['Gloves',['cold'],'one'], ['Hat and scarf',['cold'],'one'],
    ['Toothbrush',['toil'],'one',true], ['Toothpaste',['toil'],'one',true], ['Deodorant',['toil'],'one',true], ['Shampoo',['toil'],'one'], ['Razor',['toil'],'one'],
    ['Sun cream',['toil','beach'],'one',false,'SPF 50'], ['Plasters',['toil'],'one'], ['Paracetamol',['toil'],'one'], ['Hand sanitiser',['toil','hand'],'one'],
    ['Phone charger',['tech','hand'],'one',true], ['Power bank',['tech','hand'],'one',false,'Charge the night before'], ['Headphones',['tech','hand'],'one'],
    ['Travel adapter',['tech'],'pick',false,'EU two-pin'], ['Laptop and charger',['tech'],'one'], ['Kindle',['tech','hand'],'one'],
    ['Wallet',['docs','hand'],'one',true], ['House keys',['hand'],'one',true],
    ['Passport',['docs','hand'],'one',false,'Check expiry date'], ['Boarding pass',['docs','hand'],'one'], ['Travel insurance',['docs'],'one'],
    ['Driving licence',['docs'],'one'], ['Euros',['docs','hand'],'one'],
    ['Swim shorts',['beach','clothes'],'pick'], ['Beach towel',['beach'],'one'], ['Sunglasses',['beach','hand'],'one'], ['Snorkel',['beach'],'one'],
    ['Tent',['camp'],'one'], ['Sleeping bag',['camp'],'one'], ['Sleeping mat',['camp'],'one'], ['Head torch',['camp','tech'],'one'], ['Camping stove',['camp'],'one'], ['Tent pegs',['camp'],'pick'],
    ['Water bottle',[],'one'],
  ];
  const items = raw.map(([name, c, rule, essential, note]) => ({ id: uid(), name, cats: c, rule, essential: !!essential, note: note || '' }));
  const states = {};
  const set = (name, s) => { const it = items.find(i => i.name === name); if (it) states[it.id] = { bed:false, packed:false, nn:false, ...s }; };
  ['Underwear','Socks','T-shirts','Toothbrush','Passport','Phone charger','Sun cream','Sunglasses','Wallet'].forEach(n => set(n, { bed:true, packed:true }));
  ['Pyjamas','Sandals','Headphones','Kindle','Deodorant','Travel adapter'].forEach(n => set(n, { bed:true }));
  set('Swim shorts', { qty: 2 }); set('Shorts', { bed:true, qty: 3 });
  ['Snorkel','Laptop and charger','Smart shirt'].forEach(n => set(n, { nn:true }));
  const extraId = 'x' + uid();
  return {
    categories: cats, items, rules: PackingSync.defaultRules(),
    trip: { id: uid(), at: 1, name: 'Lisbon, March', nights: 4, cats: ['clothes','toil','tech','docs','hand','beach'], states, extras: [{ id: extraId, name: 'Lisbon guidebook' }] },
    others: [{ id: uid(), at: 2, name: 'Lake District weekend', nights: 2, cats: ['clothes','toil','cold','camp'], states: {}, extras: [] }],
  };
}
