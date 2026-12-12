// Deck list → printable PDF. Uses the catalog and helpers from app.js.

// Page layout in millimetres, identical to the Pokémon and Lorcana Card Finders. From Eric's drawing: 3×3 cards of 88 × 63 mm (cards lie on
// their side), 3 mm gaps, R3 corners, on a 300 × 225 mm page with the grid centred.
const LAYOUT = { pageW: 300, pageH: 225, cardW: 88, cardH: 63, gap: 3, radius: 3, cols: 3, rows: 3 };

const deck = { rows: [], design: null };

const deckKey = (s) => normalize(s).replace(/[^a-z0-9]/g, '');

// Other ways people write the same card.
const ALIASES = [
  [/\b(draw ?2|\+ ?2|d2)\b/i, 'Draw Two'], [/\b(wild ?draw ?4|wild ?\+ ?4|\+ ?4|wd4)\b/i, 'Wild Draw Four'],
  [/\b(rev|reverse)\b/i, 'Reverse'], [/\bskip\b/i, 'Skip'], [/\b(custom|blank)( wild)?\b/i, 'Custom Wild'],
];

function designCards() {
  return state.catalog.cards.filter((c) => c.design === deck.design);
}

// "2 Red 7", "4 Wild Draw Four", "Yellow +2", "1 Custom Wild 3"; names are matched within the chosen design.
function lookup(text) {
  let name = text.trim();
  for (const [re, to] of ALIASES) name = name.replace(re, to);
  name = name.replace(/\bCustom Wild Wild\b/, 'Custom Wild');
  const key = deckKey(name);
  const cards = designCards();
  return { name, card: cards.find((c) => deckKey(c.fields.Name) === key) || null };
}

function parseDeck(text) {
  const rows = [];
  const options = designCards();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^[*•-]\s*/, '');
    // Skip blanks, comments and section headers such as "Numbers:" or "Total: 112".
    if (!line || /^(#|\/\/)/.test(line) || /^[^\d].*:\s*\d*\s*$/.test(line)) continue;
    const m = line.match(/^(\d+)\s*x?\s+(.+)$/i);
    const qty = m ? Number(m[1]) : 1;
    const { name, card } = lookup((m ? m[2] : line).trim());
    if (qty > 0) rows.push({ qty, name, key: deckKey(name), options, chosen: card, exact: false });
  }
  return rows;
}

function printingLabel(card) {
  return card.fields.Type;
}

function renderDeck() {
  const list = $('deckList');
  const rows = deck.rows;
  if (!rows.length) {
    list.replaceChildren(el('div', { className: 'deck-empty', textContent: 'Paste a deck list and press "Find cards".' }));
  } else {
    list.replaceChildren(...rows.map((row) => {
      const select = el('select');
      if (!row.chosen) select.append(el('option', { value: '', textContent: 'Not found. Pick one…' }));
      for (const c of row.options) {
        const label = title(c);
        select.append(el('option', { value: c.id, textContent: label, selected: c === row.chosen }));
      }
      select.disabled = !row.options.length;
      select.onchange = () => {
        row.chosen = byId.get(select.value) || null;
        renderDeck();
      };
      const img = row.chosen ? setThumb(el('img', { alt: '' }), row.chosen) : el('img', { alt: '', src: 'icon.png' });
      if (row.chosen) img.dataset.card = row.chosen.id;
      if (row.chosen) img.onclick = () => openViewer(row.chosen);
      const card = row.chosen;
      return el('div', { className: 'deck-row' + (card ? '' : ' missing') },
        el('span', { className: 'qty', textContent: row.qty }), img,
        el('div', { className: 'info' },
          el('div', { textContent: card ? title(card) : row.name }),
          el('div', { className: 'sub', textContent: card ? `${card.fields.Design} · ${card.fields.Type}` : 'No card with this name in this design' })),
        select);
    }));
  }
  const total = rows.reduce((n, r) => n + (r.chosen ? r.qty : 0), 0);
  const missing = rows.filter((r) => !r.chosen);
  const perPage = LAYOUT.cols * LAYOUT.rows;
  const summary = $('deckSummary');
  summary.replaceChildren();
  if (rows.length) {
    summary.append(`${total} card${total === 1 ? '' : 's'} on ${Math.ceil(total / perPage)} page${Math.ceil(total / perPage) === 1 ? '' : 's'}`);
    if (missing.length) summary.append(' · ', el('span', { className: 'bad', textContent: `${missing.length} line${missing.length === 1 ? '' : 's'} not found (left out)` }));
  }
  $('deckPdf').disabled = total === 0;
}

