// Draws every card face and the card back from a design in data/designs.json. No image files:
// each card is painted on a canvas at 734 x 1024 (the same size as the Pokémon and Lorcana scans),
// so a new deck design is just a new entry in designs.json.

const ART = { W: 734, H: 1024, border: 30, radius: 40 };

// Same seed, same flames, so a card looks identical in the grid, the viewer and the PDF.
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 3432918353), h = (h << 13) | (h >>> 19);
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const lerp = (a, b, t) => a + (b - a) * t;

function panelPath(ctx) {
  const b = ART.border;
  ctx.beginPath();
  ctx.roundRect(b, b, ART.W - 2 * b, ART.H - 2 * b, ART.radius - 12);
}

// One flame streak: wide end at (x, y), saw-toothed edges tapering to a point `len` away at angle `ang`.
function streakPath(ctx, x, y, ang, len, w, rnd) {
  const n = 6 + Math.floor(rnd() * 4);
  const top = [];
  const bot = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const hw = (w / 2) * Math.pow(1 - t, 0.9);
    top.push([t * len, -hw * (i % 2 ? 0.45 : 1)]);
    bot.push([(t + 0.5 / n) * len, hw * (i % 2 ? 1 : 0.5)]);
  }
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const P = ([px, py]) => [x + px * c - py * s, y + px * s + py * c];
  ctx.beginPath();
  ctx.moveTo(...P([-w * 0.3, 0]));
  for (const p of top) ctx.lineTo(...P(p));
  ctx.lineTo(...P([len * 1.04, 0]));
  for (const p of bot.reverse()) ctx.lineTo(...P(p));
  ctx.closePath();
}

// A burst of layered flame streaks (outer colour, then a thinner brighter core).
function flames(ctx, rnd, { x, y, ang, spread, count, len, w, colors }) {
  for (let i = 0; i < count; i++) {
    const off = (rnd() - 0.5) * spread;
    const a = ang + (rnd() - 0.5) * 0.12;
    const sx = x - Math.sin(ang) * off;
    const sy = y + Math.cos(ang) * off;
    const L = lerp(len[0], len[1], rnd());
    const W = lerp(w[0], w[1], rnd());
    const col = colors[Math.floor(rnd() * colors.length)];
    ctx.fillStyle = col;
    streakPath(ctx, sx, sy, a, L, W, rnd);
    ctx.fill();
    // A hot core on coloured streaks; dark streaks stay solid.
    if (!/^#(1|0)/.test(col) && rnd() < 0.7) {
      ctx.fillStyle = col.toLowerCase() === '#ffffff' ? '#ffe066' : '#ffffff';
      ctx.globalAlpha = 0.75;
      streakPath(ctx, sx, sy, a, L * 0.6, W * 0.35, rnd);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

// Faint brushed texture so flat colour reads as printed card stock.
function texture(ctx, rnd, light) {
  ctx.save();
  ctx.strokeStyle = light ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)';
  for (let i = 0; i < 70; i++) {
    const x = rnd() * ART.W * 1.4 - ART.W * 0.2;
    const y = rnd() * ART.H;
    ctx.lineWidth = 2 + rnd() * 10;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 260 + rnd() * 300, y - 160 - rnd() * 180);
    ctx.stroke();
  }
  ctx.restore();
}

// The tilted centre oval every UNO card has.
const OVAL = { cx: ART.W / 2, cy: ART.H / 2 - 10, rx: 232, ry: 418, rot: 0.52 };
function ovalPath(ctx, grow = 0) {
  ctx.beginPath();
  ctx.ellipse(OVAL.cx, OVAL.cy, OVAL.rx + grow, OVAL.ry + grow, OVAL.rot, 0, Math.PI * 2);
}

const font = (design, px) => `${px}px "${design.font}", "Arial Black", Impact, sans-serif`;

// Big outlined lettering: drop shadow, thick black outline, white fill, slanted like a jersey number.
function bigText(ctx, design, text, x, y, px, { fill = '#fff', stroke = design.ink, outline = 0.075, shadow = 0.03, skew = -0.12 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, 0, skew, 1, 0, 0);
  ctx.font = font(design, px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const yOff = px * 0.04;
  if (shadow) {
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.lineWidth = px * outline * 2;
    ctx.strokeStyle = 'rgba(0,0,0,.55)';
    ctx.strokeText(text, px * shadow, yOff + px * shadow * 1.2);
  }
  ctx.lineWidth = px * outline * 2;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, 0, yOff);
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, yOff);
  ctx.restore();
}

