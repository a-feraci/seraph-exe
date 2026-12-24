'use strict';

// Store prices, price history and similar-item budgets have different certainty.
// Keep the visitor's planned gift amount separate from Nova's published prices.
function giftChoice(x) {
  if (!x.choosePasses && !x.flexAmount) return null;
  const selectedValue = read('choice:'+x.id,null);
  if (x.choosePasses) return selectedValue===2 ? 2 : 1;
  return Number.isFinite(selectedValue) && selectedValue>0 ? selectedValue : x.price;
}

function plannedPrice(x) {
  if (typeof x.price!=='number' || !Number.isFinite(x.price) || x.price<0) return null;
  if (x.choosePasses) return Math.round(x.price*giftChoice(x)*100)/100;
  return x.flexAmount ? giftChoice(x) : x.price;
}

function appendGiftChoice(body,x) {
  if ((!x.choosePasses && !x.flexAmount) || price(x)===null) return;
  const label=node('label',x.choosePasses?'VIP passes':'Planned gift in USD','gift-choice');
  const field=node(x.choosePasses?'select':'input');
  field.setAttribute('aria-label',label.textContent+' · '+x.name);
  if (x.choosePasses) {
    for (const n of [1,2]) {
      const opt=node('option',n===1?'1 pass':'2 passes');
      opt.value=String(n);
      field.append(opt);
    }
  } else {
    field.type='number';
    field.min='0.01';
    field.step='0.01';
  }
  field.value=String(giftChoice(x));
  field.onchange=()=>{
    const value=Number(field.value);
    if (!Number.isFinite(value) || value<0.01 || (x.choosePasses && ![1,2].includes(value))) {
      field.value=String(giftChoice(x));
      return;
    }
    save('choice:'+x.id,Math.round(value*100)/100);
    render();
    if (!$('basketScreen').hidden) renderBasket();
  };
  label.append(field);
  body.append(label);
}

function priceLabel(x) {
  if (x.flexAmount && price(x)!==null && giftChoice(x)!==x.price) return money(price(x));
  if (price(x) === null) return 'Price TBD';
  const label = {comparable:'Similar item ≈ ',estimate:'Est. ',resale:'Used ≈ ',from:'From ',suggested:'Suggested '}[x.priceType];
  return (label || '') + money(price(x));
}

function covered(x) {
  return x?.availability === 'claimed' || x?.availability === 'purchased' || x?.availability === 'received';
}

function unavailableReason(x) {
  if (x.availability === 'review') return 'Awaiting details';
  if (x.availability === 'sold_out') return 'Sold out';
  return covered(x) ? 'Already covered' : '';
}

function unlocks(parent) {
  return parent?.availability === 'purchased' || parent?.availability === 'received' ||
    (parent?.availability === 'claimed' && parent.unlockOnClaim === true);
}

function need(x, ids) {
  if (!x.requires) return '';
  const parent = published.find(p => p.id === x.requires);
  if (!parent) return 'Main gift unavailable';
  if (ids.includes(parent.id) || unlocks(parent)) return '';
  if (covered(parent)) return 'Waiting for purchase confirmation';
  return 'Add '+parent.name+' first';
}

// Revalidate saved lists on load and after removals, including nested dependencies.
function eligible(ids) {
  const keep = new Set();
  let changed;
  do {
    changed = false;
    for (const x of published) {
      if (!ids.includes(x.id) || keep.has(x.id) || unavailableReason(x)) continue;
      if (x.requires && !keep.has(x.requires) && !unlocks(published.find(p=>p.id===x.requires))) continue;
      keep.add(x.id);
      changed = true;
    }
  } while (changed);
  return [...keep];
}

function updateBag(ids) {
  bag = eligible(ids);
  save('cart',bag);
  render();
}

function giftSummary(x) {
  const count=x.choosePasses ? (giftChoice(x)===2?' · 2 passes':' · 1 pass') : '';
  return x.name+count+(x.buyerNote?' · '+x.buyerNote:'');
}

function showPriceInfo(body,x) {
  if (x.buyerNote) body.append(node('small',x.buyerNote,'requirement'));
  if (x.availability === 'sold_out') body.append(node('strong','Sold out · Check for restock','requirement'));
  if (x.priceDetail) body.append(node('small',x.priceDetail,'muted'));
}