// One card, turned on its side to fit the 88 × 63 slot, with R3 corners and white outside them.
// `fill` shows through where the image itself is transparent (the card back has see-through corners).
async function slotImage(bitmap, fill = '#fff') {
  const w = Math.max(bitmap.width, bitmap.height);
  const h = Math.round((w * LAYOUT.cardH) / LAYOUT.cardW);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, (LAYOUT.radius * w) / LAYOUT.cardW);
  ctx.clip();
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
  if (bitmap.height > bitmap.width) {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(bitmap, 0, 0, h, w);
  } else {
    ctx.drawImage(bitmap, 0, 0, w, h);
  }
  bitmap.close?.();
  const data = canvas.toDataURL('image/jpeg', 0.92);
  // Free the canvas memory now: iPad and iPhone browsers cap total canvas memory and fail
  // once a big deck has made dozens of them.
  canvas.width = canvas.height = 0;
  return data;
}

// Lays the cards out in order, 9 to a page; used by both the deck list and the cart.
// With `backs`, every page of fronts is followed by a full page of card backs for double-sided
// printing. The page is always full so it lines up whichever way the printer flips the sheet.
async function makePdf(cards, btn, { outlines, backs }, fileLabel) {
  if (!cards.length) return;
  const label = btn.textContent;
  btn.disabled = true;
  try {
    const L = LAYOUT;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: [L.pageW, L.pageH], orientation: 'landscape', compress: true });
    const gridW = L.cols * L.cardW + (L.cols - 1) * L.gap;
    const gridH = L.rows * L.cardH + (L.rows - 1) * L.gap;
    const left = (L.pageW - gridW) / 2;
    const top = (L.pageH - gridH) / 2;
    const perPage = L.cols * L.rows;
    const images = new Map();
    const draw = (data, alias, slot) => {
      const x = left + (slot % L.cols) * (L.cardW + L.gap);
      const y = top + Math.floor(slot / L.cols) * (L.cardH + L.gap);
      doc.addImage(data, 'JPEG', x, y, L.cardW, L.cardH, alias, 'NONE');
      if (outlines) {
        doc.setDrawColor(150);
        doc.setLineWidth(0.15);
        doc.roundedRect(x, y, L.cardW, L.cardH, L.radius, L.radius, 'S');
      }
    };
    // Each design has its own back; a page of backs uses the design of the first card on that page.
    const backImages = new Map();
    const backFor = async (design) => {
      if (!backImages.has(design.id)) backImages.set(design.id, await slotImage(await loadBitmap(null, design), design.backFill));
      return backImages.get(design.id);
    };
    const unique = new Set(cards.map((c) => c.id)).size;
    for (let start = 0; start < cards.length; start += perPage) {
      if (start) doc.addPage([L.pageW, L.pageH], 'landscape');
      const page = cards.slice(start, start + perPage);
      for (let slot = 0; slot < page.length; slot++) {
        const card = page[slot];
        if (!images.has(card.id)) {
          btn.textContent = `Preparing ${images.size + 1} of ${unique}...`;
          let bitmap;
          try {
            bitmap = await loadBitmap(card);
          } catch (err) {
            throw new Error(`Couldn't draw ${title(card)}: ${err.message}`);
          }
          images.set(card.id, await slotImage(bitmap));
        }
        draw(images.get(card.id), 'card' + card.id, slot);
      }
      if (backs) {
        const design = designOf(page[0]);
        const back = await backFor(design);
        doc.addPage([L.pageW, L.pageH], 'landscape');
        for (let slot = 0; slot < perPage; slot++) draw(back, 'cardback-' + design.id, slot);
      }
    }
    btn.textContent = 'Saving...';
    saveBlob(doc.output('blob'), `UNO ${fileLabel} ${stamp()}.pdf`);
    toast(`Saved a PDF with ${cards.length} cards`);
  } catch (err) {
    toast(`Something went wrong making the PDF. ${err?.message || err}`, 12000);
    console.error(err);
  }
  btn.textContent = label;
  btn.disabled = false;
}

