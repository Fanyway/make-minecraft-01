// Sunspend: a first-person voxel sandbox where every broken block is paid for in daylight.
// This file owns the game state and the loop; world, player, sky, HUD and input live beside it.
import { World, BLOCK, BLOCK_DEFS, CHUNKS } from './world.js';
import { buildChunk, makeMaterials } from './mesher.js';
import { buildAtlas, makeGlowTexture } from './textures.js';
import { Sky } from './sky.js';
import { Player } from './player.js';
import { Controls } from './controls.js';
import { UI, GOAL, NIGHTFALL } from './ui.js';
import { Sfx } from './sfx.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 7);
const shotMode = params.get('shot');
const MINUTES_PER_BLOCK = 7;
const PASSIVE_MINUTES_PER_SECOND = 0.4;

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 1200);
const sky = new Sky(scene);
const sfx = new Sfx();

const { texture, canvas: atlasCanvas } = buildAtlas();
const materials = makeMaterials(texture);
const solidGroup = new THREE.Group();
const waterGroup = new THREE.Group();
const glintGroup = new THREE.Group();
const lightGroup = new THREE.Group();
scene.add(solidGroup, waterGroup, glintGroup, lightGroup);

const SLOTS = [
  { id: BLOCK.LIGHTSTONE, name: 'Lightstone' },
  { id: BLOCK.STONE, name: 'Stone' },
  { id: BLOCK.DIRT, name: 'Soil' },
  { id: BLOCK.SAND, name: 'Sand' },
  { id: BLOCK.LOG, name: 'Timber' },
  { id: BLOCK.LEAVES, name: 'Leaves' },
];

const HARDNESS = {
  [BLOCK.GRASS]: 0.34,
  [BLOCK.DIRT]: 0.28,
  [BLOCK.STONE]: 0.62,
  [BLOCK.SAND]: 0.26,
  [BLOCK.LOG]: 0.46,
  [BLOCK.LEAVES]: 0.2,
  [BLOCK.ORE]: 0.85,
  [BLOCK.LIGHTSTONE]: 0.5,
};

const PARTICLE_COLORS = {
  [BLOCK.GRASS]: '#6a9a43',
  [BLOCK.DIRT]: '#7d5b3c',
  [BLOCK.STONE]: '#8b8b92',
  [BLOCK.SAND]: '#d9c58c',
  [BLOCK.LOG]: '#6d4c2f',
  [BLOCK.LEAVES]: '#4c7133',
  [BLOCK.ORE]: '#f3b94b',
  [BLOCK.LIGHTSTONE]: '#ffce6d',
};

const state = {
  mode: 'title',
  hours: 8,
  mined: 0,
  sunstone: 0,
  placed: 0,
  selected: 0,
  mineProgress: 0,
  mineKey: '',
  target: null,
  shake: 0,
  duskWarned: false,
  lightstones: [],
};

const counts = {
  [BLOCK.STONE]: 0,
  [BLOCK.DIRT]: 0,
  [BLOCK.SAND]: 0,
  [BLOCK.LOG]: 0,
  [BLOCK.LEAVES]: 0,
};

let world;
let chunkMeshes = new Map();
let frozenParticles = false;

const player = new Player(null, camera);
const ui = new UI(atlasCanvas, SLOTS, {
  onSlot: (index) => selectSlot(index),
});

const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
  new THREE.LineBasicMaterial({ color: '#fff3c9', transparent: true, opacity: 0.85 }),
);
highlight.visible = false;
scene.add(highlight);

const particleGeometry = new THREE.BoxGeometry(0.16, 0.16, 0.16);
const particleMaterials = new Map();
const particles = [];