function renderIdeas() {
  const panel = $('ideas');
  panel.replaceChildren();
  for (const idea of giftIdeas) {
    const card=node('article');
    card.append(node('small',idea.category,'muted'),node('h3',idea.name),node('strong',priceLabel(idea)));
    showPriceInfo(card,idea);
    const link=node('a',idea.priceType==='resale'?'See price guide ↗':'Visit store ↗');
    link.href=idea.url;
    link.target='_blank';
    link.rel='noopener noreferrer';
    const exists=draft.some(x=>x.id===idea.id);
    const add=btn(exists?'In draft':'+ Add to draft',()=>{
      if (draft.some(x=>x.id===idea.id)) return;
      draft.push({...idea});
      persistDraft();
      renderDraft();
    });
    add.disabled=exists;
    card.append(link,add);
    panel.append(card);
  }
}

const giftIdeas = [
  {
    "id": "ds-lite",
    "name": "Nintendo DS Lite — Coral Pink or White",
    "url": "https://www.pricecharting.com/game/nintendo-ds/coral-pink-nintendo-ds-lite",
    "category": "Technology & Gaming",
    "price": 72,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "resale",
    "priceDetail": "Coral Pink price guide. Look for both screens working and a stylus."
  },
  {
    "id": "dsi",
    "name": "Nintendo DSi — Pink or White",
    "url": "https://www.pricecharting.com/game/nintendo-ds/pink-nintendo-dsi-system",
    "category": "Technology & Gaming",
    "price": 66,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "resale",
    "priceDetail": "Pink price guide. Check both screens and charging port."
  },
  {
    "id": "3ds-xl",
    "name": "Nintendo 3DS XL — Pink + White",
    "url": "https://www.pricecharting.com/search-products?q=nintendo+3ds+xl+pink+%26+white&type=prices",
    "category": "Technology & Gaming",
    "price": 224,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "resale",
    "priceDetail": "US model. Check the game region."
  },
  {
    "id": "psp-3000",
    "name": "Sony PSP-3000 — Pearl White",
    "url": "https://www.pricecharting.com/game/jp-psp/psp-3000-pearl-white",
    "category": "Technology & Gaming",
    "price": 86,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "resale",
    "priceDetail": "Japanese model price guide. Check the battery and charger."
  },
  {
    "id": "pi4-kit",
    "name": "Raspberry Pi 4B Budget Kit — 2GB",
    "url": "https://www.pishop.us/product/raspberry-pi-4b-budget-kit/",
    "category": "Technology & Gaming",
    "price": 88.25,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceDetail": "Cyberdeck base with power supply. Add a microSD card."
  },
  {
    "id": "pi-touch-2",
    "name": "Raspberry Pi Touch Display 2 — 7-inch",
    "url": "https://vilros.com/products/raspberry-pi-touch-display-2?variant=43217462689886",
    "category": "Technology & Gaming",
    "price": 76.99,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceDetail": "Cyberdeck touchscreen for Pi 4. Check the mounting space."
  },
  {
    "id": "cricut-explore-5",
    "name": "Cricut Explore 5",
    "url": "https://cricut.com/en-us/cutting-machines/cricut-explore/cricut-explore-5/cricut-explore-5/2012400.html",
    "category": "Art & Creative Supplies",
    "price": 199,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceDetail": "Cuts printed designs. Pair with an inkjet printer."
  },
  {
    "id": "epson-et-2800",
    "name": "Epson EcoTank ET-2800",
    "url": "https://epson.com/For-Work/Printers/Inkjet/EcoTank-ET-2800-Wireless-Color-All-in-One-Cartridge-Free-Supertank-Printer-with-Scan-and-Copy/p/C11CJ66202",
    "category": "Art & Creative Supplies",
    "price": 239.99,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceDetail": "Color inkjet for art prints and sticker sheets."
  },
  {
    "id": "wr-button-press",
    "name": "We R Makers Button Press Kit",
    "url": "https://americancrafts.com/products/we-r-memory-keepers-button-press-kit",
    "category": "Art & Creative Supplies",
    "price": 74.99,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceDetail": "Pin-back buttons and magnets. Sold out when checked."
  },
  {
    "id": "printable-magnets",
    "name": "Cricut Printable Magnet Sheets · 3 sheets",
    "url": "https://cricut.com/en-us/materials/material-type/specialty/printable-materials/cricut-printable-magnet-sheets---8.5-in-x-11-in-3-ct/2011767.html",
    "category": "Art & Creative Supplies",
    "price": 9.99,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceDetail": "Use with an inkjet printer and Print Then Cut."
  },
  {
    "id": "printable-stickers",
    "name": "Cricut Printable Waterproof Sticker Set · 20 count",
    "url": "https://cricut.com/en-us/materials/material-type/vinyl/cricut-printable-waterproof-sticker-set---8.5-in-x-11-in-20-ct/2012035.html",
    "category": "Art & Creative Supplies",
    "price": 15.99,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceDetail": "Print on vinyl and apply the laminate before cutting."
  },
  {
    "id": "named-gift-card",
    "name": "Named Collective gift card",
    "url": "https://us.namedcollective.com/products/e-gift-card",
    "category": "Gift Cards & Digital Gifts",
    "price": 25,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "suggested"
  },
  {
    "id": "fabric-gift-card",
    "name": "Fabric of the Universe gift card",
    "url": "https://www.fabricoftheuniverse.com/products/fabric-of-the-universe-gift-card",
    "category": "Gift Cards & Digital Gifts",
    "price": 50,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "suggested"
  },
  {
    "id": "truthcard-gift-card",
    "name": "Truth or Dare gift card",
    "url": "https://shoptruthordare.com/products/truth-or-dare-gift-card",
    "category": "Gift Cards & Digital Gifts",
    "price": 10,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "suggested"
  },
  {
    "id": "vapor-gift-card",
    "name": "Vapor95 gift card",
    "url": "https://vapor95.com/collections/gift-card/products/gift-card",
    "category": "Gift Cards & Digital Gifts",
    "price": 25,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "suggested"
  },
  {
    "id": "pink-gift-card",
    "name": "Victoria’s Secret PINK gift card",
    "url": "https://www.victoriassecret.com/us/pink/gift-cards?brand=pink",
    "category": "Gift Cards & Digital Gifts",
    "price": 25,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "suggested"
  },
  {
    "id": "halara-flares",
    "name": "Halara UltraSculpt crossover flare leggings with pockets",
    "url": "https://www.halara.com/products/halara-ultrasculpt-high-waisted-crossover-tummy-control-flare-workout-leggings-with-pockets-10-79",
    "category": "Fashion & Shoes",
    "price": 39.95,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "estimate",
    "priceDetail": "Choose a size, inseam and color before publishing."
  },
  {
    "id": "thrivin-card",
    "name": "Thrivin gymwear gift card",
    "url": "https://thrivin.com/products/gift-card",
    "category": "Gift Cards & Digital Gifts",
    "price": null,
    "image": "",
    "priority": 2,
    "availability": "unknown",
    "preorderDate": null,
    "quantityMin": 1,
    "quantityMax": 1,
    "priceType": "suggested",
    "priceDetail": "Starts at €25. Check currency and delivery before gifting."
  }
];

