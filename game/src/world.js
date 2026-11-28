// The voxel world: its blocks, a seeded heightmap, ore that crystallises as the day ages,
// and saplings that grow into trees when time is spent. One typed array holds all of it.
import { TILES } from './textures.js';

export const SIZE = 64;
export const HEIGHT = 48;
export const SEA_LEVEL = 18;
export const CHUNK = 16;
export const CHUNKS = SIZE / CHUNK;

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WATER: 5,
  LOG: 6,
  LEAVES: 7,
  ORE: 8,
  PLANKS: 9,
  LIGHTSTONE: 10,
  BEDROCK: 11,
};

// Faces are ordered top, bottom, side for the mesher's tile lookup.
export const BLOCK_DEFS = {
  [BLOCK.GRASS]: { name: 'Grass', tiles: [TILES.grassTop, TILES.dirt, TILES.grassSide], drop: BLOCK.DIRT },
  [BLOCK.DIRT]: { name: 'Soil', tiles: [TILES.dirt, TILES.dirt, TILES.dirt], drop: BLOCK.DIRT },
  [BLOCK.STONE]: { name: 'Stone', tiles: [TILES.stone, TILES.stone, TILES.stone], drop: BLOCK.STONE },
  [BLOCK.SAND]: { name: 'Sand', tiles: [TILES.sand, TILES.sand, TILES.sand], drop: BLOCK.SAND },
  [BLOCK.WATER]: { name: 'Water', tiles: [TILES.water, TILES.water, TILES.water], drop: BLOCK.AIR, liquid: true },
  [BLOCK.LOG]: { name: 'Timber', tiles: [TILES.logTop, TILES.logTop, TILES.logSide], drop: BLOCK.LOG },
  [BLOCK.LEAVES]: { name: 'Leaves', tiles: [TILES.leaves, TILES.leaves, TILES.leaves], drop: BLOCK.LEAVES },
  [BLOCK.ORE]: { name: 'Sunstone', tiles: [TILES.ore, TILES.ore, TILES.ore], drop: BLOCK.ORE },
  [BLOCK.PLANKS]: { name: 'Planks', tiles: [TILES.planks, TILES.planks, TILES.planks], drop: BLOCK.PLANKS },
  [BLOCK.LIGHTSTONE]: { name: 'Lightstone', tiles: [TILES.lightstone, TILES.lightstone, TILES.lightstone], drop: BLOCK.LIGHTSTONE },
  [BLOCK.BEDROCK]: { name: 'Understone', tiles: [TILES.bedrock, TILES.bedrock, TILES.bedrock], drop: BLOCK.AIR, unbreakable: true },
};

export function isSolid(id) {
  return id !== BLOCK.AIR && id !== BLOCK.WATER;
}

export function isOpaque(id) {
  return id !== BLOCK.AIR && id !== BLOCK.WATER;
}

