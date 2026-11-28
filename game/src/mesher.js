// Turns the block array into chunk geometry: only faces that touch air are emitted,
// with a little per-face shading and a per-block tint so the voxels read clearly.
import { BLOCK_DEFS, CHUNK, HEIGHT, SIZE, BLOCK, isOpaque } from './world.js';
import { tileUV } from './textures.js';

// Corners wind counter-clockwise seen from outside, so every face has its own normal.
const FACES = [
  { normal: [0, 1, 0], shade: 1.0, slot: 0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { normal: [0, -1, 0], shade: 0.6, slot: 1, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { normal: [1, 0, 0], shade: 0.9, slot: 2, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { normal: [-1, 0, 0], shade: 0.78, slot: 2, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { normal: [0, 0, 1], shade: 0.95, slot: 2, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { normal: [0, 0, -1], shade: 0.84, slot: 2, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const UVS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const QUAD_INDICES = [0, 1, 2, 0, 2, 3];

function blockTint(x, y, z, seed) {
  let h = Math.imul(x + seed, 374761393) ^ Math.imul(y + 17, 668265263) ^ Math.imul(z, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return 0.94 + ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 0.09;
}

export function buildChunk(world, cx, cz) {
  const solid = { pos: [], norm: [], uv: [], color: [], index: [] };
  const water = { pos: [], norm: [], uv: [], color: [], index: [] };
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const tintSeed = world.seed + cx * 31 + cz * 7;

  for (let y = 0; y < HEIGHT; y += 1) {
    for (let z = z0; z < z0 + CHUNK; z += 1) {
      for (let x = x0; x < x0 + CHUNK; x += 1) {
        const id = world.get(x, y, z);
        if (id === BLOCK.AIR) continue;
        const def = BLOCK_DEFS[id];
        if (!def) continue;
        const tint = blockTint(x, y, z, tintSeed);
        const isWater = id === BLOCK.WATER;
        const target = isWater ? water : solid;

        for (let f = 0; f < FACES.length; f += 1) {
          const face = FACES[f];
          const nx = x + face.normal[0];
          const ny = y + face.normal[1];
          const nz = z + face.normal[2];
          const neighbour = world.get(nx, ny, nz);
          if (isWater) {
            if (face.normal[1] === -1) continue;
            if (neighbour !== BLOCK.AIR) continue;
          } else if (isOpaque(neighbour)) {
            continue;
          }

          const tile = def.tiles[face.slot];
          const uv = tileUV(tile);
          const start = target.pos.length / 3;
          for (let c = 0; c < 4; c += 1) {
            const corner = face.corners[c];
            const topOffset = isWater && corner[1] === 1 ? -0.12 : 0;
            target.pos.push(x + corner[0], y + corner[1] + topOffset, z + corner[2]);
            target.norm.push(face.normal[0], face.normal[1], face.normal[2]);
            target.uv.push(c === 0 || c === 3 ? uv.u0 : uv.u1, c === 0 || c === 1 ? uv.v0 : uv.v1);
            const light = face.shade * tint * (isWater ? 0.95 : 1);
            target.color.push(light, light, light);
          }
          for (const offset of QUAD_INDICES) target.index.push(start + offset);
        }
      }
    }
  }

  return { solid: makeGeometry(solid), water: makeGeometry(water) };
}

function makeGeometry(buffers) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffers.norm, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.color, 3));
  geometry.setIndex(buffers.index);
  geometry.computeBoundingSphere();
  return geometry;
}

export function makeMaterials(atlasTexture) {
  const opaque = new THREE.MeshLambertMaterial({
    map: atlasTexture,
    vertexColors: true,
  });
  const water = new THREE.MeshLambertMaterial({
    map: atlasTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return { opaque, water };
}

export { CHUNK, SIZE };