const LIMIT = 20;
let mode = 'public', topOnly = false, formRating = 0;
const rating = x => [1,2,3,4].includes(x.hearts) ? x.hearts : 0;
const favorites = rows => rows.filter(x => Number.isInteger(x.topRank) && x.topRank > 0)
  .sort((a,b) => a.topRank - b.topRank).slice(0, LIMIT);

function renumber(rows, order) {
  for (const x of rows) delete x.topRank;
  order.slice(0, LIMIT).forEach((x,i) => x.topRank = i+1);
}

// Reapply only draft edits to the current catalog. A saved copy from before
// the photo import must not wipe newer images, new wishes or item metadata.
function restoreDraft() {
  const saved = read('draft-v2', null);
  const old = saved?.items ?? read('draft', []);
  const edits = new Map((Array.isArray(old) ? old : []).filter(x => x?.id).map(x => [x.id,x]));
  const base = new Map((saved?.base || []).map(x => [x.id,x]));
  draft = [];
  for (const current of published) {
    const x = {...current};
    const prior = base.get(x.id), local = edits.get(x.id);
    if (prior && !local) continue;
    if (local) {
      for (const field of ['name','price','category','url','image','priority','hearts','topRank','availability','priceType','priceDetail']) {
        if (prior ? local[field] !== prior[field] : local[field] != null && local[field] !== '') {
          if (local[field] === undefined) delete x[field];
          else x[field] = local[field];
        }
      }
      edits.delete(x.id);
    }
    draft.push(x);
  }
  for (const x of edits.values()) if (!base.has(x.id)) draft.push(x);
  renumber(draft, favorites(draft));
  $('rankToggle').disabled = $('editToggle').disabled = false;
  $('saveStatus').textContent = 'Only on this device until published';
  // Return to a saved local preview after a refresh, never editing by default.
  if (read('preview',false) && saved && JSON.stringify(draft)!==JSON.stringify(published)) mode='preview';
}