function mix32(a, b, seed) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function makeNoise(seed) {
  const valueAt = (x, z) => mix32(x & 0xffff, z & 0xffff, seed);
  const noise2 = (x, z) => {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const xf = smooth(x - xi);
    const zf = smooth(z - zi);
    const a = valueAt(xi, zi);
    const b = valueAt(xi + 1, zi);
    const c = valueAt(xi, zi + 1);
    const d = valueAt(xi + 1, zi + 1);
    return (a + (b - a) * xf) * (1 - zf) + (c + (d - c) * xf) * zf;
  };
  return (x, z, octaves = 4) => {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let freq = 1;
    for (let i = 0; i < octaves; i += 1) {
      sum += noise2(x * freq, z * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  };
}

export class World {
  constructor(seed = 7) {
    this.seed = seed >>> 0;
    this.data = new Uint8Array(SIZE * HEIGHT * SIZE);
    this.heightMap = new Int16Array(SIZE * SIZE);
    this.dirty = new Set();
    this.oreSites = [];
    this.saplings = [];
    this.treeBases = [];
    this.generate();
  }

  index(x, y, z) {
    return (y * SIZE + z) * SIZE + x;
  }

  inside(x, y, z) {
    return x >= 0 && x < SIZE && z >= 0 && z < SIZE && y >= 0 && y < HEIGHT;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return y < 0 ? BLOCK.BEDROCK : BLOCK.AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
    this.markDirty(x, z);
    if (id !== BLOCK.AIR && y > this.heightMap[x + z * SIZE]) this.heightMap[x + z * SIZE] = y;
  }

  markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    this.dirty.add(cx + cz * CHUNKS);
  }

  surfaceY(x, z) {
    if (x < 0 || x >= SIZE || z < 0 || z >= SIZE) return SEA_LEVEL;
    return this.heightMap[x + z * SIZE];
  }

  generate() {
    const noise = makeNoise(this.seed);
    const detail = makeNoise(this.seed + 91);
    for (let z = 0; z < SIZE; z += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const broad = noise(x / 30, z / 30, 4);
        const ridge = detail(x / 9, z / 9, 3);
        let h = Math.round(9 + broad * 19 + ridge * 7);
        h = Math.max(5, Math.min(HEIGHT - 12, h));
        this.heightMap[x + z * SIZE] = h;
        for (let y = 0; y <= h; y += 1) {
          let id = BLOCK.STONE;
          if (y === 0) id = BLOCK.BEDROCK;
          else if (y === h) id = h <= SEA_LEVEL + 1 ? BLOCK.SAND : BLOCK.GRASS;
          else if (y >= h - 2) id = h <= SEA_LEVEL + 1 ? BLOCK.SAND : BLOCK.DIRT;
          this.data[this.index(x, y, z)] = id;
        }
        for (let y = h + 1; y <= SEA_LEVEL; y += 1) {
          this.data[this.index(x, y, z)] = BLOCK.WATER;
        }
      }
    }
    this.plantTrees();
    this.planOre();
    this.plantSaplings();
  }

  plantTrees() {
    const random = mulberry32(this.seed + 313);
    for (let i = 0; i < 26; i += 1) {
      const x = 4 + Math.floor(random() * (SIZE - 8));
      const z = 4 + Math.floor(random() * (SIZE - 8));
      const y = this.surfaceY(x, z);
      if (this.get(x, y, z) !== BLOCK.GRASS) continue;
      if (this.treeBases.some((tree) => Math.abs(tree.x - x) + Math.abs(tree.z - z) < 5)) continue;
      this.growTree(x, y + 1, z, 3 + Math.floor(random() * 3), random);
      this.treeBases.push({ x, y, z });
    }
  }

  growTree(x, y, z, trunk, random) {
    for (let i = 0; i < trunk; i += 1) {
      if (this.get(x, y + i, z) === BLOCK.AIR) this.set(x, y + i, z, BLOCK.LOG);
    }
    const top = y + trunk;
    for (let dy = -1; dy <= 2; dy += 1) {
      const radius = dy <= 0 ? 2 : dy === 1 ? 1 : 0;
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          if (Math.abs(dx) === radius && Math.abs(dz) === radius) continue;
          if (dy === 2 && Math.abs(dx) + Math.abs(dz) > 1) continue;
          const bx = x + dx;
          const by = top + dy;
          const bz = z + dz;
          if (this.get(bx, by, bz) === BLOCK.AIR && by < HEIGHT - 1) this.set(bx, by, bz, BLOCK.LEAVES);
        }
      }
    }
    if (this.get(x, top + 1, z) === BLOCK.AIR) this.set(x, top + 1, z, BLOCK.LEAVES);
  }

  planOre() {
    const random = mulberry32(this.seed + 727);
    const sites = [];
    for (let tries = 0; tries < 1100 && sites.length < 90; tries += 1) {
      const x = 2 + Math.floor(random() * (SIZE - 4));
      const z = 2 + Math.floor(random() * (SIZE - 4));
      const surface = this.surfaceY(x, z);
      if (surface <= SEA_LEVEL + 1) continue;
      if (this.get(x, surface, z) !== BLOCK.GRASS) continue;
      const depth = 2 + Math.floor(random() * 5);
      const y = surface - depth;
      if (this.get(x, y, z) !== BLOCK.STONE) continue;
      if (sites.some((site) => Math.abs(site.x - x) + Math.abs(site.y - y) + Math.abs(site.z - z) < 3)) continue;
      sites.push({ x, y, z, at: 0 });
    }
    // Crystallisation happens at set times of day: mining fast is how you make more appear,
    // but every block you break drags the sun down with it.
    sites.forEach((site, i) => {
      site.at = i < 20 ? 0 : 500 + Math.floor((i - 20) * 9.5);
      this.oreSites.push(site);
      if (site.at === 0) this.data[this.index(site.x, site.y, site.z)] = BLOCK.ORE;
    });
  }

  plantSaplings() {
    const random = mulberry32(this.seed + 1201);
    let attempts = 0;
    while (this.saplings.length < 16 && attempts < 500) {
      attempts += 1;
      const x = 3 + Math.floor(random() * (SIZE - 6));
      const z = 3 + Math.floor(random() * (SIZE - 6));
      const y = this.surfaceY(x, z);
      if (this.get(x, y, z) !== BLOCK.GRASS) continue;
      if (this.get(x, y + 1, z) !== BLOCK.AIR) continue;
      if (this.saplings.some((s) => Math.abs(s.x - x) + Math.abs(s.z - z) < 6)) continue;
      this.set(x, y + 1, z, BLOCK.LOG);
      this.saplings.push({
        x,
        y: y + 1,
        z,
        stage: 0,
        stages: 3 + Math.floor(random() * 3),
        nextAt: 515 + Math.floor(random() * 430),
        span: 90 + Math.floor(random() * 70),
      });
    }
  }

  // Time passing is not decoration: ore surfaces and saplings climb a stage.
  applyTime(minutes) {
    let changed = false;
    let crystallised = 0;
    let grew = 0;
    for (const site of this.oreSites) {
      if (!site.revealed && minutes >= site.at) {
        site.revealed = true;
        if (this.get(site.x, site.y, site.z) === BLOCK.STONE) {
          this.set(site.x, site.y, site.z, BLOCK.ORE);
          changed = true;
          crystallised += 1;
        }
      }
    }
    for (const sapling of this.saplings) {
      while (sapling.stage < sapling.stages && minutes >= sapling.nextAt + sapling.stage * sapling.span) {
        sapling.stage += 1;
        const y = sapling.y + sapling.stage;
        if (this.get(sapling.x, y, sapling.z) === BLOCK.AIR) {
          this.set(sapling.x, y, sapling.z, BLOCK.LOG);
          changed = true;
          grew += 1;
        }
        if (sapling.stage === sapling.stages) {
          for (let dx = -1; dx <= 1; dx += 1) {
            for (let dz = -1; dz <= 1; dz += 1) {
              if (dx === 0 && dz === 0) continue;
              const by = y + (Math.abs(dx) + Math.abs(dz) > 1 ? 0 : 1);
              if (this.get(sapling.x + dx, by, sapling.z + dz) === BLOCK.AIR) {
                this.set(sapling.x + dx, by, sapling.z + dz, BLOCK.LEAVES);
                changed = true;
              }
            }
          }
        }
      }
    }
    return { changed, crystallised, grew };
  }

  discoverTop(x, z) {
    for (let y = HEIGHT - 1; y >= 0; y -= 1) {
      if (isSolid(this.get(x, y, z))) return y;
    }
    return 0;
  }

  findSpawn() {
    const cx = SIZE / 2;
    const cz = SIZE / 2;
    for (let r = 0; r < 24; r += 1) {
      for (let a = 0; a < 12; a += 1) {
        const x = Math.floor(cx + Math.cos((a / 12) * Math.PI * 2) * r);
        const z = Math.floor(cz + Math.sin((a / 12) * Math.PI * 2) * r);
        if (x < 1 || z < 1 || x > SIZE - 2 || z > SIZE - 2) continue;
        const y = this.surfaceY(x, z);
        if (this.get(x, y, z) === BLOCK.GRASS && y > SEA_LEVEL + 2) {
          return { x: x + 0.5, y: y + 1.9, z: z + 0.5 };
        }
      }
    }
    return { x: cx + 0.5, y: this.surfaceY(cx, cz) + 2, z: cz + 0.5 };
  }
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