const glowTexture = makeGlowTexture();
const glintMaterial = new THREE.SpriteMaterial({
  map: glowTexture,
  color: '#ffd27a',
  transparent: true,
  opacity: 0.75,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const glints = [];

function particleMaterial(id) {
  if (!particleMaterials.has(id)) {
    particleMaterials.set(id, new THREE.MeshLambertMaterial({ color: PARTICLE_COLORS[id] ?? '#ffffff' }));
  }
  return particleMaterials.get(id);
}

function burst(x, y, z, id) {
  for (let i = 0; i < 7; i += 1) {
    const mesh = new THREE.Mesh(particleGeometry, particleMaterial(id));
    mesh.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
    const velocity = new THREE.Vector3((Math.random() - 0.5) * 3.4, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 3.4);
    scene.add(mesh);
    particles.push({ mesh, velocity, life: 0.75 });
  }
}

function rebuildChunk(cx, cz) {
  const key = cx + cz * CHUNKS;
  const old = chunkMeshes.get(key);
  if (old) {
    solidGroup.remove(old.solid);
    waterGroup.remove(old.water);
    old.solid.geometry.dispose();
    old.water.geometry.dispose();
  }
  const { solid, water } = buildChunk(world, cx, cz);
  const solidMesh = new THREE.Mesh(solid, materials.opaque);
  const waterMesh = new THREE.Mesh(water, materials.water);
  solidGroup.add(solidMesh);
  waterGroup.add(waterMesh);
  chunkMeshes.set(key, { solid: solidMesh, water: waterMesh });
}

function flushDirty() {
  for (const key of Array.from(world.dirty)) {
    world.dirty.delete(key);
    rebuildChunk(key % CHUNKS, Math.floor(key / CHUNKS));
  }
}

function rebuildGlints() {
  for (const sprite of glints) glintGroup.remove(sprite);
  glints.length = 0;
  for (const site of world.oreSites) {
    if (world.get(site.x, site.y, site.z) !== BLOCK.ORE) continue;
    const sprite = new THREE.Sprite(glintMaterial);
    sprite.position.set(site.x + 0.5, site.y + 0.5, site.z + 0.5);
    sprite.scale.set(1.5, 1.5, 1);
    glintGroup.add(sprite);
    glints.push(sprite);
  }
}

function rebuildLights() {
  lightGroup.clear();
  state.lightstones.slice(0, 8).forEach((spot) => {
    const light = new THREE.PointLight('#ffb85e', 3.4, 8, 2);
    light.position.set(spot.x + 0.5, spot.y + 0.6, spot.z + 0.5);
    lightGroup.add(light);
  });
}

function newGame() {
  solidGroup.clear();
  waterGroup.clear();
  chunkMeshes = new Map();
  world = new World(seed);
  for (let cz = 0; cz < CHUNKS; cz += 1) {
    for (let cx = 0; cx < CHUNKS; cx += 1) rebuildChunk(cx, cz);
  }
  player.world = world;
  state.hours = 8;
  state.mined = 0;
  state.sunstone = 0;
  state.placed = 0;
  state.selected = 0;
  state.mineProgress = 0;
  state.mineKey = '';
  state.shake = 0;
  state.duskWarned = false;
  state.lightstones = [];
  Object.keys(counts).forEach((key) => {
    counts[key] = 0;
  });
  player.spawnAt(world.findSpawn(), Math.PI * 0.15);
  rebuildGlints();
  rebuildLights();
  ui.setInventory(SLOTS, counts, state.selected, state.sunstone);
  ui.setTime(state.hours, state.mined, state.sunstone, state.placed);
  sky.update(state.hours, camera.position);
}

function selectSlot(index) {
  if (index < 0 || index >= SLOTS.length) return;
  state.selected = index;
  ui.setInventory(SLOTS, counts, state.selected, state.sunstone);
}

function addTime(minutes) {
  if (state.mode !== 'play') return;
  state.hours += minutes / 60;
  const events = world.applyTime(state.hours * 60);
  if (events.crystallised > 0) {
    rebuildGlints();
    ui.toast(`${events.crystallised} sunstone crystallised in the stone`);
  } else if (events.grew > 0) {
    ui.toast('a sapling puts on new wood');
  }
  if (state.hours >= NIGHTFALL) finish(false);
  else if (state.hours >= 18 && !state.duskWarned) {
    state.duskWarned = true;
    sfx.duskHorn();
    ui.toast('the light is going — sunset', 3200);
  }
}

function finish(win) {
  if (state.mode === 'end') return;
  state.mode = 'end';
  controls.releaseLock();
  controls.mineHeld = false;
  if (win) sfx.fanfare();
  else sfx.night();
  ui.showEnd(win, {
    mined: state.mined,
    sunstone: state.sunstone,
    placed: state.placed,
    hours: state.hours,
  });
}

function breakTarget() {
  const hit = state.target;
  if (!hit || state.mode !== 'play') return false;
  const def = BLOCK_DEFS[hit.id];
  if (def.unbreakable) return false;
  world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
  burst(hit.x, hit.y, hit.z, hit.id);
  sfx.crack(hit.id);
  state.mined += 1;
  state.shake = 0.055;
  ui.spendCost();
  if (hit.id === BLOCK.ORE) {
    state.sunstone += 1;
    sfx.ore();
    rebuildGlints();
    ui.toast('+1 sunstone');
  } else if (hit.id === BLOCK.LIGHTSTONE) {
    state.sunstone += 1;
    state.placed = Math.max(0, state.placed - 1);
    state.lightstones = state.lightstones.filter((spot) => !(spot.x === hit.x && spot.y === hit.y && spot.z === hit.z));
    rebuildLights();
  } else if (def.drop !== BLOCK.AIR) {
    counts[def.drop] = (counts[def.drop] ?? 0) + 1;
  }
  addTime(MINUTES_PER_BLOCK);
  ui.setInventory(SLOTS, counts, state.selected, state.sunstone);
  return true;
}

function placeSelected() {
  if (state.mode !== 'play' && state.mode !== 'shot') return;
  const hit = state.target;
  if (!hit) return;
  const slot = SLOTS[state.selected];
  if (slot.id === BLOCK.LIGHTSTONE && state.sunstone <= 0) {
    ui.toast('no sunstone — dig the amber ore');
    return;
  }
  const available = slot.id === BLOCK.LIGHTSTONE ? state.sunstone : counts[slot.id];
  if (!available || available <= 0) {
    ui.toast(`no ${slot.name.toLowerCase()} — mine some first`);
    return;
  }
  const bx = hit.x + hit.normal[0];
  const by = hit.y + hit.normal[1];
  const bz = hit.z + hit.normal[2];
  if (!world.inside(bx, by, bz)) return;
  const current = world.get(bx, by, bz);
  if (current !== BLOCK.AIR && current !== BLOCK.WATER) return;
  if (player.overlapsBlock(bx, by, bz)) return;
  world.set(bx, by, bz, slot.id);
  sfx.place();
  state.shake = 0.02;
  if (slot.id === BLOCK.LIGHTSTONE) {
    state.sunstone -= 1;
    state.placed += 1;
    state.lightstones.push({ x: bx, y: by, z: bz });
    rebuildLights();
  } else {
    counts[slot.id] -= 1;
  }
  ui.setInventory(SLOTS, counts, state.selected, state.sunstone);
  if (state.placed >= GOAL) finish(true);
}

function pause() {
  if (state.mode !== 'play') return;
  state.mode = 'paused';
  controls.mineHeld = false;
  controls.releaseLock();
  ui.showScreen('pause');
}

function resume() {
  if (state.mode !== 'paused') return;
  state.mode = 'play';
  ui.showScreen(null);
  if (!controls.touchMode) controls.requestLock();
}

function begin() {
  sfx.ensure();
  if (state.mode === 'paused') return resume();
  state.mode = 'play';
  ui.showScreen(null);
  if (!controls.touchMode) controls.requestLock();
}

const controls = new Controls(canvas, {
  onSlot: (index) => selectSlot(index),
  onSlotStep: (step) => selectSlot((state.selected + step + SLOTS.length) % SLOTS.length),
  onPlace: () => placeSelected(),
  onEscape: () => {
    if (state.mode === 'play') pause();
    else if (state.mode === 'paused') resume();
  },
  onRestart: () => {
    if (state.mode === 'play' || state.mode === 'paused' || state.mode === 'end') {
      newGame();
      begin();
    }
  },
  onLockChange: (locked) => {
    if (!locked && state.mode === 'play' && !controls.touchMode) pause();
  },
});

ui.showScreen('title');
ui.setSelected(0);

document.getElementById('start')?.addEventListener('click', begin);
document.getElementById('resume')?.addEventListener('click', resume);
document.getElementById('restart-pause')?.addEventListener('click', () => {
  newGame();
  begin();
});
document.getElementById('restart-end')?.addEventListener('click', () => {
  newGame();
  begin();
});

function updateMining(dt) {
  const hit = player.raycast(6);
  state.target = hit;
  if (hit) {
    highlight.visible = true;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    const def = BLOCK_DEFS[hit.id];
    ui.setTarget(`${def.name}  ·  +${MINUTES_PER_BLOCK} min`);
    const key = `${hit.x},${hit.y},${hit.z}`;
    if (controls.mineHeld && !def.unbreakable && state.mode === 'play') {
      if (state.mineKey !== key) {
        state.mineKey = key;
        state.mineProgress = 0;
      }
      state.mineProgress += dt / (HARDNESS[hit.id] ?? 0.6);
      if (state.mineProgress >= 1) {
        state.mineProgress = 0;
        state.mineKey = '';
        breakTarget();
        state.target = player.raycast(6);
      } else if (Math.random() < dt * 6) {
        sfx.dig(hit.id);
      }
    } else {
      state.mineProgress = 0;
      state.mineKey = '';
    }
    ui.setMining(state.mineProgress, controls.mineHeld);
  } else {
    highlight.visible = false;
    state.mineProgress = 0;
    state.mineKey = '';
    ui.setTarget('');
    ui.setMining(0, false);
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const particle = particles[i];
    particle.life -= dt;
    particle.velocity.y -= 14 * dt;
    particle.mesh.position.addScaledVector(particle.velocity, dt);
    const scale = Math.max(0.05, particle.life / 0.75);
    particle.mesh.scale.setScalar(scale);
    if (particle.life <= 0) {
      scene.remove(particle.mesh);
      particles.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- screenshot scenes

function faceAngles(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  return {
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
  };
}

function findVista() {
  let best = { x: 32, z: 32, h: 0 };
  for (let z = 10; z < 55; z += 1) {
    for (let x = 10; x < 55; x += 1) {
      const h = world.surfaceY(x, z);
      if (h > best.h) best = { x, z, h };
    }
  }
  return best;
}

// Prefer a high, level, grassy clearing: the beacon should stand against sky, not a hollow.
function findOpenFlat() {
  let best = null;
  for (let z = 6; z < 57; z += 1) {
    for (let x = 6; x < 57; x += 1) {
      const y = world.surfaceY(x, z);
      if (y <= 20 || world.get(x, y, z) !== BLOCK.GRASS) continue;
      let flat = true;
      for (let dx = -2; dx <= 2 && flat; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          if (Math.abs(world.surfaceY(x + dx, z + dz) - y) > 1) flat = false;
        }
      }
      if (!flat) continue;
      if (!best || y > best.y) best = { x, y, z };
    }
  }
  return best ?? { x: 32, y: world.surfaceY(32, 32), z: 32 };
}

function stageTerrain() {
  const spot = findVista();
  state.hours = 10.7;
  state.mined = 14;
  state.sunstone = 1;
  state.placed = 0;
  counts[BLOCK.STONE] = 6;
  counts[BLOCK.DIRT] = 9;
  counts[BLOCK.LOG] = 4;
  player.spawnAt({ x: spot.x + 0.5, y: spot.h + 1.9, z: spot.z + 0.5 }, 0);
  const target = { x: 32, y: spot.h, z: 32 };
  const angles = faceAngles(player.camera.position, target);
  player.yaw = angles.yaw;
  player.pitch = -0.16;
  player.syncCamera();
  world.applyTime(state.hours * 60);
  flushDirty();
  rebuildGlints();
}

function stageMining() {
  let ore = null;
  for (const site of world.oreSites) {
    if (world.get(site.x, site.y, site.z) !== BLOCK.ORE) continue;
    if (world.surfaceY(site.x, site.z) - site.y > 4) continue;
    ore = site;
    break;
  }
  if (!ore) ore = world.oreSites[0];
  state.hours = 16.3;
  state.mined = 26;
  state.sunstone = 1;
  state.placed = 0;
  // Cut an open quarry down to the ore, so the amber sits in a readable pit.
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dz = -2; dz <= 2; dz += 1) {
      const colTop = world.surfaceY(ore.x + dx, ore.z + dz);
      for (let y = ore.y; y <= colTop + 1; y += 1) world.set(ore.x + dx, y, ore.z + dz, BLOCK.AIR);
    }
  }
  world.set(ore.x, ore.y, ore.z, BLOCK.ORE);
  world.set(ore.x + 1, ore.y, ore.z, BLOCK.ORE);
  world.set(ore.x - 1, ore.y, ore.z, BLOCK.ORE);
  world.set(ore.x, ore.y, ore.z - 1, BLOCK.ORE);
  const px = ore.x + 3.1;
  const pz = ore.z + 3.1;
  const ground = Math.max(world.surfaceY(Math.floor(px), Math.floor(pz)), ore.y + 1);
  player.pos.set(px, ground + 1, pz);
  player.vel.set(0, 0, 0);
  player.syncCamera();
  const angles = faceAngles(player.camera.position, { x: ore.x + 0.5, y: ore.y + 0.6, z: ore.z + 0.5 });
  player.yaw = angles.yaw;
  player.pitch = Math.min(-0.42, angles.pitch);
  player.syncCamera();
  world.applyTime(state.hours * 60);
  flushDirty();
  state.target = { x: ore.x, y: ore.y, z: ore.z, id: BLOCK.ORE, normal: [0, 1, 0] };
  highlight.visible = true;
  highlight.position.set(ore.x + 0.5, ore.y + 0.5, ore.z + 0.5);
  ui.setTarget(`Sunstone  ·  +${MINUTES_PER_BLOCK} min`);
  ui.setMining(0.58, true);
  ui.spendCost();
  burst(ore.x, ore.y, ore.z, BLOCK.ORE);
  frozenParticles = true;
}

function stageDusk() {
  const spot = findOpenFlat();
  const base = spot.y + 1;
  // A half-finished beacon: a stone footing, four lightstones, and a timber frame.
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dz = -1; dz <= 1; dz += 1) {
      world.set(spot.x + dx, spot.y, spot.z + dz, BLOCK.STONE);
      world.set(spot.x + dx, base, spot.z + dz, BLOCK.AIR);
    }
  }
  world.set(spot.x, base, spot.z, BLOCK.LIGHTSTONE);
  world.set(spot.x + 1, base, spot.z, BLOCK.LIGHTSTONE);
  world.set(spot.x, base, spot.z + 1, BLOCK.LIGHTSTONE);
  world.set(spot.x, base + 1, spot.z, BLOCK.LIGHTSTONE);
  world.set(spot.x + 2, spot.y + 1, spot.z - 1, BLOCK.PLANKS);
  world.set(spot.x + 2, spot.y + 2, spot.z - 1, BLOCK.PLANKS);
  world.set(spot.x - 1, base + 1, spot.z - 1, BLOCK.PLANKS);
  world.set(spot.x - 1, base + 2, spot.z - 1, BLOCK.PLANKS);
  state.hours = 17.82;
  state.mined = 47;
  state.sunstone = 5;
  state.placed = 4;
  state.lightstones = [
    { x: spot.x, y: base, z: spot.z },
    { x: spot.x + 1, y: base, z: spot.z },
    { x: spot.x, y: base, z: spot.z + 1 },
    { x: spot.x, y: base + 1, z: spot.z },
  ];
  counts[BLOCK.PLANKS] = 8;
  counts[BLOCK.STONE] = 14;
  const standX = spot.x + 3.6;
  const standZ = spot.z + 3.4;
  const standY = Math.max(world.surfaceY(Math.floor(standX), Math.floor(standZ)), spot.y + 1.6) + 1;
  player.pos.set(standX, standY, standZ);
  player.vel.set(0, 0, 0);
  player.syncCamera();
  const angles = faceAngles(
    player.camera.position,
    { x: spot.x + 0.4, y: base + 0.6, z: spot.z + 0.2 },
  );
  player.yaw = angles.yaw;
  player.pitch = angles.pitch;
  player.syncCamera();
  world.applyTime(state.hours * 60);
  flushDirty();
  rebuildGlints();
  rebuildLights();
}