function persistDraft() {
  try {
    localStorage.setItem('seraph:draft-v2',JSON.stringify({base:published,items:draft}));
    $('saveStatus').textContent = 'Saved in this browser';
  } catch {
    $('saveStatus').textContent = 'Storage unavailable. Download your draft before leaving.';
    alert('This browser could not save the draft. Download the wishlist JSON before leaving.');
  }
}

function photo(x) {
  const frame = node('div',undefined,'product-photo');
  const fallback = () => {
    const label = /desk mat|mouse pad/i.test(x.name) ? 'Desk mat' :
      /toploader/i.test(x.name) ? 'Card storage' :
      /light|lighting/i.test(x.name) ? 'Lighting' : x.category;
    const tile = node('div',undefined,'art-tile');
    tile.append(node('span','✧  ♡  ✧'),node('small',label));
    frame.replaceChildren(tile);
  };
  const src = imagePath(x.image);
  if (src) {
    const img = node('img');
    img.alt = x.name;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onerror = fallback;
    img.onload = () => { if (img.naturalWidth < 8) fallback(); };
    img.src = src;
    frame.append(img);
  } else fallback();
  return frame;
}

function imagePath(value) {
  return /^assets\/wishes\/[\w-]+\.webp$/.test(value) ? value : safe(value);
}

function hearts(x, change) {
  let value = rating(x);
  const row = node('div',undefined,'hearts');
  row.setAttribute('role', change ? 'group' : 'img');
  row.setAttribute('aria-label', change ? 'Rate '+x.name : value+' of 4 hearts');
  function paint() {
    Array.from(row.children).forEach((el,i) => {
      el.classList.toggle('lit', i < value);
      if (change) el.setAttribute('aria-pressed',String(i+1 === value));
    });
  }
  for (let i=1; i<=4; i++) {
    const el = node(change ? 'button' : 'span');
    const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');
    icon.setAttribute('aria-hidden','true');
    icon.innerHTML = '<path d="M12 21 3.6 12.7C-2 6.9 5.3-.8 11 4.8l1 1 1-1C18.7-.8 26 6.9 20.4 12.7Z"/>';
    el.append(icon);
    if (change) {
      el.type = 'button';
      el.title = i+(i===1?' heart':' hearts');
      el.setAttribute('aria-label',el.title);
      el.onclick = () => {
        value = i === value ? 0 : i;
        paint();
        change(value);
      };
    }
    row.append(el);
  }
  paint();
  return row;
}

function moveWish(x, position) {
  const order = favorites(draft).filter(item => item.id !== x.id);
  if (position && order.length >= LIMIT) return;
  if (position) order.splice(position-1,0,x);
  renumber(draft, order);
  persistDraft();
  renderArchive();
  const target = Array.from($('items').children).find(c => c.dataset.id === x.id);
  const control = target?.querySelector('.rank-actions select, .rank-actions button');
  if (control) {
    control.focus({preventScroll:true});
    if (topOnly) control.scrollIntoView({block:'nearest'});
  } else $('topView').focus({preventScroll:true});
}

