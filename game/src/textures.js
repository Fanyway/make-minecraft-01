// Every texture in Sunspend is painted here, pixel by pixel, on a canvas at load time.
// Nothing is downloaded and nothing is copied: four columns of tiles, 32 pixels each.
export const TILE = 32;
export const ATLAS_COLS = 4;

export const TILES = {
  grassTop: 0,
  grassSide: 1,
  dirt: 2,
  stone: 3,
  sand: 4,
  logSide: 5,
  logTop: 6,
  leaves: 7,
  ore: 8,
  planks: 9,
  water: 10,
  lightstone: 11,
  bedrock: 12,
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tileRect(index) {
  return { x: (index % ATLAS_COLS) * TILE, y: Math.floor(index / ATLAS_COLS) * TILE };
}

function fill(ctx, index, color) {
  const { x, y } = tileRect(index);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, TILE, TILE);
}

function speckle(ctx, index, random, colors, count, min, max) {
  const { x, y } = tileRect(index);
  for (let i = 0; i < count; i += 1) {
    const w = min + Math.floor(random() * (max - min + 1));
    const h = min + Math.floor(random() * (max - min + 1));
    ctx.fillStyle = colors[Math.floor(random() * colors.length)];
    ctx.fillRect(x + Math.floor(random() * (TILE - w)), y + Math.floor(random() * (TILE - h)), w, h);
  }
}

function drawGrassTop(ctx, index) {
  fill(ctx, index, '#6a9a43');
  const random = rng(11);
  speckle(ctx, index, random, ['#5d8b3a', '#78aa4e', '#628f3e', '#83b357', '#557f34'], 220, 1, 3);
}

function drawGrassSide(ctx, index) {
  fill(ctx, index, '#7b5a3b');
  const random = rng(23);
  speckle(ctx, index, random, ['#6d4e33', '#896644', '#65482f'], 140, 1, 3);
  const { x, y } = tileRect(index);
  // A ragged grass lip hanging over the soil, drawn as columns of different heights.
  for (let px = 0; px < TILE; px += 1) {
    const depth = 6 + Math.floor(random() * 6);
    ctx.fillStyle = random() > 0.5 ? '#6a9a43' : '#5d8b3a';
    ctx.fillRect(x + px, y, 1, depth);
    if (random() > 0.6) {
      ctx.fillStyle = '#78aa4e';
      ctx.fillRect(x + px, y + depth, 1, 1);
    }
  }
}

function drawDirt(ctx, index) {
  fill(ctx, index, '#7d5b3c');
  const random = rng(31);
  speckle(ctx, index, random, ['#6c4d32', '#8c6847', '#5f422b', '#96714f'], 180, 1, 3);
}

function drawStone(ctx, index) {
  fill(ctx, index, '#8b8b92');
  const random = rng(47);
  speckle(ctx, index, random, ['#818188', '#96969d', '#77777e', '#9f9fa6'], 240, 1, 4);
  const { x, y } = tileRect(index);
  // A couple of quiet fractures so stone reads as rock up close.
  ctx.strokeStyle = 'rgba(80,80,88,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 4, y + 8);
  ctx.lineTo(x + 13, y + 13);
  ctx.lineTo(x + 11, y + 23);
  ctx.moveTo(x + 26, y + 4);
  ctx.lineTo(x + 21, y + 15);
  ctx.stroke();
}

function drawSand(ctx, index) {
  fill(ctx, index, '#d9c58c');
  const random = rng(53);
  speckle(ctx, index, random, ['#cfbb81', '#e4d299', '#c6b177', '#efe0b0'], 260, 1, 2);
}

function drawLogSide(ctx, index) {
  fill(ctx, index, '#6d4c2f');
  const random = rng(61);
  const { x, y } = tileRect(index);
  for (let px = 0; px < TILE; px += 2) {
    ctx.fillStyle = random() > 0.55 ? '#5b3e26' : '#7b5736';
    ctx.fillRect(x + px, y, 1 + Math.floor(random() * 2), TILE);
  }
  ctx.fillStyle = 'rgba(43,27,15,0.5)';
  ctx.fillRect(x + 9, y, 1, TILE);
  ctx.fillRect(x + 22, y, 1, TILE);
}