// ---- Symbols ----

function skipIcon(ctx, design, s) {
  const r = 120 * s;
  const w = 42 * s;
  const ring = (lw, col) => {
    ctx.lineWidth = lw;
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.moveTo(-r * 0.7, r * 0.7);
    ctx.lineTo(r * 0.7, -r * 0.7);
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ring(w + 26 * s, design.ink);
  ring(w, '#fff');
}

function arrowPath(ctx, s) {
  const L = 250 * s;
  const sw = 26 * s;
  const hw = 62 * s;
  const hl = 90 * s;
  ctx.beginPath();
  ctx.moveTo(-L / 2, -sw);
  ctx.lineTo(L / 2 - hl, -sw);
  ctx.lineTo(L / 2 - hl, -hw);
  ctx.lineTo(L / 2, 0);
  ctx.lineTo(L / 2 - hl, hw);
  ctx.lineTo(L / 2 - hl, sw);
  ctx.lineTo(-L / 2, sw);
  ctx.closePath();
}

function reverseIcon(ctx, design, s) {
  for (const a of [-Math.PI / 4, (3 * Math.PI) / 4]) {
    ctx.save();
    ctx.rotate(a);
    ctx.translate(0, -66 * s);
    arrowPath(ctx, s);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 26 * s;
    ctx.strokeStyle = design.ink;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
  }
}

function miniCard(ctx, design, x, y, s, fill, a = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const w = 118 * s;
  const h = 168 * s;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 14 * s);
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.save();
  ctx.translate(8 * s, 10 * s);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 18 * s;
  ctx.strokeStyle = design.ink;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fill();
  if (fill !== '#fff') {
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 12 * s, -h / 2 + 12 * s, w - 24 * s, h - 24 * s, 8 * s);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.restore();
}

function drawTwoIcon(ctx, design, s) {
  miniCard(ctx, design, -42 * s, 34 * s, s, '#fff');
  miniCard(ctx, design, 42 * s, -34 * s, s, '#fff');
}

function drawFourIcon(ctx, design, s) {
  const cols = design.suits.map((x) => x.base);
  const spots = [[-105, 70], [-35, 25], [35, -25], [105, -70]];
  // White last-but-one so it doesn't vanish against the white oval edge.
  spots.forEach(([x, y], i) => miniCard(ctx, design, x * s, y * s, s * 0.92, cols[[3, 0, 1, 2][i]] || '#fff'));
}

// The four-colour wild split, drawn inside an ellipse.
function wildQuarters(ctx, design, cx, cy, rx, ry, rot) {
  const cols = design.suits.map((x) => x.base);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  const R = Math.max(rx, ry) * 2;
  // top-left, top-right, bottom-right, bottom-left
  [[cols[0], -Math.PI, -Math.PI / 2], [cols[2], -Math.PI / 2, 0], [cols[3], 0, Math.PI / 2], [cols[1], Math.PI / 2, Math.PI]]
    .forEach(([c, a0, a1]) => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, a0, a1);
      ctx.closePath();
      ctx.fillStyle = c;
      ctx.fill();
    });
  ctx.restore();
}

function wildPip(ctx, design, s) {
  wildQuarters(ctx, design, 0, 0, 30 * s, 46 * s, 0.5);
  ctx.beginPath();
  ctx.ellipse(0, 0, 30 * s, 46 * s, 0.5, 0, Math.PI * 2);
  ctx.lineWidth = 6 * s;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
}

