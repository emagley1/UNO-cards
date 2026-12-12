// UNO Deck Designer: pick a deck, see every card in it, export a print PDF.
// Decks come from data/designs.json; data/cards.json (built by tools/build-data.py) lists each
// deck's cards and how many copies a full deck has.

const CUSTOM_KEY = 'uno-custom-text';
const $ = (id) => document.getElementById(id);
const state = { designs: [], cards: [], design: null, custom: {} };

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of children) node.append(c);
  return node;
}

const deckCards = (design) => state.cards.filter((c) => c.design === design.id);
const customText = (card) => state.custom[card.id] || '';
const fullDeckSize = (design) => deckCards(design).reduce((n, c) => n + c.fields['In a deck'], 0);
const pages = (n) => Math.ceil(n / (LAYOUT.cols * LAYOUT.rows));

// Small renders for the page, as blob URLs. The deck picker shows each deck's Wild card, which
// carries the deck's own logo (every back now has the same wordmark).
async function previewUrl(design, card, scale = 0.32) {
  const canvas = await renderCard(design, card, { scale, customText: card ? customText(card) : '' });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return URL.createObjectURL(blob);
}

function setPreview(img, design, card, scale) {
  previewUrl(design, card, scale).then((url) => {
    if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
    img.src = url;
  });
  return img;
}

// ---- Deck picker ----

function renderDecks() {
  const tiles = state.designs.map((d) => {
    const tile = el('button', { className: 'deck-tile' },
      setPreview(el('img', { alt: `${d.name} deck` }), d, deckCards(d).find((c) => c.fields.Value === 'Wild') || null, 0.3),
      el('div', { className: 'name', textContent: d.name }),
      el('div', { className: 'sub', textContent: `${fullDeckSize(d)} cards · ${d.tagline || ''}` }));
    tile.dataset.id = d.id;
    tile.onclick = () => selectDeck(d.id);
    return tile;
  });
  tiles.push(el('div', { className: 'deck-tile soon' }, el('div', { className: 'sub', textContent: 'More custom decks coming soon' })));
  $('decks').replaceChildren(...tiles);
}

function selectDeck(id) {
  const design = state.designs.find((d) => d.id === id);
  if (!design) return;
  state.design = design;
  history.replaceState(null, '', '#deck=' + id);
  document.querySelectorAll('.deck-tile').forEach((t) => t.classList.toggle('active', t.dataset.id === id));
  $('selected').hidden = false;
  $('deckName').textContent = `${design.name} deck`;
  $('deckSub').textContent = design.tagline || '';
  renderPreviews();
  paintPrintNote();
}

// ---- Previews ----

const GROUPS = [
  ['Number cards (0-9)', (c) => c.fields.Type === 'Number'],
  ['Action cards', (c) => c.fields.Type === 'Action'],
  ['Wild cards', (c) => c.fields.Type === 'Wild'],
  ['Customizable wilds', (c) => c.fields.Type === 'Custom Wild'],
];

function renderPreviews() {
  const design = state.design;
  const cards = deckCards(design);
  const sections = GROUPS.map(([name, test]) => {
    const tiles = cards.filter(test).map((card) => {
      const img = setPreview(el('img', { alt: card.fields.Name, loading: 'lazy' }), design, card);
      const n = card.fields['In a deck'];
      const tile = el('div', { className: 'preview' }, img,
        el('div', { className: 'label' }, el('b', { textContent: card.fields.Name }), el('span', { textContent: `×${n}` })));
      if (card.fields.Type === 'Custom Wild') {
        // A house rule typed here is printed on the card; blank leaves it to write on by hand.
        const box = el('textarea', { maxLength: 160, placeholder: 'Optional house rule (blank = write by hand)', value: customText(card) });
        box.oninput = debounce(() => {
          const text = box.value.trim();
          if (text) state.custom[card.id] = text; else delete state.custom[card.id];
          try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(state.custom)); } catch { /* not saved */ }
          setPreview(img, design, card);
        }, 350);
        tile.append(box);
      }
      return tile;
    });
    return [el('h3', { className: 'group-title', textContent: name }), el('div', { className: 'previews' }, ...tiles)];
  });
  const back = el('div', { className: 'preview' }, setPreview(el('img', { alt: 'Card back' }), design, null),
    el('div', { className: 'label' }, el('b', { textContent: 'Card back' })));
  $('groups').replaceChildren(...sections.flat(), el('h3', { className: 'group-title', textContent: 'Card back' }), el('div', { className: 'previews' }, back));
}

// ---- Export ----

function printCards() {
  const cards = deckCards(state.design);
  return $('printSet').value === 'sample'
    ? cards.filter((c) => c.fields.Type !== 'Custom Wild' || c.fields.Value === 'Custom 1')
    : cards.flatMap((c) => Array(c.fields['In a deck']).fill(c));
}

function paintPrintNote() {
  const n = printCards().length;
  const p = pages(n);
  const backs = $('backs').checked;
  $('printNote').textContent = `${n} cards on ${p} page${p === 1 ? '' : 's'}${backs ? ` plus ${p} page${p === 1 ? '' : 's'} of card backs` : ''}. `
    + 'Each page is 300 × 225 mm with 9 cards of 88 × 63 mm. Print at 100% / actual size.';
}

async function exportPdf() {
  const btn = $('exportPdf');
  const label = btn.textContent;
  btn.disabled = true;
  try {
    const design = state.design;
    const cards = printCards();
    const blob = await makePdf(design, cards, {
      outlines: $('outlines').checked,
      backs: $('backs').checked,
      customText,
      onProgress: (msg) => { btn.textContent = msg; },
    });
    btn.textContent = 'Saving...';
    const kind = $('printSet').value === 'sample' ? 'Test Print' : 'Deck';
    saveBlob(blob, `UNO ${design.name} ${kind} ${stamp()}.pdf`);
    toast(`Saved a PDF with ${cards.length} cards`);
  } catch (err) {
    toast(`Something went wrong making the PDF. ${err?.message || err}`, 12000);
    console.error(err);
  }
  btn.textContent = label;
  btn.disabled = false;
}

// ---- Misc ----

function stamp() {
  return new Date().toLocaleString('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit',
  }).replace(/[/:]/g, '-').replace(',', '');
}

function saveBlob(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

let toastTimer;
function toast(msg, ms = 3500) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

function debounce(fn, ms) {
  let t;
  return () => { clearTimeout(t); t = setTimeout(fn, ms); };
}

async function init() {
  const [catalog, designs] = await Promise.all([
    fetch('data/cards.json').then((r) => r.json()),
    fetch('data/designs.json').then((r) => r.json()),
  ]);
  state.cards = catalog.cards;
  state.designs = designs;
  try { state.custom = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '{}'); } catch { /* none saved */ }
  renderDecks();
  $('exportPdf').onclick = exportPdf;
  $('printSet').onchange = paintPrintNote;
  $('backs').onchange = paintPrintNote;
  // Open the deck in the link (#deck=okc), or the only deck when there is just one.
  const m = location.hash.match(/deck=([\w-]+)/);
  selectDeck(m && designs.some((d) => d.id === m[1]) ? m[1] : designs[0].id);
}

init();