function drawLogTop(ctx, index) {
  fill(ctx, index, '#9a7548');
  const random = rng(67);
  const { x, y } = tileRect(index);
  const cx = x + TILE / 2;
  const cy = y + TILE / 2;
  for (let ring = 12; ring > 0; ring -= 2) {
    ctx.strokeStyle = ring % 4 === 0 ? '#6d4c2f' : '#84603a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, ring, ring * 0.86, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  speckle(ctx, index, random, ['#8a643c', '#a37c4d'], 30, 1, 2);
}

function drawLeaves(ctx, index) {
  fill(ctx, index, '#4c7133');
  const random = rng(71);
  speckle(ctx, index, random, ['#3f6129', '#587f3b', '#44682d', '#638c45', '#355223'], 300, 1, 3);
  const { x, y } = tileRect(index);
  ctx.fillStyle = 'rgba(20,38,12,0.35)';
  for (let i = 0; i < 14; i += 1) {
    ctx.fillRect(x + Math.floor(random() * TILE), y + Math.floor(random() * TILE), 2, 2);
  }
}

function drawOre(ctx, index) {
  drawStone(ctx, index);
  const random = rng(83);
  const { x, y } = tileRect(index);
  // Amber crystal shards, the one thing in the ground that catches the light.
  for (let i = 0; i < 14; i += 1) {
    const cx = x + 3 + Math.floor(random() * 26);
    const cy = y + 3 + Math.floor(random() * 26);
    const r = 3 + Math.floor(random() * 4);
    ctx.fillStyle = '#b8611a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6bd4f';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 1);
    ctx.lineTo(cx + r - 1, cy);
    ctx.lineTo(cx, cy + r - 1);
    ctx.lineTo(cx - r + 1, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(cx - 1, cy - 2, 2, 2);
  }
  ctx.fillStyle = 'rgba(255,214,130,0.22)';
  ctx.fillRect(x, y, TILE, 2);
}

function drawPlanks(ctx, index) {
  fill(ctx, index, '#a87a48');
  const random = rng(89);
  const { x, y } = tileRect(index);
  for (let row = 0; row < 4; row += 1) {
    const py = y + row * 8;
    ctx.fillStyle = row % 2 === 0 ? '#b0824e' : '#9d7041';
    ctx.fillRect(x, py, TILE, 8);
    ctx.fillStyle = '#6f4c2a';
    ctx.fillRect(x, py + 7, TILE, 1);
    ctx.fillRect(x + (row * 11) % TILE, py, 1, 8);
  }
  speckle(ctx, index, random, ['rgba(90,60,34,0.4)', 'rgba(196,150,96,0.35)'], 40, 1, 3);
}

function drawWater(ctx, index) {
  fill(ctx, index, '#3d78b4');
  const random = rng(97);
  const { x, y } = tileRect(index);
  for (let i = 0; i < 12; i += 1) {
    const wy = y + Math.floor(random() * TILE);
    const wx = x + Math.floor(random() * TILE);
    ctx.fillStyle = random() > 0.5 ? 'rgba(120,177,222,0.45)' : 'rgba(49,98,148,0.45)';
    ctx.fillRect(wx, wy, 4 + Math.floor(random() * 5), 1);
  }
}

function drawLightstone(ctx, index) {
  fill(ctx, index, '#ffce6d');
  const random = rng(101);
  const { x, y } = tileRect(index);
  for (let i = 0; i < 16; i += 1) {
    const cx = x + Math.floor(random() * TILE);
    const cy = y + Math.floor(random() * TILE);
    ctx.fillStyle = random() > 0.5 ? '#ffb340' : '#ffe8a8';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx + 4, cy);
    ctx.lineTo(cx, cy + 4);
    ctx.lineTo(cx - 4, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#fff8da';
  ctx.fillRect(x + 6, y + 7, 3, 3);
  ctx.fillRect(x + 22, y + 19, 2, 2);
}

function drawBedrock(ctx, index) {
  fill(ctx, index, '#484850');
  const random = rng(107);
  speckle(ctx, index, random, ['#3a3a40', '#55555e', '#303036', '#63636c'], 160, 2, 5);
}

const PAINTERS = {
  [TILES.grassTop]: drawGrassTop,
  [TILES.grassSide]: drawGrassSide,
  [TILES.dirt]: drawDirt,
  [TILES.stone]: drawStone,
  [TILES.sand]: drawSand,
  [TILES.logSide]: drawLogSide,
  [TILES.logTop]: drawLogTop,
  [TILES.leaves]: drawLeaves,
  [TILES.ore]: drawOre,
  [TILES.planks]: drawPlanks,
  [TILES.water]: drawWater,
  [TILES.lightstone]: drawLightstone,
  [TILES.bedrock]: drawBedrock,
};

export function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = TILE * ATLAS_COLS;
  canvas.height = TILE * ATLAS_COLS;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (const [index, painter] of Object.entries(PAINTERS)) painter(ctx, Number(index));

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return { texture, canvas };
}

// A soft additive halo for ore glints and other warm lights.
export function makeGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,238,190,0.95)');
  gradient.addColorStop(0.32, 'rgba(255,193,96,0.5)');
  gradient.addColorStop(0.7, 'rgba(232,131,58,0.14)');
  gradient.addColorStop(1, 'rgba(232,131,58,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// UV rectangle for one tile, inset half a pixel so nearest sampling never bleeds.
export function tileUV(index) {
  const col = index % ATLAS_COLS;
  const row = Math.floor(index / ATLAS_COLS);
  const size = 1 / ATLAS_COLS;
  const inset = 0.5 / (TILE * ATLAS_COLS);
  return {
    u0: col * size + inset,
    v0: 1 - (row + 1) * size + inset,
    u1: (col + 1) * size - inset,
    v1: 1 - row * size - inset,
  };
}