// ---- Team logo: a flaming yellow ball with OKC across it, trailing a comet tail to the left ----

// Horizontal spikes for the comet tail and the black fire inside the ball.
function spikes(ctx, rnd, { x, ang, ys, len, w, scale = 1 }) {
  ys.forEach((y, i) => {
    const L = len(i, y) * scale;
    streakPath(ctx, x, y, ang, L, w(i, y) * scale, rnd);
    ctx.fill();
  });
}

function logo(ctx, design, cx, cy, r, { tilt = -0.14 } = {}) {
  const L = design.logo;
  const ink = design.ink;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  // Comet tail: one streamlined silhouette of straight, sharp spikes (white, then gold, then red streaks).
  const tips = [
    [-0.9, 1.7], [-0.66, 2.45], [-0.42, 2.1], [-0.18, 3.1], [0.06, 2.55], [0.3, 2.95], [0.54, 2.2], [0.78, 2.45], [0.98, 1.6],
  ];
  const tailPath = (lenScale, yScale) => {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.98 * yScale);
    tips.forEach(([ty, tl], i) => {
      ctx.lineTo(-r * tl * lenScale, ty * r * yScale);
      const next = tips[i + 1];
      if (next) {
        const notch = Math.min(tl, next[1]) * 0.7;
        ctx.lineTo(-r * notch * lenScale, ((ty + next[0]) / 2 + 0.05) * r * yScale);
      }
    });
    ctx.lineTo(0, r * 0.98 * yScale);
    ctx.closePath();
  };
  ctx.lineJoin = 'miter';
  tailPath(1, 1);
  ctx.lineWidth = r * 0.1;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fill();
  tailPath(0.84, 0.8);
  ctx.fillStyle = L.tailMid;
  ctx.fill();
  // Thin red streaks along every other spike.
  ctx.fillStyle = L.tailCore;
  tips.forEach(([ty, tl], i) => {
    if (i % 2 === 0) return;
    const y = ty * r * 0.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, y - r * 0.07);
    ctx.lineTo(-r * tl * 0.72, y + r * 0.01);
    ctx.lineTo(-r * 0.2, y + r * 0.07);
    ctx.closePath();
    ctx.fill();
  });

  // The ball: white sticker edge, thin black rim, gold fill.
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.09, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.03, 0, Math.PI * 2);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
  const [hi, mid, lo] = design.logoFill;
  const g = ctx.createRadialGradient(r * 0.35, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, hi);
  g.addColorStop(0.65, mid);
  g.addColorStop(1, lo);
  ctx.fillStyle = g;
  ctx.fill();

  // Black fire filling the left half of the ball, biting into the gold with rows of sharp teeth.
  ctx.save();
  ctx.clip();
  ctx.fillStyle = ink;
  ctx.fillRect(-r, -r, r * 0.8, r * 2);
  const rows = 12;
  for (let i = 0; i < rows; i++) {
    const t = -1 + (2 * (i + 0.5)) / rows;
    const y = t * r;
    const h = r / rows;
    const tip = r * (0.5 - 0.35 * t * t) * (i % 2 ? 0.7 : 1);
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, y - h * 1.05);
    ctx.lineTo(tip, y + h * 0.2);
    ctx.lineTo(-r * 0.25, y + h * 1.05);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // OKC: heavy italic block letters, white with a black outline, over the black fire.
  ctx.save();
  ctx.translate(-r * 0.52, r * 0.03);
  ctx.transform(1.28, 0, -0.32, 1, 0, 0);
  ctx.font = `${r * 0.66}px "${L.font}", Impact, "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${r * 0.02}px`;
  ctx.lineWidth = r * 0.15;
  ctx.strokeStyle = ink;
  ctx.strokeText(L.text, 0, r * 0.04);
  ctx.fillStyle = '#fff';
  ctx.fillText(L.text, 0, r * 0.04);
  ctx.restore();

  ctx.restore();
}