function positionControls(x,count) {
  const group = node('div',undefined,'rank-actions');
  const n = x.topRank;
  if (!n) {
    const add = btn(count===LIMIT ? 'Top 20 full' : '+ Top 20',()=>moveWish(x,count+1));
    add.disabled = count===LIMIT;
    group.append(add);
    return group;
  }
  const select = node('select');
  select.setAttribute('aria-label','Position for '+x.name);
  for (let i=1; i<=count; i++) select.add(new Option('#'+i,String(i),false,i===n));
  select.onchange = () => moveWish(x,Number(select.value));
  group.append(select);
  for (const [symbol,title,to,disabled] of [
    ['↑','Move up',n-1,n===1],['↓','Move down',n+1,n===count],['×','Remove from Top 20',0,false]
  ]) {
    const b = btn(symbol,()=>moveWish(x,to));
    b.disabled = disabled;
    b.title = title;
    b.setAttribute('aria-label',title+' · '+x.name);
    group.append(b);
  }
  return group;
}

function wishCard(x, view, count) {
  const card = node('article',undefined,'wish-card');
  card.dataset.id = x.id;
  const art = photo(x);
  if (x.topRank) art.append(node('strong','#'+x.topRank,'rank-badge'));
  const body = node('div',undefined,'wish-body');
  body.append(node('small',x.category,'muted'),node('h3',x.name));
  if (view==='rank' || rating(x)) {
    body.append(hearts(x,view==='rank' ? n => {
      x.hearts = n;
      persistDraft();
      $('saveStatus').textContent += n ? ' · '+n+'/4 hearts' : ' · Rating cleared';
    } : null));
  }
  showPriceInfo(body,x);
  if (view==='public') appendGiftChoice(body,x);
  const details = node('div',undefined,'wish-links');
  if (price(x)!==null) details.append(node('span',priceLabel(x),'price'));
  if (safe(x.url)) {
    const a = node('a',x.linkLabel || (x.availability==='review'?'View listing ↗':price(x)===null?'View price at store ↗':'View product ↗'));
    a.href = safe(x.url);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    details.append(a);
  }
  body.append(details);
  card.append(art,body);
  if (view==='rank') card.append(positionControls(x,count));
  if (view==='public') {
    const inBag = bag.includes(x.id);
    const missing = need(x,bag);
    const state = unavailableReason(x) || (missing ? 'Locked' : '');
    const toggle = btn(state || (inBag?'Remove from bag':'Add to gift bag'),()=>{
      updateBag(inBag ? bag.filter(id=>id!==x.id) : [...bag,x.id]);
    });
    toggle.disabled=!!state;
    toggle.className='bag-action';
    if (missing && !covered(x)) {
      card.append(node('small',missing,'requirement'));
      const main = published.find(p=>p.id===x.requires);
      if (main && !unavailableReason(main)) {
        const find = btn('Find main gift',()=>{
          topOnly=false;
          $('category').value='';
          $('search').value=main.name;
          $('affordable').checked=false;
          renderArchive();
          $('archive').scrollIntoView({block:'start'});
        });
        find.className='bag-action';
        card.append(find);
      }
    }
    if (!missing && x.requires && !covered(x)) card.append(node('small','Main gift included or covered','requirement'));
    card.append(toggle);
  }
  return card;
}