function makeDeckPdf() {
  const cards = deck.rows.flatMap((r) => (r.chosen ? Array(r.qty).fill(r.chosen) : []));
  return makePdf(cards, $('deckPdf'), pdfOptions(), `${designs.get(deck.design).name} Deck`);
}

function makeCartPdf() {
  const cards = [...state.cart].flatMap(([id, qty]) => (byId.has(id) ? Array(qty).fill(byId.get(id)) : []));
  return makePdf(cards, $('cartPdf'), pdfOptions(), 'Cards');
}

function pdfOptions() {
  return { outlines: $('deckOutlines').checked, backs: $('deckBacks').checked };
}

function findDeckCards() {
  deck.rows = parseDeck($('deckText').value);
  renderDeck();
}

function openDeck(open) {
  $('deck').classList.toggle('open', open);
  if (open) $('deckText').focus();
}

// Ready-made decks from data/decks.json. Each one has a link: #deck=<id> opens it straight in this window.
let presets = [];

function loadPreset(id) {
  const d = presets.find((x) => x.id === id);
  if (!d) return false;
  if (d.design && designs.has(d.design)) { deck.design = d.design; $('deckDesign').value = d.design; }
  $('deckText').value = d.list;
  try { localStorage.setItem('uno-deck', d.list); } catch { /* not saved */ }
  findDeckCards();
  document.querySelectorAll('.deck-preset').forEach((b) => b.classList.toggle('active', b.dataset.id === id));
  const info = $('deckPresetInfo');
  info.replaceChildren(el('b', { textContent: d.name }), ` · ${d.tag}`);
  if (d.url) info.append(' · ', el('a', { href: d.url, target: '_blank', rel: 'noopener', textContent: 'source' }));
  return true;
}

function openPresetFromHash() {
  const m = location.hash.match(/deck=([\w-]+)/);
  if (m && loadPreset(m[1])) openDeck(true);
}

async function initPresets() {
  try {
    presets = await (await fetch('data/decks.json')).json();
  } catch { return; }
  $('deckPresets').replaceChildren(...presets.map((d) => {
    const b = el('button', { className: 'deck-preset secondary', textContent: d.name, title: d.tag });
    b.dataset.id = d.id;
    b.onclick = () => { history.replaceState(null, '', '#deck=' + d.id); loadPreset(d.id); };
    return b;
  }));
  openPresetFromHash();
  window.addEventListener('hashchange', openPresetFromHash);
}

function initDeck() {
  const select = $('deckDesign');
  select.replaceChildren(...[...designs.values()].map((d) => el('option', { value: d.id, textContent: d.name })));
  deck.design = select.value;
  select.onchange = () => { deck.design = select.value; findDeckCards(); };
  initPresets();
  try { $('deckText').value = localStorage.getItem('uno-deck') || ''; } catch { /* no saved deck */ }
  $('deckText').oninput = debounce(() => {
    try { localStorage.setItem('uno-deck', $('deckText').value); } catch { /* not saved */ }
  }, 300);
  $('deckButton').onclick = () => openDeck(true);
  $('closeDeck').onclick = () => openDeck(false);
  $('deckFind').onclick = findDeckCards;
  $('deckPdf').onclick = makeDeckPdf;
  $('cartPdf').onclick = makeCartPdf;
  // The PDF options show in both the deck window and the cart; keep each pair in step.
  for (const [a, b] of [['deckOutlines', 'cartOutlines'], ['deckBacks', 'cartBacks']]) {
    $(a).onchange = () => { $(b).checked = $(a).checked; };
    $(b).onchange = () => { $(a).checked = $(b).checked; };
  }
  if ($('deckText').value.trim()) findDeckCards();
  else renderDeck();
}