// ---- Card faces ----

function suitOf(design, card) {
  return design.suits.find((s) => s.name === card.fields.Color) || design.wild;
}

function cornerMark(ctx, design, card, s) {
  const v = card.fields.Value;
  const type = card.fields.Type;
  if (type === 'Number') bigText(ctx, design, v, 0, 0, 112 * s, { outline: 0.09, shadow: 0.02 });
  else if (v === 'Draw Two') bigText(ctx, design, '+2', 0, 0, 96 * s, { outline: 0.09, shadow: 0.02 });
  else if (v === 'Wild Draw Four') bigText(ctx, design, '+4', 0, 0, 96 * s, { outline: 0.09, shadow: 0.02 });
  else if (v === 'Skip') skipIcon(ctx, design, 0.42 * s);
  else if (v === 'Reverse') reverseIcon(ctx, design, 0.4 * s);
  else wildPip(ctx, design, s);
}

function centreMark(ctx, design, card, customText) {
  const v = card.fields.Value;
  const type = card.fields.Type;
  ctx.save();
  ctx.translate(OVAL.cx, OVAL.cy);
  if (type === 'Number') {
    bigText(ctx, design, v, 0, 0, 380);
    if (v === '6' || v === '9') {
      // Underline so 6 and 9 can't be confused when the card is upside down.
      ctx.beginPath();
      ctx.roundRect(-84, 192, 140, 26, 13);
      ctx.lineWidth = 22;
      ctx.strokeStyle = design.ink;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
  } else if (v === 'Skip') skipIcon(ctx, design, 1);
  else if (v === 'Reverse') reverseIcon(ctx, design, 1);
  else if (v === 'Draw Two') drawTwoIcon(ctx, design, 1.15);
  else if (v === 'Wild Draw Four') drawFourIcon(ctx, design, 1);
  else if (type === 'Custom Wild' && customText) customRule(ctx, design, customText);
  ctx.restore();
}

// House-rule text for the customizable wild, wrapped and shrunk to fit the blank oval.
function customRule(ctx, design, text) {
  const maxW = 280;
  for (let px = 58; px >= 24; px -= 2) {
    ctx.font = font(design, px);
    const lines = [];
    for (const para of text.split(/\n/)) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; } else line = test;
      }
      lines.push(line);
    }
    const lh = px * 1.12;
    if (lines.length * lh > 420 || lines.some((l) => ctx.measureText(l).width > maxW)) continue;
    ctx.fillStyle = design.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * lh - 70));
    return;
  }
}

function drawFace(ctx, design, card, customText) {
  const suit = suitOf(design, card);
  const rnd = seeded(card.id);
  const type = card.fields.Type;
  const isWhite = suit.name === 'White';

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(0, 0, ART.W, ART.H, ART.radius);
  ctx.fill();

  ctx.save();
  panelPath(ctx);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, ART.W, ART.H);
  g.addColorStop(0, suit.light);
  g.addColorStop(0.55, suit.base);
  g.addColorStop(1, suit.dark);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ART.W, ART.H);
  texture(ctx, rnd, isWhite || suit.name === 'Yellow');

  // Oval: lighter fill, or the four-colour split on a plain wild, or a blank on the custom wild.
  ovalPath(ctx);
  if (card.fields.Value === 'Wild') {
    wildQuarters(ctx, design, OVAL.cx, OVAL.cy, OVAL.rx, OVAL.ry, OVAL.rot);
  } else {
    ctx.fillStyle = type === 'Custom Wild' ? '#fbfbf9' : suit.oval;
    ctx.fill();
  }

  // Flames racing in from the bottom-left corner and licking down from the top-right.
  const streaks = suit.streaks;
  flames(ctx, rnd, { x: -60, y: ART.H + 40, ang: -0.78, spread: 460, count: 18, len: [320, 680], w: [44, 96], colors: streaks });
  flames(ctx, rnd, { x: ART.W + 50, y: -40, ang: Math.PI - 0.78, spread: 320, count: 11, len: [200, 420], w: [32, 66], colors: streaks });
  ctx.restore();

  ovalPath(ctx);
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  if (isWhite || type === 'Custom Wild') {
    ovalPath(ctx, 9);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.stroke();
  }

  centreMark(ctx, design, card, customText);

  ctx.save();
  ctx.translate(100, 112);
  cornerMark(ctx, design, card, 1);
  ctx.restore();
  ctx.save();
  ctx.translate(ART.W - 100, ART.H - 112);
  ctx.rotate(Math.PI);
  cornerMark(ctx, design, card, 1);
  ctx.restore();

  logo(ctx, design, ART.W / 2 + 20, ART.H - 168, 76);
}

