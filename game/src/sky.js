// A day the player can spend: gradient dome, travelling sun, moon, stars and the two lights
// whose colour and strength follow the clock. All of it procedural.
const DAY_TOP = new THREE.Color('#4f9be0');
const DAY_BOTTOM = new THREE.Color('#d3e7f4');
const NIGHT_TOP = new THREE.Color('#050a19');
const NIGHT_BOTTOM = new THREE.Color('#111b31');
const DUSK_TOP = new THREE.Color('#3b3f78');
const DUSK_BOTTOM = new THREE.Color('#ff9c58');

function glowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,244,205,1)');
  gradient.addColorStop(0.25, 'rgba(255,203,110,0.55)');
  gradient.addColorStop(0.6, 'rgba(255,160,80,0.14)');
  gradient.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.uniforms = {
      topColor: { value: DAY_TOP.clone() },
      bottomColor: { value: DAY_BOTTOM.clone() },
      offset: { value: 24 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(700, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `
          varying vec3 vWorld;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          uniform float offset;
          varying vec3 vWorld;
          void main() {
            float h = normalize(vWorld + vec3(0.0, offset, 0.0)).y;
            float t = smoothstep(-0.18, 0.62, h);
            vec3 col = mix(bottomColor, topColor, t);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    dome.frustumCulled = false;
    this.group.add(dome);

    this.sun = new THREE.Mesh(
      new THREE.SphereGeometry(13, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false }),
    );
    this.group.add(this.sun);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    glow.scale.set(150, 150, 1);
    this.sun.add(glow);

    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(7, 14, 10),
      new THREE.MeshBasicMaterial({ color: '#dfe7f5', fog: false }),
    );
    this.group.add(this.moon);

    const starPositions = [];
    for (let i = 0; i < 620; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 1.9 - 0.9);
      const radius = 520;
      starPositions.push(
        Math.cos(theta) * Math.sin(phi) * radius,
        Math.abs(Math.cos(phi)) * radius,
        Math.sin(theta) * Math.sin(phi) * radius,
      );
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: '#f4f7ff',
      size: 1.7,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(starGeometry, this.starMaterial);
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    this.hemi = new THREE.HemisphereLight('#bcd8f0', '#3d3427', 0.6);
    scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight('#fff0cf', 1.2);
    this.sunLight.position.set(60, 120, 40);
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.fog = new THREE.Fog('#cfe4f2', 55, 190);
    scene.fog = this.fog;
    scene.background = DAY_BOTTOM.clone();

    this.cloudGroup = new THREE.Group();
    this.cloudMaterial = new THREE.MeshBasicMaterial({ color: '#f6f2e8', transparent: true, opacity: 0.72, fog: true });
    const cloudGeometry = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 16; i += 1) {
      const cluster = new THREE.Group();
      const blocks = 2 + Math.floor(Math.random() * 4);
      for (let b = 0; b < blocks; b += 1) {
        const slab = new THREE.Mesh(cloudGeometry, this.cloudMaterial);
        slab.scale.set(7 + Math.random() * 13, 1.4 + Math.random() * 1.8, 5 + Math.random() * 8);
        slab.position.set(b * 6 - blocks * 2 + Math.random() * 3, Math.random() * 1.6, (Math.random() - 0.5) * 8);
        cluster.add(slab);
      }
      cluster.position.set(-140 + Math.random() * 300, 92 + Math.random() * 16, -140 + Math.random() * 300);
      this.cloudGroup.add(cluster);
    }
    scene.add(this.cloudGroup);

    this.sunColor = new THREE.Color();
    this.day = 1;
    this.dusk = 0;
  }

  update(hours, cameraPosition, dt = 0) {
    const angle = ((hours - 6) / 12) * Math.PI;
    const elevation = Math.sin(angle);
    const dir = new THREE.Vector3(Math.cos(angle), elevation, 0.32).normalize();

    this.group.position.copy(cameraPosition);
    this.sun.position.copy(dir).multiplyScalar(430);
    this.moon.position.copy(dir).multiplyScalar(-430);

    const day = THREE.MathUtils.smoothstep(elevation, -0.09, 0.24);
    const dusk = Math.max(0, 1 - Math.abs(elevation) / 0.34) * (elevation > -0.25 ? 1 : 0);
    this.day = day;
    this.dusk = dusk;

    const top = NIGHT_TOP.clone().lerp(DAY_TOP, day).lerp(DUSK_TOP, dusk * 0.8);
    const bottom = NIGHT_BOTTOM.clone().lerp(DAY_BOTTOM, day).lerp(DUSK_BOTTOM, dusk * 0.85);
    this.uniforms.topColor.value.copy(top);
    this.uniforms.bottomColor.value.copy(bottom);
    this.scene.background.copy(bottom);
    this.fog.color.copy(bottom).lerp(top, 0.25);

    this.sunColor.set('#fff1cf').lerp(new THREE.Color('#ff8f45'), Math.min(1, dusk * 1.3));
    this.sunLight.color.copy(this.sunColor);
    this.sunLight.intensity = 0.1 + day * 1.35;
    this.sunLight.position.copy(dir).multiplyScalar(160);
    this.sunLight.target.position.set(cameraPosition.x, 0, cameraPosition.z);

    this.hemi.intensity = 0.2 + day * 0.5;
    this.hemi.color.copy(top).lerp(new THREE.Color('#ffffff'), 0.45);
    this.hemi.groundColor.set('#2f2a20').lerp(new THREE.Color('#6d5b3f'), day);

    this.sun.material.color.copy(this.sunColor);
    this.sun.material.opacity = 1;
    this.moon.material.opacity = 1;
    this.sun.visible = elevation > -0.16;
    this.moon.visible = elevation < 0.16;
    this.starMaterial.opacity = Math.max(0, 1 - day * 1.55) * 0.9;
    this.stars.rotation.y = (hours / 24) * Math.PI * 0.6;

    this.cloudMaterial.opacity = 0.25 + day * 0.52;
    this.cloudGroup.position.x = (this.cloudGroup.position.x + dt * 0.55) % 120;

    return { day, dusk, elevation };
  }
}