function stageShot(name) {
  state.mode = 'shot';
  ui.showScreen(null);
  if (name === 'terrain') stageTerrain();
  else if (name === 'mining') stageMining();
  else if (name === 'dusk') stageDusk();
  else stageTerrain();
  ui.setInventory(SLOTS, counts, state.selected, state.sunstone);
  ui.setTime(state.hours, state.mined, state.sunstone, state.placed);
  sky.update(state.hours, camera.position);
}

// ---------------------------------------------------------------- loop

let lastTime = performance.now();
let hudTick = 0;
let shotFrames = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state.mode === 'play') {
    player.update(dt, controls, true);
    state.hours += (dt * PASSIVE_MINUTES_PER_SECOND) / 60;
    const events = world.applyTime(state.hours * 60);
    if (events.changed) flushDirty();
    if (state.hours >= NIGHTFALL) finish(false);
    updateMining(dt);
    ui.tickToast(dt);
    hudTick += dt;
    if (hudTick > 0.1) {
      hudTick = 0;
      ui.setTime(state.hours, state.mined, state.sunstone, state.placed);
      ui.setInventory(SLOTS, counts, state.selected, state.sunstone);
    }
  } else if (state.mode === 'shot') {
    player.syncCamera();
    shotFrames += 1;
    if (shotFrames >= 4) window.__shotReady = true;
  } else {
    player.update(dt, controls, false);
    highlight.visible = false;
    ui.setMining(0, false);
  }

  const night = Math.max(0, Math.min(1, (state.hours - 18.2) / 3.1));
  ui.setVeil(night * 0.88);
  state.shake = Math.max(0, state.shake - dt * 0.35);
  camera.rotation.z = state.shake > 0.001 ? Math.sin(now * 0.05) * state.shake : 0;

  if (!frozenParticles) updateParticles(dt);
  const pulse = 1.25 + Math.sin(now * 0.0028) * 0.18;
  for (let i = 0; i < glints.length; i += 1) {
    glints[i].scale.setScalar(pulse + Math.sin(now * 0.0013 + i) * 0.1);
  }
  sky.update(state.hours, camera.position, dt);
  flushDirty();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// A small handle used by the headless check to drive the same code paths a player does.
window.__sunspend = {
  state,
  get world() {
    return world;
  },
  get counts() {
    return counts;
  },
  player,
  breakTarget,
  placeSelected,
  selectSlot,
  addTime,
  setHours: (hours) => {
    state.hours = hours;
    world.applyTime(hours * 60);
    flushDirty();
  },
  begin,
};

newGame();
sky.update(state.hours, camera.position);
renderer.render(scene, camera);
ui.ready();

if (shotMode) {
  stageShot(shotMode);
} else {
  ui.showScreen('title');
}

requestAnimationFrame(frame);
