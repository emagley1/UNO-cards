// Deck → printable PDF. Same sheet as the Pokémon and Lorcana Card Finders.

// Page layout in millimetres, from Eric's drawing: 3×3 cards of 88 × 63 mm (cards lie on
// their side), 3 mm gaps, R3 corners, on a 300 × 225 mm page with the grid centred.
const LAYOUT = { pageW: 300, pageH: 225, cardW: 88, cardH: 63, gap: 3, radius: 3, cols: 3, rows: 3 };

// One card, turned on its side to fit the 88 × 63 slot, with R3 corners and white outside them.
function slotImage(source, fill = '#fff') {
  const w = Math.max(source.width, source.height);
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
  if (source.height > source.width) {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(source, 0, 0, h, w);
  } else {
    ctx.drawImage(source, 0, 0, w, h);
  }
  const data = canvas.toDataURL('image/jpeg', 0.92);
  // Free the canvas memory now: iPad and iPhone browsers cap total canvas memory.
  canvas.width = canvas.height = 0;
  source.width = source.height = 0;
  return data;
}

// Lays the cards out in order, 9 to a page. With `backs`, every page of fronts is followed by a
// full page of the deck's card back for double-sided printing (always a full page, so it lines up
// whichever way the printer flips the sheet).
async function makePdf(design, cards, { outlines, backs, customText, onProgress }) {
  const L = LAYOUT;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: [L.pageW, L.pageH], orientation: 'landscape', compress: true });
  const gridW = L.cols * L.cardW + (L.cols - 1) * L.gap;
  const gridH = L.rows * L.cardH + (L.rows - 1) * L.gap;
  const left = (L.pageW - gridW) / 2;
  const top = (L.pageH - gridH) / 2;
  const perPage = L.cols * L.rows;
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
  const back = backs ? slotImage(await renderCard(design, null), design.backFill) : null;
  const images = new Map();
  const unique = new Set(cards.map((c) => c.id)).size;
  for (let start = 0; start < cards.length; start += perPage) {
    if (start) doc.addPage([L.pageW, L.pageH], 'landscape');
    const page = cards.slice(start, start + perPage);
    for (let slot = 0; slot < page.length; slot++) {
      const card = page[slot];
      if (!images.has(card.id)) {
        onProgress?.(`Drawing ${images.size + 1} of ${unique}...`);
        images.set(card.id, slotImage(await renderCard(design, card, { customText: customText(card) })));
      }
      draw(images.get(card.id), 'card-' + card.id, slot);
    }
    if (back) {
      doc.addPage([L.pageW, L.pageH], 'landscape');
      for (let slot = 0; slot < perPage; slot++) draw(back, 'cardback', slot);
    }
  }
  return doc.output('blob');
}
