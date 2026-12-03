import * as THREE from "three";
import "./style.css";

const viewport = document.querySelector("#viewport");
const overlay = document.querySelector("#overlay");
const deployButton = document.querySelector("#deploy-button");
const warning = document.querySelector("#webgl-warning");
const healthLabel = document.querySelector("#health-label");
const healthFill = document.querySelector("#health-fill");
const enemyCount = document.querySelector("#enemy-count");
const scoreLabel = document.querySelector("#score");
const missionStatus = document.querySelector("#mission-status");
const missionCopy = document.querySelector("#mission-copy");
const damageFlash = document.querySelector("#damage-flash");
const overlayKicker = document.querySelector("#overlay-kicker");
const overlayTitle = document.querySelector("#overlay-title");
const overlayCopy = document.querySelector("#overlay-copy");

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
} catch {
  warning.hidden = false;
  overlayTitle.textContent = "WebGL unavailable";
  overlayCopy.textContent = "Enable hardware acceleration or try a current desktop browser.";
  deployButton.hidden = true;
}

if (renderer) {
  startGame();
}

function startGame() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb7c0bd);
  scene.fog = new THREE.Fog(0xc3b79d, 62, 176);

  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 220);
  const rendererCanvas = renderer.domElement;
  rendererCanvas.setAttribute("aria-label", "Third-person view of the Dustline desert outpost");
  rendererCanvas.tabIndex = 0;
  viewport.appendChild(rendererCanvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(viewport.clientWidth, viewport.clientHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const hemisphere = new THREE.HemisphereLight(0xdce6e2, 0x806a4a, 2.05);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffe6bd, 3.2);
  sun.position.set(-36, 58, 24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -72;
  sun.shadow.camera.right = 72;
  sun.shadow.camera.top = 72;
  sun.shadow.camera.bottom = -72;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);

  const sandTexture = createNoiseTexture("#c2a876", ["#806b4d", "#dbc59a", "#a58b60"], 417);
  const concreteTexture = createNoiseTexture("#928a76", ["#625d51", "#c0b49a", "#777263"], 109);
  const fabricTexture = createNoiseTexture("#5c604d", ["#383f35", "#858069", "#4d5346"], 803);
  const materials = {
    sand: new THREE.MeshStandardMaterial({ color: 0xc3a876, map: sandTexture, roughness: 1 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x938b77, map: concreteTexture, roughness: 0.96 }),
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xb0a58d, map: concreteTexture, roughness: 0.92 }),
    darkConcrete: new THREE.MeshStandardMaterial({ color: 0x665f50, map: concreteTexture, roughness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x414744, roughness: 0.7, metalness: 0.35 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x252b29, roughness: 0.65, metalness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x455b5d, roughness: 0.25, metalness: 0.4 }),
    olive: new THREE.MeshStandardMaterial({ color: 0x4c5542, map: fabricTexture, roughness: 0.94 }),
    oliveLight: new THREE.MeshStandardMaterial({ color: 0x62654d, map: fabricTexture, roughness: 0.95 }),
    vest: new THREE.MeshStandardMaterial({ color: 0x82775c, map: fabricTexture, roughness: 0.98 }),
    vestDark: new THREE.MeshStandardMaterial({ color: 0x514f40, map: fabricTexture, roughness: 0.98 }),
    skin: new THREE.MeshStandardMaterial({ color: 0x9d795c, roughness: 0.96 }),
    boots: new THREE.MeshStandardMaterial({ color: 0x292b27, roughness: 0.98 }),
    enemyCloth: new THREE.MeshStandardMaterial({ color: 0x574b3e, roughness: 0.98 }),
    enemyVest: new THREE.MeshStandardMaterial({ color: 0x726249, roughness: 0.96 }),
    cactus: new THREE.MeshStandardMaterial({ color: 0x626847, roughness: 1 }),
    scrub: new THREE.MeshStandardMaterial({ color: 0x81774e, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x78684e, roughness: 1 }),
    rockLight: new THREE.MeshStandardMaterial({ color: 0x9c8663, roughness: 1 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x262725, roughness: 1 }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x263336, roughness: 0.3, metalness: 0.2 }),
  };
  const rifleMaterial = materials.darkMetal;
  const sceneColliders = [];
  const coverMeshes = [];
  const tracers = [];
  const raycaster = new THREE.Raycaster();
  const lookCenter = new THREE.Vector2(0, 0);
  const player = { x: 0, z: 8, yaw: 0, health: 100, score: 0, nextShotAt: 0 };
  const heldKeys = new Set();
  const enemies = [];
  let state = "briefing";
  let lookPitch = 0;
  let lastFrame = performance.now();
  let damageTimer = 0;
  let moveAmount = 0;

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitSphere = new THREE.SphereGeometry(1, 12, 8);
  const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const moundGeometry = new THREE.IcosahedronGeometry(1, 1);

  function addMesh(geometry, material, position, scale, options = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = options.castShadow !== false;
    mesh.receiveShadow = options.receiveShadow !== false;
    if (options.rotation) {
      mesh.rotation.set(options.rotation[0], options.rotation[1], options.rotation[2]);
    }
    if (options.parent) options.parent.add(mesh);
    else scene.add(mesh);
    if (options.collider) {
      sceneColliders.push({
        x: position[0],
        z: position[2],
        halfX: scale[0] / 2,
        halfZ: scale[2] / 2,
      });
    }
    if (options.cover) coverMeshes.push(mesh);
    return mesh;
  }

  function addBox(x, y, z, width, height, depth, material, options = {}) {
    return addMesh(
      unitBox,
      material,
      [x, y, z],
      [width, height, depth],
      options,
    );
  }

  function addCylinder(x, y, z, radiusTop, radiusBottom, height, material, options = {}) {
    const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 10);
    return addMesh(geometry, material, [x, y, z], [1, 1, 1], options);
  }

  function hash(x, z) {
    const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function createNoiseTexture(base, shades, seed) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    context.fillStyle = base;
    context.fillRect(0, 0, canvas.width, canvas.height);
    let value = seed;
    const random = () => {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };

    for (let i = 0; i < 9500; i += 1) {
      context.globalAlpha = 0.035 + random() * 0.13;
      context.fillStyle = shades[Math.floor(random() * shades.length)];
      const size = 1 + random() * 3;
      context.fillRect(random() * 256, random() * 256, size, size);
    }

    if (seed === 109) {
      context.globalAlpha = 0.15;
      context.strokeStyle = "#5f5a4f";
      context.lineWidth = 1;
      for (let i = 0; i < 18; i += 1) {
        const x = random() * 256;
        const y = random() * 256;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + random() * 22 - 11, y + random() * 18);
        context.stroke();
      }
    }

    context.globalAlpha = 1;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function terrainHeight(x, z) {
    const flattenX = clamp((34 - Math.abs(x)) / 12, 0, 1);
    const flattenZ = clamp((78 - Math.abs(z + 22)) / 12, 0, 1);
    const flatFactor = 0.08 + (1 - flattenX * flattenZ) * 0.92;
    const rolling =
      Math.sin(x * 0.075 + z * 0.026) * 1.45 +
      Math.cos(z * 0.052 - x * 0.018) * 1.25 +
      Math.sin((x + z) * 0.14) * 0.34;
    return rolling * flatFactor;
  }

  function createTerrain() {
    const size = 200;
    const segments = 144;
    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];
    const sandA = new THREE.Color(0xc8b181);
    const sandB = new THREE.Color(0xa58c63);
    const sandC = new THREE.Color(0xd0bd91);

    for (let iz = 0; iz <= segments; iz += 1) {
      const z = -size / 2 + size * iz / segments;
      for (let ix = 0; ix <= segments; ix += 1) {
        const x = -size / 2 + size * ix / segments;
        const y = terrainHeight(x, z);
        positions.push(x, y, z);
        uvs.push(ix / segments * 32, iz / segments * 32);
        const variation = hash(Math.floor(x * 0.65), Math.floor(z * 0.65));
        const color = sandA.clone().lerp(sandB, variation * 0.72);
        if (y > 1.5) color.lerp(sandC, clamp((y - 1.5) * 0.08, 0, 0.32));
        const sunPatch = 0.93 + hash(Math.floor(x * 1.7), Math.floor(z * 1.7)) * 0.13;
        color.multiplyScalar(sunPatch);
        colors.push(color.r, color.g, color.b);
      }
    }

    for (let iz = 0; iz < segments; iz += 1) {
      for (let ix = 0; ix < segments; ix += 1) {
        const a = iz * (segments + 1) + ix;
        const b = a + segments + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const groundMaterial = new THREE.MeshStandardMaterial({
      map: sandTexture,
      vertexColors: true,
      roughness: 1,
      metalness: 0,
    });
    const ground = new THREE.Mesh(geometry, groundMaterial);
    ground.receiveShadow = true;
    scene.add(ground);
  }

  function buildCompound() {
    const perimeter = materials.concrete;
    const top = materials.concreteLight;
    const wallHeight = 2.5;
    const centerWall = -23;

    function wall(x, z, width, depth) {
      const y = terrainHeight(x, z) + wallHeight / 2;
      addBox(x, y, z, width, wallHeight, depth, perimeter, {
        collider: true,
        cover: true,
      });
      addBox(x, y + wallHeight / 2 + 0.12, z, width + 0.22, 0.24, depth + 0.22, top);
      for (let offset = -width / 2 + 1.5; offset < width / 2; offset += 3.6) {
        addBox(x + offset, y + 0.04, z, 0.28, 0.12, depth + 0.24, materials.darkConcrete);
      }
    }

    wall(-18, centerWall - 21, 14, 1.1);
    wall(17, centerWall - 21, 14, 1.1);
    wall(-24, centerWall, 1.1, 42);
    wall(24, centerWall, 1.1, 42);
    wall(0, centerWall - 42, 48, 1.1);
    wall(-13.5, centerWall + 21, 21, 1.1);
    wall(13.5, centerWall + 21, 21, 1.1);

    for (const x of [-25, 25]) {
      for (const z of [centerWall + 21, centerWall - 21]) {
        const y = terrainHeight(x, z);
        addBox(x, y + 1.9, z, 2.2, 3.8, 2.2, top, {
          collider: true,
          cover: true,
        });
        addBox(x, y + 4, z, 2.8, 0.35, 2.8, materials.darkConcrete);
      }
    }

    const barracksX = 8;
    const barracksZ = -48;
    const baseY = terrainHeight(barracksX, barracksZ);
    addBox(barracksX, baseY + 2.5, barracksZ, 17, 5, 12, materials.concrete, {
      collider: true,
      cover: true,
    });
    addBox(barracksX, baseY + 5.08, barracksZ, 18, 0.28, 13, materials.darkConcrete, {
      collider: true,
      cover: true,
    });
    addBox(barracksX, baseY + 0.18, barracksZ - 6.1, 3.2, 0.36, 0.28, materials.darkConcrete);
    addBox(barracksX - 2.3, baseY + 0.18, barracksZ - 6.1, 2.5, 0.36, 0.28, materials.darkConcrete);
    addBox(barracksX + 2.3, baseY + 0.18, barracksZ - 6.1, 2.5, 0.36, 0.28, materials.darkConcrete);
    for (const x of [barracksX - 5.5, barracksX - 1.5, barracksX + 2.5, barracksX + 6.5]) {
      addBox(x, baseY + 3.15, barracksZ - 6.08, 1.4, 1.35, 0.1, materials.glass);
      addBox(x, baseY + 3.15, barracksZ - 6.16, 1.56, 0.11, 0.12, materials.darkMetal);
      addBox(x, baseY + 3.15, barracksZ - 6.16, 0.11, 1.52, 0.12, materials.darkMetal);
    }
    addBox(barracksX, baseY + 5.45, barracksZ + 3.5, 1.1, 0.55, 1.1, materials.metal);
    addCylinder(barracksX, baseY + 5.88, barracksZ + 3.5, 0.2, 0.2, 0.35, materials.darkMetal);
    addBox(barracksX + 5, baseY + 5.45, barracksZ + 1.2, 2.5, 0.5, 2, materials.darkMetal);
    for (const x of [barracksX - 4.7, barracksX + 4.7]) {
      addBox(x, baseY + 0.65, barracksZ - 6.35, 0.2, 1.3, 0.25, materials.darkMetal);
    }

    const towerX = -15;
    const towerZ = -42;
    const towerY = terrainHeight(towerX, towerZ);
    for (const xOffset of [-1.6, 1.6]) {
      for (const zOffset of [-1.4, 1.4]) {
        addBox(towerX + xOffset, towerY + 4.2, towerZ + zOffset, 0.24, 8.4, 0.24, materials.darkConcrete, {
          collider: true,
          cover: true,
        });
      }
    }
    addBox(towerX, towerY + 5.8, towerZ, 4.2, 0.3, 4, materials.concreteLight, {
      collider: true,
      cover: true,
    });
    addBox(towerX, towerY + 7.3, towerZ, 3.3, 2.6, 3, materials.concrete, {
      collider: true,
      cover: true,
    });
    addBox(towerX, towerY + 8.65, towerZ, 3.8, 0.25, 3.5, materials.darkConcrete);
    addBox(towerX, towerY + 7.45, towerZ - 1.54, 1.4, 0.8, 0.1, materials.glassDark);
    addBox(towerX - 1.68, towerY + 6.5, towerZ, 0.12, 1.5, 0.12, materials.metal);
    addBox(towerX - 1.68, towerY + 6.2, towerZ, 0.12, 1.5, 0.12, materials.metal);
    addCylinder(towerX - 1.68, towerY + 6.95, towerZ, 0.05, 0.05, 1.5, materials.metal);

    for (const [x, z] of [[-5, -31], [5, -31], [-7, -42], [5, -57], [15, -32]]) {
      const y = terrainHeight(x, z);
      for (let i = 0; i < 4; i += 1) {
        const bag = addBox(
          x + (i % 2) * 0.66 - 0.33,
          y + 0.24 + Math.floor(i / 2) * 0.36,
          z,
          0.75,
          0.42,
          0.62,
          materials.vest,
          { collider: true, cover: true },
        );
        bag.rotation.y = (i % 2) * 0.08;
      }
    }

    createTruck(16, -25);
    createCrate(-8, -27, 0.9);
    createCrate(-10, -29, 0.75);
    createBarrel(12, -38);
    createBarrel(14, -38);
    createBarrel(-5, -52);
    createSandbagPiles();
  }

  function createCrate(x, z, size) {
    const y = terrainHeight(x, z);
    addBox(x, y + size / 2, z, size, size, size, materials.vestDark, {
      collider: true,
      cover: true,
    });
    for (const offset of [-0.31, 0.31]) {
      addBox(x + offset * size, y + size / 2, z - size / 2 - 0.01, 0.055, size * 0.86, 0.04, materials.darkConcrete);
    }
    addBox(x, y + size / 2, z - size / 2 - 0.015, size * 0.86, 0.055, 0.04, materials.darkConcrete);
  }

  function createBarrel(x, z) {
    const y = terrainHeight(x, z);
    addCylinder(x, y + 0.55, z, 0.42, 0.42, 1.1, materials.metal, {
      collider: true,
      cover: true,
    });
    addCylinder(x, y + 0.5, z, 0.43, 0.43, 0.06, materials.darkMetal);
    addCylinder(x, y + 0.86, z, 0.43, 0.43, 0.06, materials.darkMetal);
  }

  function createSandbagPiles() {
    for (const [x, z, rotation] of [[-19, -25, 0], [20, -40, 0.3], [0, -63, 0]]) {
      const root = new THREE.Group();
      root.position.set(x, terrainHeight(x, z), z);
      root.rotation.y = rotation;
      scene.add(root);
      for (let row = 0; row < 2; row += 1) {
        for (let i = 0; i < 5 - row; i += 1) {
          const bag = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.25, 0.58, 3, 6),
            materials.vest,
          );
          bag.rotation.z = Math.PI / 2;
          bag.position.set((i - 2 + row * 0.5) * 0.52, 0.24 + row * 0.42, 0);
          bag.castShadow = true;
          bag.receiveShadow = true;
          root.add(bag);
        }
      }
      sceneColliders.push({ x, z, halfX: 1.5, halfZ: 0.48 });
      coverMeshes.push(root);
    }
  }

  function createTruck(x, z) {
    const y = terrainHeight(x, z);
    const truck = new THREE.Group();
    truck.position.set(x, y, z);
    truck.rotation.y = -0.28;
    scene.add(truck);
    const body = new THREE.Mesh(unitBox, materials.oliveLight);
    body.position.set(0, 0.82, 0);
    body.scale.set(3.2, 0.72, 5.7);
    body.castShadow = true;
    body.receiveShadow = true;
    truck.add(body);
    const cabin = new THREE.Mesh(unitBox, materials.olive);
    cabin.position.set(0, 1.62, -0.9);
    cabin.scale.set(2.85, 1.05, 2.4);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    truck.add(cabin);
    const windshield = new THREE.Mesh(unitBox, materials.glassDark);
    windshield.position.set(0, 1.72, -2.13);
    windshield.scale.set(2.42, 0.72, 0.08);
    truck.add(windshield);
    const hood = new THREE.Mesh(unitBox, materials.oliveLight);
    hood.position.set(0, 1.25, -2.2);
    hood.scale.set(2.8, 0.18, 1.2);
    truck.add(hood);
    for (const wheelX of [-1.48, 1.48]) {
      for (const wheelZ of [-1.8, 1.8]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.56, 0.56, 0.34, 12),
          materials.tire,
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wheelX, 0.48, wheelZ);
        wheel.castShadow = true;
        truck.add(wheel);
      }
    }
    sceneColliders.push({ x, z, halfX: 2.1, halfZ: 3.2 });
  }

  function createCactus(x, z, scale) {
    const ground = terrainHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, ground, z);
    group.scale.setScalar(scale);
    scene.add(group);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 2.8, 8), materials.cactus);
    trunk.position.y = 1.4;
    trunk.castShadow = true;
    group.add(trunk);
    const branchA = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.95, 8), materials.cactus);
    branchA.position.set(0.33, 1.55, 0);
    branchA.rotation.z = Math.PI / 2;
    branchA.castShadow = true;
    group.add(branchA);
    const branchB = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.72, 8), materials.cactus);
    branchB.position.set(0.76, 1.89, 0);
    branchB.castShadow = true;
    group.add(branchB);
    const branchC = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.72, 8), materials.cactus);
    branchC.position.set(-0.3, 1.18, 0);
    branchC.rotation.z = Math.PI / 2;
    branchC.castShadow = true;
    group.add(branchC);
    const branchD = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.6, 8), materials.cactus);
    branchD.position.set(-0.6, 1.43, 0);
    branchD.castShadow = true;
    group.add(branchD);
  }

  function scatterDesert() {
    for (let i = 0; i < 170; i += 1) {
      const x = (hash(i + 11, 21) - 0.5) * 176;
      const z = (hash(i + 49, 79) - 0.5) * 176;
      if (Math.abs(x) < 31 && z < -15 && z > -72) continue;
      const y = terrainHeight(x, z);
      const size = 0.45 + hash(i * 3, 18) * 1.5;
      const geometry = hash(i, 101) > 0.42 ? rockGeometry : unitSphere;
      const material = hash(i, 102) > 0.55 ? materials.rock : materials.rockLight;
      const rock = addMesh(
        geometry,
        material,
        [x, y + size * 0.22, z],
        [size * 1.15, size * 0.55, size],
        { castShadow: false, receiveShadow: true },
      );
      rock.rotation.set(hash(i, 88) * 0.35, hash(i, 89) * Math.PI, hash(i, 90) * 0.3);

      if (hash(i, 130) > 0.74) {
        createCactus(x + 2, z - 1, 0.55 + hash(i, 131) * 0.6);
      } else if (hash(i, 130) > 0.46) {
        for (let tuft = 0; tuft < 3; tuft += 1) {
          const shrub = addMesh(
            unitSphere,
            materials.scrub,
            [x + (tuft - 1) * 0.34, y + 0.28, z + hash(i, tuft + 20) * 0.6],
            [0.55, 0.36, 0.48],
            { castShadow: false },
          );
          shrub.rotation.y = hash(i, tuft + 35) * Math.PI;
        }
      }
    }

    for (const [x, z, size] of [
      [-70, -34, 1.5], [-64, -48, 1.1], [70, -60, 1.7], [58, -37, 1.2],
      [-55, 39, 1.4], [63, 44, 1.8], [-76, 8, 1.4], [77, -8, 1.5],
    ]) {
      createCactus(x, z, size);
    }

    for (let i = 0; i < 20; i += 1) {
      const x = -94 + i * 10;
      const z = -92 + hash(i, 64) * 12;
      const mound = addMesh(
        moundGeometry,
        materials.rock,
        [x, terrainHeight(x, z) + 3.4, z],
        [9 + hash(i, 1) * 8, 6 + hash(i, 2) * 8, 7 + hash(i, 3) * 5],
        { castShadow: false },
      );
      mound.rotation.y = hash(i, 12) * Math.PI;
    }
  }

  function capsule(parent, start, end, radius, material) {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const length = Math.max(0.05, direction.length() - radius * 2);
    const mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(radius, length, 4, 8),
      material,
    );
    mesh.position.copy(a.add(b).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function createSoldier(isPlayer) {
    const root = new THREE.Group();
    const cloth = isPlayer ? materials.olive : materials.enemyCloth;
    const vest = isPlayer ? materials.vest : materials.enemyVest;
    const helmet = new THREE.Mesh(unitSphere, isPlayer ? materials.oliveLight : materials.enemyCloth);
    helmet.position.set(0, 2.06, 0);
    helmet.scale.set(0.23, 0.19, 0.25);
    helmet.castShadow = true;
    root.add(helmet);

    const head = new THREE.Mesh(unitSphere, materials.skin);
    head.position.set(0, 1.88, -0.005);
    head.scale.set(0.16, 0.2, 0.15);
    head.castShadow = true;
    root.add(head);
    const faceCover = new THREE.Mesh(unitBox, isPlayer ? materials.vestDark : materials.darkConcrete);
    faceCover.position.set(0, 1.82, -0.13);
    faceCover.scale.set(0.22, 0.09, 0.06);
    root.add(faceCover);

    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.25, 0.48, 4, 8),
      cloth,
    );
    torso.position.set(0, 1.35, 0.015);
    torso.castShadow = true;
    torso.receiveShadow = true;
    root.add(torso);

    const plate = new THREE.Mesh(unitBox, vest);
    plate.position.set(0, 1.4, -0.19);
    plate.scale.set(0.44, 0.52, 0.18);
    plate.castShadow = true;
    root.add(plate);

    const backplate = new THREE.Mesh(unitBox, isPlayer ? materials.oliveLight : materials.enemyVest);
    backplate.position.set(0, 1.43, 0.22);
    backplate.scale.set(0.39, 0.5, 0.2);
    backplate.castShadow = true;
    root.add(backplate);

    for (const side of [-1, 1]) {
      const pouch = new THREE.Mesh(unitBox, isPlayer ? materials.vestDark : materials.olive);
      pouch.position.set(side * 0.25, 1.17, -0.19);
      pouch.scale.set(0.13, 0.2, 0.13);
      pouch.castShadow = true;
      root.add(pouch);
      const leg = new THREE.Group();
      leg.position.set(side * 0.14, 0.94, 0);
      root.add(leg);
      capsule(leg, [0, -0.05, 0], [side * 0.015, -0.72, -0.035], 0.12, cloth);
      const kneePad = new THREE.Mesh(unitBox, materials.vestDark);
      kneePad.position.set(0, -0.43, -0.12);
      kneePad.scale.set(0.2, 0.18, 0.08);
      leg.add(kneePad);
      const boot = new THREE.Mesh(unitBox, materials.boots);
      boot.position.set(0, -0.82, -0.09);
      boot.scale.set(0.24, 0.16, 0.38);
      boot.castShadow = true;
      leg.add(boot);
      if (isPlayer) {
        if (side < 0) root.userData.leftLeg = leg;
        else root.userData.rightLeg = leg;
      }
    }

    for (const side of [-1, 1]) {
      const shoulder = [side * 0.31, 1.57, -0.01];
      const elbow = [side * 0.37, 1.43, -0.29];
      const hand = [side * 0.21, 1.49, -0.61];
      capsule(root, shoulder, elbow, 0.1, cloth);
      capsule(root, elbow, hand, 0.085, cloth);
      const glove = new THREE.Mesh(unitSphere, materials.boots);
      glove.position.set(...hand);
      glove.scale.set(0.095, 0.08, 0.1);
      root.add(glove);
    }

    const rifle = new THREE.Group();
    rifle.position.set(0.16, 1.49, -0.48);
    root.add(rifle);
    const receiver = new THREE.Mesh(unitBox, rifleMaterial);
    receiver.position.set(0, 0, -0.2);
    receiver.scale.set(0.1, 0.12, 0.5);
    rifle.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.68, 8), rifleMaterial);
    barrel.rotation.x = -Math.PI / 2;
    barrel.position.set(0, 0.01, -0.72);
    rifle.add(barrel);
    const handguard = new THREE.Mesh(unitBox, materials.metal);
    handguard.position.set(0, 0.01, -0.46);
    handguard.scale.set(0.11, 0.11, 0.36);
    rifle.add(handguard);
    const stock = new THREE.Mesh(unitBox, materials.darkMetal);
    stock.position.set(0, -0.01, 0.12);
    stock.scale.set(0.08, 0.1, 0.25);
    rifle.add(stock);
    const grip = new THREE.Mesh(unitBox, materials.darkMetal);
    grip.position.set(0, -0.1, -0.02);
    grip.rotation.x = -0.22;
    grip.scale.set(0.07, 0.2, 0.08);
    rifle.add(grip);
    const sight = new THREE.Mesh(unitBox, materials.darkMetal);
    sight.position.set(0, 0.085, -0.23);
    sight.scale.set(0.07, 0.07, 0.14);
    rifle.add(sight);
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffc56e }),
    );
    flash.position.set(0, 0.01, -1.08);
    flash.visible = false;
    rifle.add(flash);
    root.userData.rifle = rifle;
    root.userData.flash = flash;
    root.userData.cloth = cloth;
    return root;
  }

  function createEnemy(x, z, yaw) {
    const model = createSoldier(false);
    model.position.set(x, terrainHeight(x, z), z);
    model.rotation.y = yaw;
    scene.add(model);
    const hitbox = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.42, 0.62, 3, 6),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    hitbox.position.set(x, terrainHeight(x, z) + 1.25, z);
    hitbox.userData.enemy = true;
    hitbox.userData.owner = null;
    scene.add(hitbox);
    const enemy = {
      x,
      z,
      spawnX: x,
      spawnZ: z,
      yaw,
      model,
      hitbox,
      alive: true,
      health: 1,
      shotTimer: 1.6 + Math.random() * 1.5,
      alert: false,
    };
    hitbox.userData.owner = enemy;
    enemies.push(enemy);
    return enemy;
  }

  function terrainAt(x, z) {
    return terrainHeight(x, z);
  }

  createTerrain();
  scatterDesert();
  buildCompound();

  const playerModel = createSoldier(true);
  scene.add(playerModel);

  createEnemy(0, -18, 0);
  createEnemy(8, -29, -0.2);
  createEnemy(-13, -38, 0.25);
  createEnemy(15, -48, -0.4);
  createEnemy(-4, -57, 0.18);

  const muzzleLight = new THREE.PointLight(0xffb56b, 0, 4, 2);
  scene.add(muzzleLight);

  function updateHud() {
    const remaining = enemies.filter((enemy) => enemy.alive).length;
    enemyCount.innerHTML = `${String(remaining).padStart(2, "0")} <small>REMAINING</small>`;
    scoreLabel.textContent = String(player.score).padStart(2, "0");
    healthLabel.textContent = `${Math.ceil(player.health)}%`;
    healthFill.style.width = `${player.health}%`;
    healthFill.style.background = player.health < 35 ? "#a65445" : "#b6b078";
  }

  function setOverlay(kind) {
    overlay.classList.remove("hidden");
    deployButton.hidden = false;
    if (kind === "briefing") {
      overlayKicker.innerHTML = "FIELD BRIEFING <span>// 04</span>";
      overlayTitle.innerHTML = "Dustline<br><em>Outpost.</em>";
      overlayCopy.textContent = "Move through the desert compound, use cover, and take down the hostile patrol. Keep your distance; return fire is incoming.";
      deployButton.innerHTML = "Deploy operator <span aria-hidden=\"true\">→</span>";
      missionStatus.textContent = "Awaiting deployment";
      missionCopy.textContent = "Secure the outpost. Eliminate hostile combatants.";
    } else if (kind === "paused") {
      overlayKicker.innerHTML = "OPERATION ON HOLD <span>// ESC</span>";
      overlayTitle.innerHTML = "Mission<br><em>paused.</em>";
      overlayCopy.textContent = "Your position is secure for now. Resume the operation when ready.";
      deployButton.innerHTML = "Resume operation <span aria-hidden=\"true\">→</span>";
      missionStatus.textContent = "Operation paused";
      missionCopy.textContent = "Press Escape to resume or R to redeploy.";
    } else if (kind === "clear") {
      overlayKicker.innerHTML = "OBJECTIVE COMPLETE <span>// SECURED</span>";
      overlayTitle.innerHTML = "Outpost<br><em>secured.</em>";
      overlayCopy.textContent = "The hostile patrol has been neutralized. Deploy again to run the operation once more.";
      deployButton.innerHTML = "Redeploy operator <span aria-hidden=\"true\">→</span>";
      missionStatus.textContent = "Outpost secured";
      missionCopy.textContent = "All hostile combatants eliminated.";
    } else {
      overlayKicker.innerHTML = "OPERATOR DOWN <span>// MISSION FAILED</span>";
      overlayTitle.innerHTML = "Signal<br><em>lost.</em>";
      overlayCopy.textContent = "The operation ended before the outpost was secured. Regroup and try again.";
      deployButton.innerHTML = "Try again <span aria-hidden=\"true\">→</span>";
      missionStatus.textContent = "Operator down";
      missionCopy.textContent = "Redeploy to resume the operation.";
    }
  }

  function resetMission() {
    player.x = 0;
    player.z = 8;
    player.yaw = 0;
    player.health = 100;
    player.score = 0;
    player.nextShotAt = 0;
    lookPitch = 0;
    for (const enemy of enemies) {
      enemy.x = enemy.spawnX;
      enemy.z = enemy.spawnZ;
      enemy.health = 1;
      enemy.alive = true;
      enemy.alert = false;
      enemy.shotTimer = 1.4 + Math.random() * 1.4;
      enemy.model.visible = true;
      enemy.model.position.set(enemy.x, terrainAt(enemy.x, enemy.z), enemy.z);
      enemy.model.rotation.y = enemy.yaw;
      enemy.hitbox.visible = true;
      enemy.hitbox.position.set(enemy.x, terrainAt(enemy.x, enemy.z) + 1.25, enemy.z);
    }
    state = "playing";
    overlay.classList.add("hidden");
    missionStatus.textContent = "Hostiles in area";
    missionCopy.textContent = "Use cover. Confirm all hostile positions.";
    updateHud();
  }

  function isBlocked(x, z) {
    const radius = 0.48;
    if (Math.abs(x) > 92 || Math.abs(z) > 92) return true;
    return sceneColliders.some((collider) =>
      Math.abs(x - collider.x) < collider.halfX + radius &&
      Math.abs(z - collider.z) < collider.halfZ + radius
    );
  }

  function clearLineOfSight(origin, direction, distance) {
    raycaster.set(origin, direction);
    raycaster.far = distance;
    const hit = raycaster.intersectObjects(coverMeshes, true)[0];
    return !hit || hit.distance >= distance - 0.7;
  }

  function flashDamage() {
    player.health = Math.max(0, player.health - 7);
    damageTimer = 0.18;
    damageFlash.classList.add("active");
    updateHud();
    if (player.health <= 0) {
      state = "dead";
      setOverlay("dead");
      document.exitPointerLock?.();
    }
  }

  function addTracer(start, end, color = 0xf3cb82) {
    const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const line = new THREE.Line(geometry, material);
    scene.add(line);
    tracers.push({ line, life: 0.075 });
  }

  function fire() {
    const now = performance.now() / 1000;
    if (state !== "playing" || now < player.nextShotAt) return;
    player.nextShotAt = now + 0.24;
    const muzzlePosition = new THREE.Vector3(0, 1.49, -1.54);
    playerModel.localToWorld(muzzlePosition);
    muzzleLight.position.copy(muzzlePosition);
    muzzleLight.intensity = 4;
    playerModel.userData.flash.visible = true;

    raycaster.setFromCamera(lookCenter, camera);
    raycaster.far = 85;
    const targets = enemies
      .filter((enemy) => enemy.alive)
      .map((enemy) => enemy.hitbox);
    const intersections = raycaster.intersectObjects([...coverMeshes, ...targets], true);
    const first = intersections[0];
    const end = first
      ? first.point.clone()
      : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 85);
    addTracer(muzzlePosition, end);

    if (first?.object.userData.enemy) {
      const enemy = first.object.userData.owner;
      enemy.health -= 1;
      if (enemy.health <= 0) {
        enemy.alive = false;
        enemy.model.visible = false;
        enemy.hitbox.visible = false;
        player.score += 1;
        missionStatus.textContent = "Target confirmed";
        missionCopy.textContent = "Hostile combatant eliminated.";
        if (enemies.every((candidate) => !candidate.alive)) {
          state = "clear";
          setOverlay("clear");
          document.exitPointerLock?.();
        }
      }
      updateHud();
    }
  }

  function updateEnemies(dt) {
    for (const enemy of enemies) {
      if (!enemy.alive || state !== "playing") continue;
      const dx = player.x - enemy.x;
      const dz = player.z - enemy.z;
      const distance = Math.hypot(dx, dz);
      enemy.model.rotation.y = Math.atan2(-dx, -dz);
      enemy.shotTimer -= dt;
      if (distance < 38 && enemy.shotTimer <= 0) {
        enemy.shotTimer = 1.8 + Math.random() * 1.3;
        const origin = new THREE.Vector3(enemy.x, terrainAt(enemy.x, enemy.z) + 1.45, enemy.z);
        const destination = new THREE.Vector3(player.x, terrainAt(player.x, player.z) + 1.25, player.z);
        const direction = destination.clone().sub(origin).normalize();
        if (clearLineOfSight(origin, direction, distance)) {
          enemy.alert = true;
          addTracer(origin, destination, 0xe7a274);
          flashDamage();
        }
      }
    }
  }

  function updatePlayer(dt, time) {
    const forwardInput = Number(heldKeys.has("w")) - Number(heldKeys.has("s"));
    const sideInput = Number(heldKeys.has("d")) - Number(heldKeys.has("a"));
    if (heldKeys.has("arrowleft")) player.yaw += dt * 1.55;
    if (heldKeys.has("arrowright")) player.yaw -= dt * 1.55;

    const forwardX = -Math.sin(player.yaw);
    const forwardZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw);
    const rightZ = -Math.sin(player.yaw);
    let moveX = forwardX * forwardInput + rightX * sideInput;
    let moveZ = forwardZ * forwardInput + rightZ * sideInput;
    const length = Math.hypot(moveX, moveZ);
    moveAmount = length > 0 ? 1 : 0;
    if (length > 0) {
      moveX /= length;
      moveZ /= length;
      const speed = 5.2 * dt;
      const nextX = player.x + moveX * speed;
      const nextZ = player.z + moveZ * speed;
      if (!isBlocked(nextX, player.z)) player.x = nextX;
      if (!isBlocked(player.x, nextZ)) player.z = nextZ;
    }

    const ground = terrainAt(player.x, player.z);
    playerModel.position.set(player.x, ground + (moveAmount ? Math.sin(time * 10) * 0.025 : 0), player.z);
    playerModel.rotation.y = player.yaw;
    if (playerModel.userData.leftLeg) {
      const swing = moveAmount ? Math.sin(time * 8) * 0.38 : 0;
      playerModel.userData.leftLeg.rotation.x = swing;
      playerModel.userData.rightLeg.rotation.x = -swing;
    }
  }

  function updateCamera() {
    const ground = terrainAt(player.x, player.z);
    const forwardX = -Math.sin(player.yaw);
    const forwardZ = -Math.cos(player.yaw);
    const sideX = Math.cos(player.yaw);
    const sideZ = -Math.sin(player.yaw);
    camera.position.set(
      player.x - forwardX * 4.9 + sideX * 0.9,
      ground + 2.85 + lookPitch * 0.7,
      player.z - forwardZ * 4.9 + sideZ * 0.9,
    );
    camera.lookAt(
      player.x + forwardX * 18,
      ground + 1.6 - lookPitch * 4.2,
      player.z + forwardZ * 18,
    );
  }

  function updateTracers(dt) {
    for (let i = tracers.length - 1; i >= 0; i -= 1) {
      tracers[i].life -= dt;
      if (tracers[i].life <= 0) {
        scene.remove(tracers[i].line);
        tracers[i].line.geometry.dispose();
        tracers[i].line.material.dispose();
        tracers.splice(i, 1);
      }
    }
    if (muzzleLight.intensity > 0) {
      muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 45);
      if (muzzleLight.intensity === 0) playerModel.userData.flash.visible = false;
    }
    if (damageTimer > 0) {
      damageTimer -= dt;
      if (damageTimer <= 0) damageFlash.classList.remove("active");
    }
  }

  function update(dt, time) {
    if (state === "playing") {
      updatePlayer(dt, time);
      updateCamera();
      updateEnemies(dt);
    }
    updateTracers(dt);
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    update(dt, now / 1000);
    renderer.render(scene, camera);
    window.requestAnimationFrame(frame);
  }

  function resize() {
    const width = Math.max(1, viewport.clientWidth);
    const height = Math.max(1, viewport.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function requestLookLock() {
    const request = rendererCanvas.requestPointerLock?.();
    if (request && typeof request.catch === "function") {
      request.catch(() => {
        missionCopy.textContent = "Mouse look unavailable. Use the arrow keys to turn.";
      });
    }
  }

  deployButton.addEventListener("click", () => {
    if (state === "paused") {
      state = "playing";
      overlay.classList.add("hidden");
      missionStatus.textContent = "Hostiles in area";
      missionCopy.textContent = "Use cover. Confirm all hostile positions.";
    } else {
      resetMission();
    }
    requestLookLock();
    rendererCanvas.focus();
  });

  rendererCanvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || state !== "playing") return;
    requestLookLock();
    fire();
  });

  document.addEventListener("pointerlockchange", () => {
    rendererCanvas.classList.toggle("locked", document.pointerLockElement === rendererCanvas);
  });

  document.addEventListener("mousemove", (event) => {
    if (document.pointerLockElement !== rendererCanvas || state !== "playing") return;
    player.yaw -= event.movementX * 0.0022;
    lookPitch = clamp(lookPitch + event.movementY * 0.0014, -0.55, 0.72);
  });

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if ([" ", "arrowleft", "arrowright", "escape"].includes(key)) event.preventDefault();
    heldKeys.add(key);
    if (key === " " && state === "playing") fire();
    if (key === "escape" && state === "playing") {
      state = "paused";
      setOverlay("paused");
      document.exitPointerLock?.();
    }
    if (key === "r" && state !== "playing") {
      resetMission();
      requestLookLock();
    }
  });

  window.addEventListener("keyup", (event) => heldKeys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => heldKeys.clear());
  window.addEventListener("resize", resize);

  resetMission();
  setOverlay("briefing");
  state = "briefing";
  updateCamera();
  resize();
  window.requestAnimationFrame(frame);
}