function renderArchive() {
  const local = mode!=='public', ranking = mode==='rank';
  if (loaded) save('preview',local);
  const rows = local ? draft : published;
  const top = favorites(rows);
  $('wishScreen').classList.toggle('local',local);
  $('archiveTitle').textContent = ranking ? 'Rank gifts' : local ? 'Draft preview' : 'Wish Archive';
  $('rankInfo').hidden = !local;
  $('giftBag').hidden = $('budgetFilter').hidden = local;
  $('rankToggle').textContent = ranking ? 'Done' : '♥ Rank gifts';
  $('topView').textContent = 'Top 20'+(local?' · '+top.length+'/20':'');
  $('allView').setAttribute('aria-pressed', String(!topOnly));
  $('topView').setAttribute('aria-pressed', String(topOnly));
  $('rankHint').textContent = ranking ?
    'Tap a heart to rate, or tap the same one to clear. Add up to 20 wishes and choose a number to move each one.' :
    'Previewing your local changes. Use Review & publish to share them through GitHub.';
  $('sort').hidden = topOnly;
  $('filters').hidden = ranking && topOnly;
  const term = $('search').value.trim().toLowerCase(), cat = $('category').value;
  const visible = (topOnly ? top : rows).filter(x => (ranking && topOnly) ||
    ([x.name,x.category,x.collection,x.buyerNote].filter(Boolean).join(' ').toLowerCase().includes(term) && (!cat || x.category===cat) &&
    (local || !$('affordable').checked || bag.includes(x.id) || (!unavailableReason(x) && !need(x,bag) && affordable(x)))));
  if (!topOnly) visible.sort((a,b) => {
    if ($('sort').value==='price') return (price(a)??Infinity)-(price(b)??Infinity);
    if ($('sort').value==='hearts' && !ranking) return rating(b)-rating(a) || a.priority-b.priority;
    return a.priority-b.priority;
  });
  // Keep cards still while rating. Apply the heart sort on preview.
  $('sort').options[0].textContent = ranking ? 'Archive order' : 'Most hearts';
  $('sort').options[1].hidden = ranking;
  const list = $('items');
  list.classList.toggle('ordered',topOnly);
  list.replaceChildren(...visible.map(x=>wishCard(x,mode,top.length)));
  $('status').textContent = !loaded ? 'Loading wishlist…' :
    topOnly && !top.length ? (local ? 'Choose All wishes and use + Top 20 to add your first pick.' : 'No Top 20 has been published yet.') :
    !visible.length ? 'No matches. Try clearing the filters.' :
    visible.length+(visible.length===1?' wish':' wishes')+(topOnly?' in ranked order':' shown');
}

function setFormRating(n) {
  formRating = n;
  $('formHearts').replaceChildren(hearts({hearts:n,name:'this gift'},v=>formRating=v));
}

function renderDraft() {
  renderIdeas();
  const list = $('draftList');
  list.replaceChildren();
  for (const x of draft) {
    const row = node('div',undefined,'cartrow');
    const title = (x.topRank?'#'+x.topRank+' · ':'')+x.name+(rating(x)?' · '+'♥'.repeat(rating(x)):'');
    row.append(photo(x),node('span',title+(x.availability==='sold_out'?' · Sold out':covered(x)?' · '+x.availability:'')),btn('Edit',()=>{
      editing = x.id;
      for (const key of ['name','url','price','category','image']) $('form').elements[key].value=x[key]??'';
      $('claimState').value = unavailableReason(x) ? x.availability : 'unknown';
      setFormRating(rating(x));
      $('form').scrollIntoView({block:'center'});
    }),btn('Delete',()=>{
      if (draft.some(item=>item.requires===x.id)) {
        alert('Remove the linked accessories first, or mark the main gift received to keep them available.');
        return;
      }
      if (!confirm('Delete this draft item?')) return;
      if (editing===x.id) $('cancelEdit').click();
      draft = draft.filter(i=>i.id!==x.id);
      renumber(draft,favorites(draft));
      persistDraft();
      renderDraft();
    }));
    list.append(row);
  }
}

function initRanking() {
  $('editToggle').disabled = true;
  $('form').onreset = () => setFormRating(0);
  setFormRating(0);
  $('allView').onclick = () => {topOnly=false;renderArchive();$('archive').scrollIntoView()};
  $('topView').onclick = () => {topOnly=true;renderArchive();$('archive').scrollIntoView()};
  $('rankToggle').onclick = () => {
    mode = mode==='rank' ? 'preview' : 'rank';
    if (mode==='rank' && !favorites(draft).length) topOnly=false;
    if (topOnly) { $('search').value=''; $('category').value='' }
    renderArchive();
    $('archive').scrollIntoView();
  };
  $('rankDraft').onclick = () => {mode='rank';topOnly=false;showScreen('wishlist');$('archive').scrollIntoView()};
  $('publishDraft').onclick = () => {showScreen('editor');$('copyJson').scrollIntoView({block:'center'})};
  $('publicView').onclick = () => {mode='public';topOnly=false;render()};
  $('previewDraft').onclick = () => {mode='preview';topOnly=false;showScreen('wishlist')};
  $('copyJson').onclick = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(draft,null,2)+'\n');
      $('publishNote').textContent='Copied! Open Publish on GitHub, replace the entire file with your clipboard and commit to main.';
    } catch {
      $('publishNote').textContent='Clipboard unavailable. Download the JSON and copy its contents into Publish on GitHub.';
    }
  };
}
