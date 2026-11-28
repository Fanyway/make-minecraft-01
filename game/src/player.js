// A first-person body in a block world: gravity, AABB collision, a one-block step-up,
// swimming, and a grid raycast that says which block the crosshair is on.
import { HEIGHT, SIZE, isSolid, BLOCK } from './world.js';

const RADIUS = 0.3;
const HEIGHT_BODY = 1.8;
const EYE = 1.62;

export class Player {
  constructor(world, camera) {
    this.world = world;
    this.camera = camera;
    this.pos = new THREE.Vector3(32, 30, 32);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.inWater = false;
    this.bobPhase = 0;
    this.bob = 0;
    this.camera.rotation.order = 'YXZ';
  }

  spawnAt(spawn, yaw = 0) {
    this.pos.set(spawn.x, spawn.y - 0.9, spawn.z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = -0.08;
    this.onGround = false;
    this.syncCamera();
  }

  collisionAt(x, y, z) {
    const minX = Math.floor(x - RADIUS);
    const maxX = Math.floor(x + RADIUS);
    const minY = Math.floor(y + 0.02);
    const maxY = Math.floor(y + HEIGHT_BODY - 0.02);
    const minZ = Math.floor(z - RADIUS);
    const maxZ = Math.floor(z + RADIUS);
    for (let by = minY; by <= maxY; by += 1) {
      for (let bz = minZ; bz <= maxZ; bz += 1) {
        for (let bx = minX; bx <= maxX; bx += 1) {
          if (isSolid(this.world.get(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  update(dt, controls, active) {
    if (!active) {
      this.syncCamera();
      return;
    }
    const look = controls.consumeLook();
    this.yaw -= look.x * 0.0022;
    this.pitch -= look.y * 0.0022;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch));

    const axes = controls.moveAxes();
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wishX = -sin * axes.y + cos * axes.x;
    const wishZ = -cos * axes.y - sin * axes.x;

    const feetBlock = this.world.get(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.4), Math.floor(this.pos.z));
    this.inWater = feetBlock === BLOCK.WATER;
    const speed = this.inWater ? 3.1 : controls.sprinting ? 8.0 : 5.3;
    const accel = this.inWater ? 8 : 18;
    this.vel.x += (wishX * speed - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wishZ * speed - this.vel.z) * Math.min(1, accel * dt);

    if (controls.consumeJump()) {
      if (this.inWater) this.vel.y = 4.0;
      else if (this.onGround) this.vel.y = 7.8;
    }

    this.vel.y -= (this.inWater ? 8 : 25) * dt;
    if (this.inWater && this.vel.y < -4) this.vel.y = -4;
    if (this.vel.y < -32) this.vel.y = -32;

    this.moveHorizontal('x', this.vel.x * dt);
    this.moveHorizontal('z', this.vel.z * dt);

    const beforeY = this.pos.y;
    this.pos.y += this.vel.y * dt;
    if (this.collisionAt(this.pos.x, this.pos.y, this.pos.z)) {
      this.pos.y = beforeY;
      if (this.vel.y < 0) this.onGround = true;
      this.vel.y = 0;
    } else {
      this.onGround = false;
    }
    if (!this.onGround && this.collisionAt(this.pos.x, this.pos.y - 0.06, this.pos.z) && this.vel.y <= 0) {
      this.onGround = true;
    }

    this.pos.x = Math.max(0.4, Math.min(SIZE - 0.4, this.pos.x));
    this.pos.z = Math.max(0.4, Math.min(SIZE - 0.4, this.pos.z));
    if (this.pos.y < -8) this.spawnAt(this.world.findSpawn(), this.yaw);

    const walking = this.onGround && Math.hypot(this.vel.x, this.vel.z) > 0.6;
    this.bobPhase += dt * (controls.sprinting ? 13 : 9) * (walking ? 1 : 0);
    this.bob += (((walking ? Math.sin(this.bobPhase) * 0.045 : 0)) - this.bob) * Math.min(1, dt * 10);
    this.syncCamera();
  }

  moveHorizontal(axis, amount) {
    if (amount === 0) return;
    const old = this.pos[axis];
    this.pos[axis] += amount;
    if (!this.collisionAt(this.pos.x, this.pos.y, this.pos.z)) return;
    // A single block of terrain should not require a jump: step up onto it when there is room.
    if (this.onGround) {
      const stepY = this.pos.y + 1.02;
      if (!this.collisionAt(this.pos.x, stepY, this.pos.z)) {
        this.pos.y = stepY;
        return;
      }
    }
    this.pos[axis] = old;
    this.vel[axis] = 0;
  }

  syncCamera() {
    this.camera.position.set(this.pos.x, this.pos.y + EYE + this.bob, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  direction() {
    const cp = Math.cos(this.pitch);
    return new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }

  // Amanatides–Woo grid walk, so a ray hits exactly the block the crosshair covers.
  raycast(maxDistance = 6) {
    const origin = this.camera.position;
    const dir = this.direction();
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const deltaX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
    const deltaY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
    const deltaZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
    let maxX = dir.x === 0 ? Infinity : (stepX > 0 ? x + 1 - origin.x : origin.x - x) * deltaX;
    let maxY = dir.y === 0 ? Infinity : (stepY > 0 ? y + 1 - origin.y : origin.y - y) * deltaY;
    let maxZ = dir.z === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * deltaZ;
    let normal = [0, 0, 0];
    let distance = 0;

    for (let guard = 0; guard < 64; guard += 1) {
      const id = this.world.get(x, y, z);
      if (isSolid(id)) return { x, y, z, id, normal, distance };
      if (maxX < maxY && maxX < maxZ) {
        x += stepX;
        distance = maxX;
        maxX += deltaX;
        normal = [-stepX, 0, 0];
      } else if (maxY < maxZ) {
        y += stepY;
        distance = maxY;
        maxY += deltaY;
        normal = [0, -stepY, 0];
      } else {
        z += stepZ;
        distance = maxZ;
        maxZ += deltaZ;
        normal = [0, 0, -stepZ];
      }
      if (distance > maxDistance) break;
      if (y < 0 || y >= HEIGHT) break;
    }
    return null;
  }

  overlapsBlock(bx, by, bz) {
    return (
      bx + 1 > this.pos.x - RADIUS &&
      bx < this.pos.x + RADIUS &&
      by + 1 > this.pos.y &&
      by < this.pos.y + HEIGHT_BODY &&
      bz + 1 > this.pos.z - RADIUS &&
      bz < this.pos.z + RADIUS
    );
  }
}

export { RADIUS, HEIGHT_BODY, EYE };