function drawBack(ctx, design) {
  const rnd = seeded(design.id + '-back');
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(0, 0, ART.W, ART.H, ART.radius);
  ctx.fill();
  ctx.save();
  panelPath(ctx);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, ART.W, ART.H);
  g.addColorStop(0, '#2a2a2a');
  g.addColorStop(0.5, design.backFill);
  g.addColorStop(1, '#050505');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ART.W, ART.H);
  texture(ctx, rnd, false);
  flames(ctx, rnd, { x: ART.W + 60, y: -40, ang: Math.PI - 0.62, spread: 420, count: 16, len: [280, 640], w: [40, 86], colors: design.flame });
  flames(ctx, rnd, { x: -60, y: ART.H + 40, ang: -0.62, spread: 420, count: 16, len: [280, 640], w: [40, 86], colors: design.flame });
  ctx.restore();
  backMark(ctx, design);
}

// Card back centrepiece: bold slanted wordmark in a tilted oval, in the deck's colours.
function backMark(ctx, design) {
  const b = design.back;
  const ink = design.ink;
  ctx.save();
  ctx.translate(ART.W / 2, ART.H / 2);
  ctx.rotate(-0.38);
  const rx = 292;
  const ry = 178;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx + 22, ry + 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx + 10, ry + 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  const g = ctx.createLinearGradient(0, -ry, 0, ry);
  g.addColorStop(0, b.ovalLight);
  g.addColorStop(1, b.oval);
  ctx.fillStyle = g;
  ctx.fill();

  ctx.transform(1, 0, -0.16, 1, 0, 0);
  ctx.font = font(design, 205);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const y = 10;
  // Extruded depth, then a thick outline, then the gold face.
  for (let i = 14; i > 0; i -= 2) {
    ctx.lineWidth = 30;
    ctx.strokeStyle = ink;
    ctx.strokeText(b.text, i * 0.8, y + i);
    ctx.fillStyle = b.depth;
    ctx.fillText(b.text, i * 0.8, y + i);
  }
  ctx.lineWidth = 30;
  ctx.strokeStyle = ink;
  ctx.strokeText(b.text, 0, y);
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#fff';
  ctx.strokeText(b.text, 0, y);
  const f = ctx.createLinearGradient(0, y - 80, 0, y + 80);
  f.addColorStop(0, b.faceLight);
  f.addColorStop(1, b.face);
  ctx.fillStyle = f;
  ctx.fillText(b.text, 0, y);
  ctx.restore();
}

// ---- Public API used by app.js and deck.js ----

let fontsReady = null;
function loadFonts(design) {
  if (!fontsReady) fontsReady = new Map();
  const key = design.font + '|' + design.logo.font;
  if (!fontsReady.has(key)) {
    fontsReady.set(key, Promise.all([design.font, design.logo.font].map((f) => document.fonts.load(`80px "${f}"`).catch(() => {}))));
  }
  return fontsReady.get(key);
}

// card === null draws the design's card back.
async function renderCard(design, card, { scale = 1, customText = '' } = {}) {
  await loadFonts(design);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(ART.W * scale);
  canvas.height = Math.round(ART.H * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  if (card) drawFace(ctx, design, card, customText);
  else drawBack(ctx, design);
  return canvas;
}
