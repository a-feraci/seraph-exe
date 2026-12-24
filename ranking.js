'use strict';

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
      for (const field of ['name','price','category','url','image','priority','hearts','topRank']) {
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
  const details = node('div',undefined,'wish-links');
  if (price(x)!==null) details.append(node('span',money(x.price),'price'));
  if (safe(x.url)) {
    const a = node('a',price(x)===null?'View price at store ↗':'View product ↗');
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
    const toggle = btn(inBag?'Remove from bag':'Add to gift bag',()=>{
      bag = inBag ? bag.filter(id=>id!==x.id) : [...bag,x.id];
      save('cart',bag);
      render();
    });
    toggle.className = 'bag-action';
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
    ((x.name+' '+x.category).toLowerCase().includes(term) && (!cat || x.category===cat) &&
    (local || !$('affordable').checked || bag.includes(x.id) || affordable(x))));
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
  const list = $('draftList');
  list.replaceChildren();
  for (const x of draft) {
    const row = node('div',undefined,'cartrow');
    const title = (x.topRank?'#'+x.topRank+' · ':'')+x.name+(rating(x)?' · '+'♥'.repeat(rating(x)):'');
    row.append(photo(x),node('span',title),btn('Edit',()=>{
      editing = x.id;
      for (const key of ['name','url','price','category','image']) $('form').elements[key].value=x[key]??'';
      setFormRating(rating(x));
      $('form').scrollIntoView({block:'center'});
    }),btn('Delete',()=>{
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
