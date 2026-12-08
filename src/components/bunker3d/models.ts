import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ============================================================================
// Procedural "realistic" asset kit for the BUNKER 1v1 3D arena.
// Everything is built in real-world metres; callers scale groups as needed.
// Geometries are cached so 24+ pods share GPU buffers.
// ============================================================================

const geoCache = new Map<string, THREE.BufferGeometry>();

function cached<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  const hit = geoCache.get(key);
  if (hit) return hit as T;
  const g = make();
  geoCache.set(key, g);
  return g;
}

export function disposeModelCache() {
  geoCache.forEach((g) => g.dispose());
  geoCache.clear();
}

export function rbox(w: number, h: number, d: number, r = 0.02, seg?: number): THREE.BufferGeometry {
  const minDim = Math.min(w, h, d);
  const autoSeg = seg !== undefined ? seg : minDim < 0.026 ? 1 : minDim < 0.12 ? 2 : 3;
  const radius = Math.max(0.0005, Math.min(r, minDim / 2 - 0.0005));
  return cached(`rbox:${w}:${h}:${d}:${radius}:${autoSeg}`, () => new RoundedBoxGeometry(w, h, d, autoSeg, radius));
}

export function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------

function rand(seed: { v: number }) {
  seed.v = (seed.v * 16807) % 2147483647;
  return (seed.v - 1) / 2147483646;
}

export function createConcreteTexture(kind: 'floor' | 'wall'): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const seed = { v: kind === 'floor' ? 1337 : 4242 };

  ctx.fillStyle = kind === 'floor' ? '#1e2430' : '#242934';
  ctx.fillRect(0, 0, size, size);

  // Large cloudy blotches (architectural epoxy / poured concrete variation)
  for (let i = 0; i < 45; i++) {
    const x = rand(seed) * size;
    const y = rand(seed) * size;
    const r = 30 + rand(seed) * 110;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rand(seed) > 0.5;
    g.addColorStop(0, light ? 'rgba(95,112,140,0.09)' : 'rgba(4,7,14,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Subtle fine aggregate / brushed micro-grain (zero blocky pixel noise)
  for (let i = 0; i < 2400; i++) {
    const x = rand(seed) * size;
    const y = rand(seed) * size;
    const a = rand(seed) * 0.04;
    ctx.fillStyle = rand(seed) > 0.5 ? `rgba(195,210,235,${a})` : `rgba(0,0,0,${a * 1.2})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }

  if (kind === 'floor') {
    // High-precision broadcast studio floor plates + beveled expansion joints & recessed anchor rivets
    const step = 128;
    ctx.strokeStyle = 'rgba(4,6,11,0.55)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i <= size; i += step * 2) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(110,130,165,0.14)';
    ctx.lineWidth = 1;
    for (let i = step; i < size; i += step * 2) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    // Corner flush titanium deck bolts
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        for (const [ox, oy] of [
          [8, 8],
          [step - 8, 8],
          [8, step - 8],
          [step - 8, step - 8],
        ] as const) {
          ctx.fillStyle = 'rgba(6,9,16,0.75)';
          ctx.beginPath();
          ctx.arc(x + ox, y + oy, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(165,185,215,0.22)';
          ctx.beginPath();
          ctx.arc(x + ox - 0.5, y + oy - 0.5, 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else {
    // Board-formed concrete panels with tie holes (classic bunker look)
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y <= size; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    for (let x = 0; x <= size; x += 256) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 32; y < size; y += 64) {
      for (let x = 64; x < size; x += 128) {
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(160,170,185,0.18)';
        ctx.beginPath();
        ctx.arc(x - 0.8, y - 0.8, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Vertical water streaks
    for (let i = 0; i < 48; i++) {
      const x = rand(seed) * size;
      const len = 40 + rand(seed) * 200;
      const y = rand(seed) * size;
      const g = ctx.createLinearGradient(x, y, x, y + len);
      g.addColorStop(0, 'rgba(0,0,0,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 1.4 + rand(seed) * 1.6, len);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFloorRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const seed = { v: 7331 };

  // Semi-gloss dark epoxy centers (low value = glossy studio floor reflections)
  ctx.fillStyle = '#484848';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 32; i++) {
    const x = rand(seed) * size;
    const y = rand(seed) * size;
    const r = 20 + rand(seed) * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const rough = rand(seed) > 0.5;
    g.addColorStop(0, rough ? 'rgba(145,145,145,0.22)' : 'rgba(28,28,28,0.24)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Subtle brushed plate expansion seams
  ctx.strokeStyle = 'rgba(135,135,135,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Tangent-space normal map for obsidian bunker deck floor plates: beveled expansion joints,
 * diagonal structural micro-ribs, flush titanium corner bolts, and fine brushed metal grain.
 */
export function createStudioDeckNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const seed = { v: 9817 };

  // Flat tangent-space normal (0, 0, 1) -> rgb(128, 128, 255)
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, size, size);

  // Subtle anisotropic brushed titanium micro-grain
  for (let i = 0; i < 1200; i++) {
    const x = rand(seed) * size;
    const y = rand(seed) * size;
    ctx.fillStyle = rand(seed) > 0.5 ? 'rgba(146,132,255,0.12)' : 'rgba(110,124,255,0.12)';
    ctx.fillRect(x, y, 8, 1);
  }

  // Subtle diagonal technical panel micro-ribs inside plate centers
  ctx.strokeStyle = 'rgba(140,140,255,0.35)';
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += 64) {
    for (let x = 0; x < size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x + 14, y + 14);
      ctx.lineTo(x + 50, y + 50);
      ctx.stroke();
    }
  }

  // Crisp beveled expansion seams at 64px plate grid (highlight ridge + shadow groove)
  for (let p = 0; p < size; p += 64) {
    ctx.fillStyle = 'rgb(172,128,255)';
    ctx.fillRect(p, 0, 1.5, size);
    ctx.fillStyle = 'rgb(84,128,255)';
    ctx.fillRect(p + 1.5, 0, 1.5, size);

    ctx.fillStyle = 'rgb(128,172,255)';
    ctx.fillRect(0, p, size, 1.5);
    ctx.fillStyle = 'rgb(128,84,255)';
    ctx.fillRect(0, p + 1.5, size, 1.5);
  }

  // Recessed corner titanium bolt dimples
  for (let y = 0; y < size; y += 64) {
    for (let x = 0; x < size; x += 64) {
      for (const [ox, oy] of [
        [7, 7],
        [57, 7],
        [7, 57],
        [57, 57],
      ] as const) {
        ctx.fillStyle = 'rgb(96,96,245)';
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgb(164,164,255)';
        ctx.beginPath();
        ctx.arc(x + ox - 0.6, y + oy - 0.6, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Custom dual-tone broadcast studio environment scene for one-shot PMREM baking
 * (warm 24K gold key softboxes + cool cyber-cyan rim panels + obsidian studio dome).
 */
export function buildBunkerStudioEnvScene(): { scene: THREE.Scene; dispose: () => void } {
  const envScene = new THREE.Scene();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const domeGeo = new THREE.SphereGeometry(30, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({ color: '#060a14', side: THREE.BackSide });
  geos.push(domeGeo);
  mats.push(domeMat);
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const panels: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    size: [number, number];
    hex: string;
    mult: number;
  }> = [
    { pos: [0, 22, 4], rot: [Math.PI / 2, 0, 0], size: [16, 16], hex: '#ffe2a8', mult: 4.2 },
    { pos: [0, 14, -24], rot: [0, 0, 0], size: [18, 8], hex: '#f5a623', mult: 3.8 },
    { pos: [0, 16, 24], rot: [0, Math.PI, 0], size: [16, 7], hex: '#e2f1ff', mult: 3.2 },
    { pos: [-24, 11, 0], rot: [0, Math.PI / 2, 0], size: [18, 6], hex: '#ffb340', mult: 3.6 },
    { pos: [24, 11, 0], rot: [0, -Math.PI / 2, 0], size: [18, 6], hex: '#38bdf8', mult: 3.8 },
    { pos: [-14, 17, -14], rot: [Math.PI / 4, Math.PI / 4, 0], size: [10, 4], hex: '#fde68a', mult: 3.0 },
    { pos: [14, 17, -14], rot: [Math.PI / 4, -Math.PI / 4, 0], size: [10, 4], hex: '#60a5fa', mult: 3.2 },
    { pos: [0, -12, 0], rot: [-Math.PI / 2, 0, 0], size: [14, 10], hex: '#00f59b', mult: 2.0 },
  ];

  for (const p of panels) {
    const geo = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.hex).multiplyScalar(p.mult),
      side: THREE.DoubleSide,
    });
    geos.push(geo);
    mats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    envScene.add(mesh);
  }

  return {
    scene: envScene,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  g.addColorStop(0.5, 'rgba(0, 0, 0, 0.28)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createCarbonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#121418';
  ctx.fillRect(0, 0, 128, 128);
  const cell = 16;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 128; x += cell) {
      const horiz = ((x + y) / cell) % 2 === 0;
      const g = horiz
        ? ctx.createLinearGradient(x, y, x, y + cell)
        : ctx.createLinearGradient(x, y, x + cell, y);
      g.addColorStop(0, '#1b1e24');
      g.addColorStop(0.5, '#2c3039');
      g.addColorStop(1, '#15171c');
      ctx.fillStyle = g;
      ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLeatherBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle pebble leather grain
  const seed = { v: 9001 };
  for (let i = 0; i < 9000; i++) {
    const x = rand(seed) * 256;
    const y = rand(seed) * 256;
    ctx.fillStyle = rand(seed) > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Fine diamond quilting seams
  ctx.strokeStyle = 'rgba(20,20,20,0.55)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let k = -256; k <= 512; k += step) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(k, 256);
    ctx.lineTo(k + 256, 0);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

export interface BunkerMaterials {
  leather: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  aluminium: THREE.MeshStandardMaterial;
  blackMetal: THREE.MeshStandardMaterial;
  blackPlastic: THREE.MeshStandardMaterial;
  blackPlasticDouble: THREE.MeshStandardMaterial;
  softBlack: THREE.MeshStandardMaterial;
  carbon: THREE.MeshStandardMaterial;
  glossyWhite: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  trophyGold: THREE.MeshPhysicalMaterial;
  obsidianFacet: THREE.MeshPhysicalMaterial;
  marble: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  leatherGold: THREE.MeshStandardMaterial;
  leatherEmerald: THREE.MeshStandardMaterial;
  leatherBlue: THREE.MeshStandardMaterial;
  psGreen: THREE.MeshBasicMaterial;
  psRed: THREE.MeshBasicMaterial;
  psBlue: THREE.MeshBasicMaterial;
  psPink: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createBunkerMaterials(isMobile = false): BunkerMaterials {
  const carbonTex = createCarbonTexture();
  const leatherBump = createLeatherBumpTexture();
  const leatherOf = (hex: string) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      bumpMap: isMobile ? null : leatherBump,
      bumpScale: 0.006,
      roughness: 0.46,
      metalness: 0.05,
    });

  const mats: Omit<BunkerMaterials, 'dispose'> = {
    leather: leatherOf('#181b21'),
    chrome: new THREE.MeshStandardMaterial({ color: '#d5dbe3', metalness: 1, roughness: 0.14 }),
    aluminium: new THREE.MeshStandardMaterial({ color: '#949ca9', metalness: 0.92, roughness: 0.32 }),
    blackMetal: new THREE.MeshStandardMaterial({ color: '#15181e', metalness: 0.78, roughness: 0.38 }),
    blackPlastic: new THREE.MeshStandardMaterial({ color: '#0c0e12', metalness: 0.06, roughness: 0.44 }),
    blackPlasticDouble: new THREE.MeshStandardMaterial({
      color: '#0c0e12',
      metalness: 0.06,
      roughness: 0.44,
      side: THREE.DoubleSide,
    }),
    softBlack: new THREE.MeshStandardMaterial({ color: '#101216', metalness: 0, roughness: 0.85 }),
    carbon: new THREE.MeshStandardMaterial({
      map: carbonTex,
      bumpMap: isMobile ? null : carbonTex,
      bumpScale: 0.004,
      roughness: 0.28,
      metalness: 0.36,
    }),
    glossyWhite: new THREE.MeshStandardMaterial({
      color: '#cdd4e0',
      roughness: 0.26,
      metalness: 0.05,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: '#dda843',
      metalness: 0.95,
      roughness: 0.22,
    }),
    trophyGold: new THREE.MeshPhysicalMaterial({
      color: '#e5b244',
      metalness: 0.96,
      roughness: isMobile ? 0.2 : 0.24,
      clearcoat: isMobile ? 0 : 0.55,
      clearcoatRoughness: 0.2,
      envMapIntensity: isMobile ? 1.35 : 1.05,
    }),
    obsidianFacet: new THREE.MeshPhysicalMaterial({
      color: '#07090e',
      metalness: 0.2,
      roughness: 0.28,
      clearcoat: isMobile ? 0 : 0.65,
      clearcoatRoughness: 0.18,
      flatShading: true,
    }),
    marble: new THREE.MeshStandardMaterial({
      color: '#111622',
      roughness: 0.22,
      metalness: 0.34,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: '#d9ecff',
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    leatherGold: leatherOf('#c8922f'),
    leatherEmerald: leatherOf('#0f9f6e'),
    leatherBlue: leatherOf('#2b6fb6'),
    psGreen: new THREE.MeshBasicMaterial({ color: '#34d399', toneMapped: false }),
    psRed: new THREE.MeshBasicMaterial({ color: '#fb7185', toneMapped: false }),
    psBlue: new THREE.MeshBasicMaterial({ color: '#60a5fa', toneMapped: false }),
    psPink: new THREE.MeshBasicMaterial({ color: '#e879f9', toneMapped: false }),
  };

  return {
    ...mats,
    dispose: () => {
      carbonTex.dispose();
      leatherBump.dispose();
      Object.values(mats).forEach((m) => (m as THREE.Material).dispose());
    },
  };
}

/** Emissive-looking LED: colour pushed above 1.0 so the bloom pass picks it up. */
export function ledMaterial(hex: string, intensity = 2.4): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(hex).multiplyScalar(intensity),
    toneMapped: false,
  });
}

function enableShadows(obj: THREE.Object3D, cast: boolean, receive = true) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      const rad = m.geometry.boundingSphere?.radius ?? 0.1;
      // Skip tiny sub-4cm micro-parts (buttons, USB ports) from shadow-map casting
      m.castShadow = cast && rad >= 0.04;
      m.receiveShadow = receive;
    }
  });
}

/**
 * Collapses thousands of static unnamed opaque meshes across the arena into ~40 single-draw-call
 * merged BufferGeometries grouped by material, pruning redundant empty Group nodes so per-frame
 * CPU traversal & WebGL driver overhead drop by >95% with zero visual loss.
 */
export function batchStaticMeshes(
  scene: THREE.Scene,
  excludeRoots: Set<THREE.Object3D>,
  disposables: Array<{ dispose: () => void }>
): number {
  scene.updateMatrixWorld(true);

  const isExcluded = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (excludeRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  interface Bucket {
    mat: THREE.Material;
    cast: boolean;
    receive: boolean;
    geos: THREE.BufferGeometry[];
    meshes: THREE.Mesh[];
  }
  const buckets = new Map<string, Bucket>();

  scene.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if (!m.visible || m.name !== '' || isExcluded(m)) return;
    if (Array.isArray(m.material)) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent) return;

    const src = m.geometry;
    if (!src || !src.attributes.position) return;

    const g = src.clone();
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    g.applyMatrix4(m.matrixWorld);

    const count = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const attrName of Object.keys(g.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        g.deleteAttribute(attrName);
      }
    }

    const key = `${mat.uuid}:${m.castShadow ? 1 : 0}:${m.receiveShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat, cast: m.castShadow, receive: m.receiveShadow, geos: [], meshes: [] };
      buckets.set(key, b);
    }
    b.geos.push(g);
    b.meshes.push(m);
  });

  const batchedRoot = new THREE.Group();
  batchedRoot.name = 'staticBatchedWorld';
  batchedRoot.matrixAutoUpdate = false;
  let mergedCount = 0;

  buckets.forEach((b) => {
    if (b.geos.length < 2) {
      b.geos.forEach((g) => g.dispose());
      return;
    }
    // Preserve indexed vertex buffers whenever every geometry in the bucket is indexed (cuts VBO RAM 3x-6x!)
    const allIndexed = b.geos.every((geo) => geo.index !== null);
    const mergeInputs = allIndexed
      ? b.geos
      : b.geos.map((geo) => (geo.index ? geo.toNonIndexed() : geo));
    const merged = mergeGeometries(mergeInputs, false);
    mergeInputs.forEach((g) => g.dispose());
    b.geos.forEach((g) => g.dispose());
    if (!merged) return;
    disposables.push(merged);

    const batchedMesh = new THREE.Mesh(merged, b.mat);
    batchedMesh.castShadow = b.cast;
    batchedMesh.receiveShadow = b.receive;
    batchedMesh.matrixAutoUpdate = false;
    batchedMesh.frustumCulled = false;
    batchedRoot.add(batchedMesh);
    mergedCount++;

    for (const orig of b.meshes) {
      orig.parent?.remove(orig);
    }
  });

  const pruneEmpty = (parent: THREE.Object3D) => {
    for (let i = parent.children.length - 1; i >= 0; i--) {
      const ch = parent.children[i];
      if (excludeRoots.has(ch)) continue;
      pruneEmpty(ch);
      if (ch.type === 'Group' && ch.name === '' && ch.children.length === 0) {
        parent.remove(ch);
      }
    }
  };
  pruneEmpty(scene);

  scene.add(batchedRoot);
  return mergedCount;
}

// ---------------------------------------------------------------------------
// Racing-style esports chair (front faces +Z, ~1.5 m tall)
// Includes twin harness grommets, rear carbon-fiber spine armor & gold BUNKER badge!
// ---------------------------------------------------------------------------

function chairBackGeometry(): THREE.BufferGeometry {
  return cached('chairBackV2', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.27, 0);
    s.lineTo(0.27, 0);
    s.quadraticCurveTo(0.3, 0.32, 0.25, 0.6);
    s.quadraticCurveTo(0.21, 0.69, 0.165, 0.72);
    s.lineTo(0.165, 0.86);
    s.quadraticCurveTo(0.165, 0.96, 0.075, 0.965);
    s.lineTo(-0.075, 0.965);
    s.quadraticCurveTo(-0.165, 0.96, -0.165, 0.86);
    s.lineTo(-0.165, 0.72);
    s.quadraticCurveTo(-0.21, 0.69, -0.25, 0.6);
    s.quadraticCurveTo(-0.3, 0.32, -0.27, 0);

    // Twin racing harness pass-through slots
    for (const sx of [-1, 1]) {
      const hole = new THREE.Path();
      hole.absellipse(sx * 0.062, 0.785, 0.032, 0.02, 0, Math.PI * 2, false, 0);
      s.holes.push(hole);
    }

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.028,
      bevelSegments: 3,
      curveSegments: 14,
    });
    g.translate(0, 0, -0.035);
    return g;
  });
}

export function buildGamingChair(mats: BunkerMaterials, accent: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  // 5-star die-cast aluminium base with dual-wheel casters & chrome forks
  const hub = new THREE.Mesh(cached('chairHub', () => new THREE.CylinderGeometry(0.052, 0.068, 0.075, 20)), mats.aluminium);
  hub.position.y = 0.1;
  g.add(hub);
  const wheelGeo = cached('casterWheel', () => new THREE.CylinderGeometry(0.028, 0.028, 0.034, 16));
  const forkGeo = cached('casterFork', () => rbox(0.022, 0.035, 0.032, 0.006));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(rbox(0.31, 0.042, 0.058, 0.016), mats.aluminium);
    leg.position.set(Math.cos(a) * 0.16, 0.088, Math.sin(a) * 0.16);
    leg.rotation.y = -a;
    leg.rotation.z = 0.08;
    g.add(leg);

    const fork = new THREE.Mesh(forkGeo, mats.chrome);
    fork.position.set(Math.cos(a) * 0.305, 0.052, Math.sin(a) * 0.305);
    fork.rotation.y = -a;
    const wheel = new THREE.Mesh(wheelGeo, mats.blackPlastic);
    wheel.rotation.x = Math.PI / 2;
    wheel.rotation.z = a;
    wheel.position.set(Math.cos(a) * 0.31, 0.028, Math.sin(a) * 0.31);
    g.add(fork, wheel);
  }

  // Telescoping gas lift + chrome piston + tilt mechanism + side tension lever
  const sleeve = new THREE.Mesh(cached('liftSleeve', () => new THREE.CylinderGeometry(0.04, 0.046, 0.13, 20)), mats.blackPlastic);
  sleeve.position.y = 0.19;
  const piston = new THREE.Mesh(cached('liftPiston', () => new THREE.CylinderGeometry(0.026, 0.026, 0.2, 20)), mats.chrome);
  piston.position.y = 0.33;
  const mech = new THREE.Mesh(rbox(0.3, 0.048, 0.3, 0.015), mats.blackMetal);
  mech.position.y = 0.43;
  const lever = new THREE.Mesh(rbox(0.14, 0.012, 0.022, 0.005), mats.chrome);
  lever.position.set(-0.2, 0.43, 0.04);
  g.add(sleeve, piston, mech, lever);

  // Seat cushion with raised side bolsters & accent piping
  const seat = new THREE.Mesh(rbox(0.5, 0.1, 0.5, 0.045, 2), mats.leather);
  seat.position.set(0, 0.5, 0.02);
  g.add(seat);
  for (const sx of [-1, 1]) {
    const bolster = new THREE.Mesh(rbox(0.078, 0.135, 0.5, 0.034, 2), accent);
    bolster.position.set(sx * 0.27, 0.532, 0.02);
    g.add(bolster);
    // Steel side recline bracket covers
    const bracket = new THREE.Mesh(rbox(0.028, 0.16, 0.09, 0.01), mats.blackMetal);
    bracket.position.set(sx * 0.295, 0.56, -0.2);
    g.add(bracket);
  }
  const seatStripe = new THREE.Mesh(rbox(0.06, 0.012, 0.44, 0.005), accent);
  seatStripe.position.set(0, 0.552, 0.02);
  g.add(seatStripe);

  // Reclined sculpted backrest
  const backPivot = new THREE.Group();
  backPivot.position.set(0, 0.55, -0.22);
  backPivot.rotation.x = -0.14;
  const back = new THREE.Mesh(chairBackGeometry(), mats.leather);
  backPivot.add(back);

  const grommetGeo = cached('harnessGrommet', () => new THREE.TorusGeometry(0.03, 0.006, 10, 24));
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(rbox(0.04, 0.58, 0.012, 0.006), accent);
    stripe.position.set(sx * 0.1, 0.33, 0.068);
    backPivot.add(stripe);
    const wing = new THREE.Mesh(rbox(0.072, 0.52, 0.115, 0.032, 2), accent);
    wing.position.set(sx * 0.258, 0.31, 0.035);
    wing.rotation.z = sx * 0.06;
    backPivot.add(wing);

    // Chrome harness bezels on both front and rear of the strap cutouts
    for (const sz of [-0.062, 0.062]) {
      const grommet = new THREE.Mesh(grommetGeo, mats.chrome);
      grommet.scale.set(1.08, 0.68, 1);
      grommet.position.set(sx * 0.062, 0.785, sz);
      backPivot.add(grommet);
    }

    // Rear accent vertical ribs (visible right in front of POD_POV camera!)
    const rearRib = new THREE.Mesh(rbox(0.024, 0.48, 0.012, 0.005), accent);
    rearRib.position.set(sx * 0.135, 0.38, -0.066);
    backPivot.add(rearRib);
  }

  // Sculpted Rear Carbon-Fiber Exoskeleton Spine + Brushed Gold BUNKER Crest Plate
  const rearSpine = new THREE.Mesh(rbox(0.22, 0.56, 0.018, 0.008), mats.carbon);
  rearSpine.position.set(0, 0.37, -0.065);
  const rearGoldBadge = new THREE.Mesh(rbox(0.13, 0.032, 0.008, 0.003), mats.gold);
  rearGoldBadge.position.set(0, 0.885, -0.066);
  backPivot.add(rearSpine, rearGoldBadge);

  const headPillow = new THREE.Mesh(rbox(0.22, 0.1, 0.07, 0.034, 2), mats.leather);
  headPillow.position.set(0, 0.69, 0.08);
  const pillowBadge = new THREE.Mesh(rbox(0.08, 0.022, 0.006, 0.002), mats.gold);
  pillowBadge.position.set(0, 0.69, 0.116);
  const lumbar = new THREE.Mesh(rbox(0.3, 0.13, 0.07, 0.034, 2), mats.leather);
  lumbar.position.set(0, 0.2, 0.08);
  backPivot.add(headPillow, pillowBadge, lumbar);
  g.add(backPivot);

  // 4D armrests with chrome height-release buttons
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(rbox(0.045, 0.22, 0.06, 0.015), mats.blackMetal);
    post.position.set(sx * 0.31, 0.6, -0.04);
    const chromeInsert = new THREE.Mesh(rbox(0.034, 0.09, 0.046, 0.01), mats.chrome);
    chromeInsert.position.set(sx * 0.31, 0.67, -0.04);
    const pad = new THREE.Mesh(rbox(0.09, 0.034, 0.27, 0.015, 2), mats.softBlack);
    pad.position.set(sx * 0.31, 0.725, 0.0);
    g.add(post, chromeInsert, pad);
  }

  enableShadows(g, true);
  return g;
}

// ---------------------------------------------------------------------------
// Gaming desk (player sits on the -Z side, so the front edge faces -Z)
// Includes stitched RGB XL deskmat, cable management grommet & cup coaster!
// ---------------------------------------------------------------------------

export function buildGamingDesk(
  mats: BunkerMaterials,
  led: THREE.Material,
  width = 1.4,
  depth = 0.72
): THREE.Group {
  const g = new THREE.Group();
  const topGeo = cached(`deskTop:${width}:${depth}`, () => {
    const geo = new THREE.ExtrudeGeometry(roundedRectShape(width, depth, 0.07), {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 3,
      curveSegments: 12,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  });
  const top = new THREE.Mesh(topGeo, mats.carbon);
  top.position.y = 0.72;
  g.add(top);

  // XL Pro Esports Desk Mat + Glowing Stitched RGB Perimeter Trim
  const mw = width * 0.76;
  const md = depth * 0.54;
  const mz = -depth * 0.14;
  const mat = new THREE.Mesh(rbox(mw, 0.005, md, 0.002), mats.softBlack);
  mat.position.set(0, 0.759, mz);
  const matGlowFront = new THREE.Mesh(rbox(mw, 0.004, 0.004, 0.001), led);
  matGlowFront.position.set(0, 0.761, mz - md / 2);
  const matGlowBack = new THREE.Mesh(rbox(mw, 0.004, 0.004, 0.001), led);
  matGlowBack.position.set(0, 0.761, mz + md / 2);
  g.add(mat, matGlowFront, matGlowBack);

  // Brushed Aluminium Cable Management Grommet + Under-desk Cable Tray
  const grommet = new THREE.Mesh(cached('deskGrommet', () => new THREE.CylinderGeometry(0.036, 0.036, 0.008, 24)), mats.aluminium);
  grommet.position.set(0, 0.758, depth * 0.28);
  const grommetHole = new THREE.Mesh(cached('deskGrommetHole', () => new THREE.CylinderGeometry(0.024, 0.024, 0.01, 20)), mats.blackPlastic);
  grommetHole.position.set(0, 0.759, depth * 0.28);
  const cableTray = new THREE.Mesh(rbox(width * 0.55, 0.055, 0.12, 0.012), mats.blackMetal);
  cableTray.position.set(0, 0.67, depth * 0.24);
  g.add(grommet, grommetHole, cableTray);

  // Sculpted Z-frame / Dual-column heavy steel legs with gussets & leveling feet
  for (const sx of [-1, 1]) {
    const lx = sx * (width / 2 - 0.13);
    const upright = new THREE.Mesh(rbox(0.072, 0.7, 0.085, 0.018), mats.blackMetal);
    upright.position.set(lx, 0.36, 0.08);
    const legAccent = new THREE.Mesh(rbox(0.01, 0.46, 0.012, 0.004), led);
    legAccent.position.set(lx + sx * 0.038, 0.38, 0.08);
    const foot = new THREE.Mesh(rbox(0.078, 0.042, depth * 0.92, 0.015), mats.blackMetal);
    foot.position.set(lx, 0.021, 0.0);
    g.add(upright, legAccent, foot);
  }
  const crossbar = new THREE.Mesh(rbox(width - 0.3, 0.05, 0.05, 0.012), mats.blackMetal);
  crossbar.position.set(0, 0.62, 0.18);
  g.add(crossbar);

  // Underglow LED strip on the player-facing edge + back light bar
  const ledFront = new THREE.Mesh(rbox(width - 0.12, 0.012, 0.012, 0.004), led);
  ledFront.position.set(0, 0.7, -depth / 2 + 0.04);
  const ledBack = new THREE.Mesh(rbox(width - 0.2, 0.01, 0.01, 0.004), led);
  ledBack.position.set(0, 0.7, depth / 2 - 0.04);
  g.add(ledFront, ledBack);

  enableShadows(g, true);
  return g;
}

// ---------------------------------------------------------------------------
// Curved gaming monitor (screen faces +Z), bottom of V-wing stand at y = 0
// Includes rear CoreSync RGB turbine ring + cylindrical riser + V-tripod base!
// ---------------------------------------------------------------------------

function bentPlane(w: number, h: number, curveR: number, key: string, segs = 40): THREE.BufferGeometry {
  return cached(key, () => {
    const g = new THREE.PlaneGeometry(w, h, segs, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const a = x / curveR;
      pos.setX(i, Math.sin(a) * curveR);
      pos.setZ(i, curveR - Math.cos(a) * curveR);
    }
    g.computeVertexNormals();
    return g;
  });
}

export function buildCurvedMonitor(
  mats: BunkerMaterials,
  screenMat: THREE.Material,
  w = 0.84,
  h = 0.44,
  curveR = 1.45,
  rearLed?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const screenY = 0.52;

  const screen = new THREE.Mesh(bentPlane(w, h, curveR, `scr:${w}:${h}:${curveR}`), screenMat);
  screen.name = 'podScreen';
  screen.position.set(0, screenY, 0);
  const bezel = new THREE.Mesh(bentPlane(w + 0.02, h + 0.022, curveR, `bez:${w}:${h}:${curveR}`), mats.blackPlastic);
  bezel.position.set(0, screenY - 0.001, -0.004);
  const chinBar = new THREE.Mesh(bentPlane(w + 0.022, 0.018, curveR, `chin:${w}:${curveR}`), mats.blackMetal);
  chinBar.position.set(0, screenY - h / 2 - 0.008, 0.001);
  const shell = new THREE.Mesh(
    bentPlane(w + 0.02, h + 0.022, curveR, `bez:${w}:${h}:${curveR}`),
    mats.blackPlasticDouble
  );
  shell.position.set(0, screenY - 0.001, -0.028);

  // Sculpted rear CoreSync turbine hub + glowing RGB ring (visible from behind!)
  const hubCyl = new THREE.Mesh(
    cached('monRearHub', () => new THREE.CylinderGeometry(0.105, 0.12, 0.042, 32)),
    mats.blackMetal
  );
  hubCyl.rotation.x = Math.PI / 2;
  hubCyl.position.set(0, screenY, -0.048);
  const coreRing = new THREE.Mesh(
    cached('monCoreRing', () => new THREE.TorusGeometry(0.108, 0.006, 8, 48)),
    rearLed ?? mats.psBlue
  );
  coreRing.position.set(0, screenY, -0.07);
  g.add(screen, bezel, chinBar, shell, hubCyl, coreRing);

  // Cylindrical die-cast aluminium stand column + gold cable-pass ring + swept V-wing feet
  const column = new THREE.Mesh(
    cached('monColumn', () => new THREE.CylinderGeometry(0.022, 0.028, 0.42, 20)),
    mats.aluminium
  );
  column.position.set(0, 0.22, -0.095);
  column.rotation.x = -0.08;
  const cableRing = new THREE.Mesh(
    cached('monCableRing', () => new THREE.TorusGeometry(0.03, 0.005, 8, 24)),
    mats.gold
  );
  cableRing.position.set(0, 0.13, -0.088);
  const vesaArm = new THREE.Mesh(rbox(0.05, 0.05, 0.06, 0.012), mats.blackMetal);
  vesaArm.position.set(0, screenY - 0.04, -0.082);
  g.add(column, cableRing, vesaArm);

  // Swept V-shaped aluminium legs
  for (const sx of [-1, 1]) {
    const vLeg = new THREE.Mesh(rbox(0.24, 0.014, 0.028, 0.006), mats.aluminium);
    vLeg.position.set(sx * 0.105, 0.009, -0.035);
    vLeg.rotation.y = sx * -0.46;
    g.add(vLeg);
  }
  const rearSpur = new THREE.Mesh(rbox(0.036, 0.014, 0.11, 0.006), mats.aluminium);
  rearSpur.position.set(0, 0.009, -0.13);
  g.add(rearSpur);

  enableShadows(g, true);
  screen.receiveShadow = false;
  return g;
}

// ---------------------------------------------------------------------------
// PlayStation 5 Pro (vertical) with aerodynamic side gills, front USB-C & blue light strips
// ---------------------------------------------------------------------------

export function buildPS5(mats: BunkerMaterials, ledBlue: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(rbox(0.068, 0.375, 0.242, 0.02), mats.blackPlastic);
  core.position.y = 0.208;
  g.add(core);

  const wingGeo = cached('ps5Wing', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.13, 0.0);
    s.lineTo(0.115, 0.0);
    s.quadraticCurveTo(0.145, 0.2, 0.125, 0.4);
    s.quadraticCurveTo(0.0, 0.43, -0.135, 0.405);
    s.quadraticCurveTo(-0.105, 0.2, -0.13, 0.0);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: 12,
    });
    geo.rotateY(Math.PI / 2);
    return geo;
  });

  const gillGeo = rbox(0.016, 0.0045, 0.258, 0.0015);
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, mats.glossyWhite);
    wing.position.set(sx * 0.05 - 0.006, 0.012, 0);
    g.add(wing);

    // Signature PS5 Pro triple black aerodynamic side gill stripes!
    for (const gy of [0.195, 0.208, 0.221]) {
      const gill = new THREE.Mesh(gillGeo, mats.blackPlastic);
      gill.position.set(sx * 0.053, gy, 0.002);
      gill.rotation.x = -0.08;
      g.add(gill);
    }

    const strip = new THREE.Mesh(rbox(0.004, 0.33, 0.004, 0.0015), ledBlue);
    strip.position.set(sx * 0.036, 0.21, 0.12);
    g.add(strip);
  }

  // Front Dual USB-C ports + power micro-indicator on central glossy spine (+Z front edge)
  for (const uy of [0.095, 0.122]) {
    const usbc = new THREE.Mesh(rbox(0.012, 0.004, 0.004, 0.001), mats.chrome);
    usbc.position.set(0, uy, 0.122);
    g.add(usbc);
  }
  const pwrBtn = new THREE.Mesh(rbox(0.004, 0.018, 0.004, 0.001), ledBlue);
  pwrBtn.position.set(0, 0.062, 0.122);
  g.add(pwrBtn);

  // Chrome & matte-black vertical ring stand
  const standRing = new THREE.Mesh(
    cached('ps5ChromeRing', () => new THREE.CylinderGeometry(0.072, 0.075, 0.008, 28)),
    mats.chrome
  );
  standRing.position.y = 0.004;
  const standPillar = new THREE.Mesh(
    cached('ps5Stand', () => new THREE.CylinderGeometry(0.054, 0.06, 0.014, 24)),
    mats.blackPlastic
  );
  standPillar.position.y = 0.011;
  g.add(standRing, standPillar);

  enableShadows(g, true);
  return g;
}

// ---------------------------------------------------------------------------
// Realistic Sony PS5 DualSense controller tilted on a Charging Dock
// Local convention: +Z = handles toward player, -Z = triggers/USB-C toward monitor,
// -X = left wing (D-pad), +X = right wing (action buttons), +Y = face up.
// ---------------------------------------------------------------------------

function dualSenseWhiteShellGeo(): THREE.BufferGeometry {
  return cached('dsWhiteShellV2', () => {
    // 2D shape (x, y_s): after rotateX(-PI/2), z = -y_s (so y_s < 0 becomes +Z handles toward player)
    const s = new THREE.Shape();
    s.moveTo(0, 0.052);
    s.bezierCurveTo(0.034, 0.052, 0.056, 0.05, 0.072, 0.038);
    s.bezierCurveTo(0.088, 0.025, 0.096, 0.0, 0.095, -0.028);
    s.bezierCurveTo(0.094, -0.05, 0.086, -0.072, 0.073, -0.075);
    s.bezierCurveTo(0.06, -0.077, 0.053, -0.06, 0.047, -0.036);
    s.bezierCurveTo(0.043, -0.022, 0.036, -0.018, 0.024, -0.018);
    s.lineTo(-0.024, -0.018);
    s.bezierCurveTo(-0.036, -0.018, -0.043, -0.022, -0.047, -0.036);
    s.bezierCurveTo(-0.053, -0.06, -0.06, -0.077, -0.073, -0.075);
    s.bezierCurveTo(-0.086, -0.072, -0.094, -0.05, -0.095, -0.028);
    s.bezierCurveTo(-0.096, 0.0, -0.088, 0.025, -0.072, 0.038);
    s.bezierCurveTo(-0.056, 0.05, -0.034, 0.052, 0, 0.052);

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 3,
      curveSegments: 14,
    });
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

function dualSenseBlackTrimGeo(): THREE.BufferGeometry {
  return cached('dsBlackTrimV2', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.046, 0.004);
    s.lineTo(0.046, 0.004);
    s.bezierCurveTo(0.054, -0.012, 0.06, -0.048, 0.066, -0.071);
    s.bezierCurveTo(0.056, -0.072, 0.049, -0.052, 0.043, -0.026);
    s.bezierCurveTo(0.038, -0.016, 0.028, -0.015, 0, -0.015);
    s.bezierCurveTo(-0.028, -0.015, -0.038, -0.016, -0.043, -0.026);
    s.bezierCurveTo(-0.049, -0.052, -0.056, -0.072, -0.066, -0.071);
    s.bezierCurveTo(-0.06, -0.048, -0.054, -0.012, -0.046, 0.004);

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 12,
    });
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

function dualSenseTouchpadGeo(): THREE.BufferGeometry {
  return cached('dsTouchpadV2', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.035, 0.048);
    s.lineTo(0.035, 0.048);
    s.quadraticCurveTo(0.038, 0.048, 0.036, 0.042);
    s.lineTo(0.029, 0.012);
    s.quadraticCurveTo(0.027, 0.007, 0.021, 0.007);
    s.lineTo(-0.021, 0.007);
    s.quadraticCurveTo(-0.027, 0.007, -0.029, 0.012);
    s.lineTo(-0.036, 0.042);
    s.quadraticCurveTo(-0.038, 0.048, -0.035, 0.048);

    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.005,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
      curveSegments: 10,
    });
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

export function buildController(mats: BunkerMaterials, ledBlue: THREE.Material): THREE.Group {
  const root = new THREE.Group();

  // 1. Sony DualSense Charging Dock Base (keeps controller angled towards the player!)
  const dockBase = new THREE.Mesh(rbox(0.092, 0.018, 0.125, 0.007, 3), mats.blackPlastic);
  dockBase.position.set(0, 0.009, 0.005);
  root.add(dockBase);
  for (const sx of [-1, 1]) {
    const dockWing = new THREE.Mesh(rbox(0.013, 0.026, 0.112, 0.005, 3), mats.glossyWhite);
    dockWing.position.set(sx * 0.045, 0.015, 0.005);
    root.add(dockWing);
  }
  const dockStatusPip = new THREE.Mesh(rbox(0.024, 0.003, 0.004, 0.001), ledBlue);
  dockStatusPip.position.set(0, 0.018, 0.066);
  root.add(dockStatusPip);

  // 2. Sculpted DualSense Controller resting at an ergonomic 34° display angle facing +Z (player/camera)
  const pad = new THREE.Group();
  pad.position.set(0, 0.056, 0.006);
  pad.rotation.x = 0.59;

  const whiteShell = new THREE.Mesh(dualSenseWhiteShellGeo(), mats.glossyWhite);
  pad.add(whiteShell);

  const blackTrim = new THREE.Mesh(dualSenseBlackTrimGeo(), mats.blackPlastic);
  blackTrim.position.set(0, 0.005, 0.002);
  pad.add(blackTrim);

  // Ergonomic palm swell underside along both horns
  const palmGeo = cached('dsPalmSwell', () => new THREE.CapsuleGeometry(0.016, 0.048, 8, 16));
  for (const sx of [-1, 1]) {
    const palm = new THREE.Mesh(palmGeo, mats.blackPlastic);
    palm.position.set(sx * 0.068, 0.0, 0.036);
    palm.rotation.set(Math.PI / 2 - 0.12, 0, sx * 0.24);
    pad.add(palm);

    // L1/R1 bumpers + sculpted L2/R2 adaptive triggers on -Z edge
    const bumper = new THREE.Mesh(rbox(0.032, 0.009, 0.012, 0.003), mats.blackPlastic);
    bumper.position.set(sx * 0.056, 0.018, -0.051);
    bumper.rotation.y = sx * -0.22;
    const trigger = new THREE.Mesh(rbox(0.028, 0.018, 0.018, 0.005), mats.blackPlastic);
    trigger.position.set(sx * 0.056, 0.004, -0.056);
    trigger.rotation.set(0.35, sx * -0.22, 0);
    pad.add(bumper, trigger);
  }

  // Trapezoidal DualSense Touchpad + Iconic Glowing Cyan/Blue Side Lightbars
  const touchpad = new THREE.Mesh(dualSenseTouchpadGeo(), mats.glossyWhite);
  touchpad.position.set(0, 0.029, 0);
  pad.add(touchpad);

  for (const sx of [-1, 1]) {
    const lightStrip = new THREE.Mesh(rbox(0.0035, 0.003, 0.039, 0.001), ledBlue);
    lightStrip.position.set(sx * 0.0355, 0.031, -0.027);
    lightStrip.rotation.y = sx * -0.19;
    pad.add(lightStrip);
  }
  const bottomLight = new THREE.Mesh(rbox(0.044, 0.0025, 0.0025, 0.001), ledBlue);
  bottomLight.position.set(0, 0.031, -0.006);
  pad.add(bottomLight);

  // Symmetrical Analog Thumbsticks with concave rubberized caps & textured outer rim
  const domeGeo = cached('dsDome', () => new THREE.SphereGeometry(0.013, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55));
  const stemGeo = cached('dsStem', () => new THREE.CylinderGeometry(0.0045, 0.0055, 0.012, 14));
  const capGeo = cached('dsCap', () => new THREE.CylinderGeometry(0.012, 0.0105, 0.005, 22));
  const rimGeo = cached('dsRim', () => new THREE.TorusGeometry(0.0112, 0.002, 8, 24));
  for (const sx of [-1, 1]) {
    const sxPos = sx * 0.031;
    const szPos = 0.008;
    const dome = new THREE.Mesh(domeGeo, mats.blackPlastic);
    dome.position.set(sxPos, 0.024, szPos);
    const stem = new THREE.Mesh(stemGeo, mats.blackPlastic);
    stem.position.set(sxPos, 0.034, szPos);
    const cap = new THREE.Mesh(capGeo, mats.softBlack);
    cap.position.set(sxPos, 0.041, szPos);
    const rim = new THREE.Mesh(rimGeo, mats.blackPlastic);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(sxPos, 0.0435, szPos);
    pad.add(dome, stem, cap, rim);
  }

  // Left Wing D-Pad (4 crystal-grey directional keys)
  const dpadH = new THREE.Mesh(rbox(0.026, 0.005, 0.0085, 0.002), mats.aluminium);
  dpadH.position.set(-0.062, 0.031, -0.014);
  const dpadV = new THREE.Mesh(rbox(0.0085, 0.005, 0.026, 0.002), mats.aluminium);
  dpadV.position.set(-0.062, 0.031, -0.014);
  pad.add(dpadH, dpadV);

  // Right Wing Action Buttons (Triangle=Green, Circle=Red, Cross=Blue, Square=Pink in PlayStation diamond pattern!)
  const btnGeo = cached('dsFaceBtn', () => new THREE.CylinderGeometry(0.0052, 0.0054, 0.005, 16));
  const pipRingGeo = cached('dsSymbolRing', () => new THREE.TorusGeometry(0.0028, 0.0008, 6, 16));
  const faceButtons: Array<[number, number, THREE.Material]> = [
    [0, -0.0115, mats.psGreen], // Triangle (top)
    [0.0115, 0, mats.psRed], // Circle (right)
    [0, 0.0115, mats.psBlue], // Cross (bottom)
    [-0.0115, 0, mats.psPink], // Square (left)
  ];
  for (const [bx, bz, symMat] of faceButtons) {
    const btn = new THREE.Mesh(btnGeo, mats.glossyWhite);
    btn.position.set(0.062 + bx, 0.031, -0.014 + bz);
    const sym = new THREE.Mesh(pipRingGeo, symMat);
    sym.rotation.x = Math.PI / 2;
    sym.position.set(0.062 + bx, 0.034, -0.014 + bz);
    pad.add(btn, sym);
  }

  // Create & Options pill buttons flanking the touchpad
  for (const sx of [-1, 1]) {
    const optBtn = new THREE.Mesh(rbox(0.004, 0.004, 0.009, 0.0015), mats.aluminium);
    optBtn.position.set(sx * 0.043, 0.031, -0.038);
    optBtn.rotation.y = sx * -0.22;
    pad.add(optBtn);
  }

  // Center PlayStation emblem button + mute indicator + speaker micro-dots
  const psBtn = new THREE.Mesh(cached('dsPsBtn', () => new THREE.CylinderGeometry(0.005, 0.005, 0.004, 16)), mats.chrome);
  psBtn.position.set(0, 0.03, 0.009);
  const muteBtn = new THREE.Mesh(rbox(0.008, 0.003, 0.003, 0.001), mats.gold);
  muteBtn.position.set(0, 0.03, 0.018);
  const spkBar = new THREE.Mesh(rbox(0.016, 0.002, 0.004, 0.0008), mats.blackPlastic);
  spkBar.position.set(0, 0.0305, 0.001);
  pad.add(psBtn, muteBtn, spkBar);

  root.add(pad);
  enableShadows(root, true);
  return root;
}

// ---------------------------------------------------------------------------
// Compact 65% Mechanical Esports Keyboard + Ultralight Wireless Mouse + Tumbler
// (Player sits on +Z side in local desk coords before 180° station flip; here we
// place items directly in station coords where player sits at -Z looking towards +Z)
// ---------------------------------------------------------------------------

export function buildProDeskPeripherals(mats: BunkerMaterials, led: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  // 1. 65% Custom Anodized Mechanical Keyboard (on right-left ergonomic side of DualSense)
  const kb = new THREE.Group();
  kb.position.set(0.18, 0.0, 0.29);
  kb.rotation.y = 0.14;
  const kbCase = new THREE.Mesh(rbox(0.29, 0.018, 0.105, 0.005), mats.blackMetal);
  kbCase.position.y = 0.01;
  kbCase.rotation.x = -0.07; // sloped towards player at -Z
  const kbGlow = new THREE.Mesh(rbox(0.276, 0.004, 0.092, 0.002), led);
  kbGlow.position.y = 0.019;
  kbGlow.rotation.x = -0.07;
  // Sculpted dark keycap rows + accent ESC & Spacebar
  for (let row = 0; row < 4; row++) {
    const rz = -0.033 + row * 0.022;
    const ry = 0.023 - row * 0.0015;
    const keyRow = new THREE.Mesh(rbox(0.268, 0.007, 0.017, 0.002), mats.blackPlastic);
    keyRow.position.set(0, ry, rz);
    kb.add(keyRow);
  }
  const spaceKey = new THREE.Mesh(rbox(0.11, 0.008, 0.017, 0.002), mats.gold);
  spaceKey.position.set(-0.01, 0.02, -0.034);
  const escKey = new THREE.Mesh(rbox(0.018, 0.008, 0.017, 0.002), mats.psRed);
  escKey.position.set(0.124, 0.024, 0.033);
  kb.add(kbCase, kbGlow, spaceKey, escKey);
  g.add(kb);

  // 2. Ultralight Ergonomic Wireless Gaming Mouse (at x = -0.39, player's right hand!)
  const mouse = new THREE.Group();
  mouse.position.set(-0.39, 0.0, 0.28);
  mouse.rotation.y = -0.08;
  const mouseBody = new THREE.Mesh(
    cached('proMouseBody', () => new THREE.SphereGeometry(0.032, 20, 14)),
    mats.glossyWhite
  );
  mouseBody.scale.set(0.95, 0.58, 1.85);
  mouseBody.position.y = 0.014;
  const scrollWheel = new THREE.Mesh(
    cached('proMouseWheel', () => new THREE.CylinderGeometry(0.006, 0.006, 0.004, 14)),
    mats.blackPlastic
  );
  scrollWheel.rotation.z = Math.PI / 2;
  scrollWheel.position.set(0, 0.031, 0.022);
  const mouseTailLed = new THREE.Mesh(rbox(0.024, 0.003, 0.006, 0.001), led);
  mouseTailLed.position.set(0, 0.006, -0.052);
  mouse.add(mouseBody, scrollWheel, mouseTailLed);
  g.add(mouse);

  // 3. Matte-Black BUNKER Insulated Tumbler with Brushed Gold Collar
  const cup = new THREE.Group();
  cup.position.set(0.56, 0.0, 0.24);
  const coaster = new THREE.Mesh(
    cached('tumblerCoaster', () => new THREE.CylinderGeometry(0.048, 0.05, 0.004, 24)),
    mats.blackMetal
  );
  coaster.position.y = 0.002;
  const body = new THREE.Mesh(
    cached('tumblerBody', () => new THREE.CylinderGeometry(0.038, 0.031, 0.145, 24)),
    mats.blackPlastic
  );
  body.position.y = 0.075;
  const goldBand = new THREE.Mesh(
    cached('tumblerBand', () => new THREE.CylinderGeometry(0.0386, 0.0382, 0.016, 24)),
    mats.gold
  );
  goldBand.position.y = 0.115;
  const lid = new THREE.Mesh(
    cached('tumblerLid', () => new THREE.CylinderGeometry(0.039, 0.039, 0.012, 24)),
    mats.chrome
  );
  lid.position.y = 0.152;
  cup.add(coaster, body, goldBand, lid);
  g.add(cup);

  // 4. Neat Braided USB-C Cable from DualSense Dock into Desk Cable Grommet
  const cord = new THREE.Mesh(rbox(0.0045, 0.0045, 0.19, 0.002), mats.blackPlastic);
  cord.position.set(-0.115, 0.003, 0.36);
  cord.rotation.y = -0.52;
  g.add(cord);

  enableShadows(g, true);
  return g;
}

// ---------------------------------------------------------------------------
// 3D Football Goal with Posts, Crossbar, Rear Stanchions & Translucent Net
// (Goal mouth faces +X by default; width along Z = 2.4m, height = 0.95m, depth = 0.65m)
// ---------------------------------------------------------------------------

export function buildMiniGoal(mats: BunkerMaterials, netMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const W = 2.35;
  const H = 0.92;
  const D = 0.62;
  const postR = 0.028;
  const diagLen = Math.hypot(D, H);

  const vPostGeo = cached('goalPostV', () => new THREE.CylinderGeometry(postR, postR, H, 16));
  const crossbarGeo = cached('goalCrossbar', () => new THREE.CylinderGeometry(postR, postR, W + postR * 2, 16));
  const backBarGeo = cached('goalBackBar', () => new THREE.CylinderGeometry(postR * 0.65, postR * 0.65, W, 12));
  const depthBarGeo = cached('goalDepthBar', () => new THREE.CylinderGeometry(postR * 0.65, postR * 0.65, D, 12));
  const diagGeo = cached('goalDiagV2', () => new THREE.CylinderGeometry(postR * 0.6, postR * 0.6, diagLen, 12));
  const sideTriGeo = cached('goalSideNetTri', () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0, H);
    s.lineTo(-D, 0);
    s.closePath();
    return new THREE.ShapeGeometry(s, 4);
  });

  for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(vPostGeo, mats.glossyWhite);
    post.position.set(0, H / 2, (sz * W) / 2);
    const botDepth = new THREE.Mesh(depthBarGeo, mats.aluminium);
    botDepth.rotation.z = Math.PI / 2;
    botDepth.position.set(-D / 2, 0.02, (sz * W) / 2);
    const diag = new THREE.Mesh(diagGeo, mats.aluminium);
    diag.position.set(-D / 2, H / 2, (sz * W) / 2);
    diag.rotation.z = -Math.atan2(D, H);
    const sideNet = new THREE.Mesh(sideTriGeo, netMat);
    sideNet.position.set(0, 0, (sz * W) / 2);
    g.add(post, botDepth, diag, sideNet);
  }
  const crossbar = new THREE.Mesh(crossbarGeo, mats.glossyWhite);
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(0, H, 0);
  const backGroundBar = new THREE.Mesh(backBarGeo, mats.aluminium);
  backGroundBar.rotation.x = Math.PI / 2;
  backGroundBar.position.set(-D, 0.02, 0);
  g.add(crossbar, backGroundBar);

  const slopePlane = new THREE.Mesh(
    cached('goalSlopeNetV2', () => {
      const p = new THREE.PlaneGeometry(diagLen, W, 8, 18);
      p.rotateX(-Math.PI / 2);
      return p;
    }),
    netMat
  );
  slopePlane.position.set(-D / 2, H / 2, 0);
  slopePlane.rotation.z = Math.atan2(H, D);
  g.add(slopePlane);

  return g;
}

// ---------------------------------------------------------------------------
// 19-inch AI Auto-VAR GPU Server Rack & Broadcast Replay Switcher Console
// ---------------------------------------------------------------------------

export function buildServerRack(
  mats: BunkerMaterials,
  greenLed: THREE.Material,
  blueLed: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  // Outer steel cabinet (0.68w x 2.05h x 0.78d)
  const cabinet = new THREE.Mesh(rbox(0.68, 2.05, 0.78, 0.025, 3), mats.blackMetal);
  cabinet.position.y = 1.025;
  g.add(cabinet);

  // Dark smoked glass front door frame
  const doorGlass = new THREE.Mesh(rbox(0.58, 1.88, 0.012, 0.005), mats.glass);
  doorGlass.position.set(0, 1.04, 0.395);
  g.add(doorGlass);

  // 7 Rack-mount AI GPU Blade Units with illuminated status bars
  const bladeGeo = rbox(0.54, 0.19, 0.04, 0.008);
  const ledStripGeo = rbox(0.18, 0.012, 0.008, 0.002);
  const pipGeo = rbox(0.014, 0.014, 0.008, 0.002);
  for (let u = 0; u < 7; u++) {
    const by = 0.3 + u * 0.245;
    const blade = new THREE.Mesh(bladeGeo, mats.blackPlastic);
    blade.position.set(0, by, 0.365);
    const bar = new THREE.Mesh(ledStripGeo, u % 2 === 0 ? blueLed : greenLed);
    bar.position.set(-0.14, by + 0.03, 0.388);
    for (let p = 0; p < 3; p++) {
      const pip = new THREE.Mesh(pipGeo, p === 0 ? greenLed : p === 1 ? blueLed : mats.psRed);
      pip.position.set(0.14 + p * 0.035, by, 0.388);
      g.add(pip);
    }
    g.add(blade, bar);
  }

  enableShadows(g, true);
  return g;
}

export function buildBroadcastSwitcher(
  mats: BunkerMaterials,
  goldLed: THREE.Material,
  blueLed: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(rbox(0.56, 0.045, 0.24, 0.012), mats.blackMetal);
  deck.position.y = 0.024;
  deck.rotation.x = 0.14;
  g.add(deck);

  // Illuminated replay macro buttons grid
  const keyGeo = rbox(0.026, 0.012, 0.022, 0.003);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      const m = (r + c) % 3 === 0 ? goldLed : (r + c) % 2 === 0 ? blueLed : mats.psGreen;
      const k = new THREE.Mesh(keyGeo, m);
      k.position.set(-0.2 + c * 0.038, 0.048 - r * 0.007, -0.05 + r * 0.045);
      g.add(k);
    }
  }

  // Broadcast T-bar replay speed fader + Aluminium Jog/Shuttle Wheel
  const tSlot = new THREE.Mesh(rbox(0.012, 0.008, 0.11, 0.002), mats.blackPlastic);
  tSlot.position.set(0.14, 0.046, 0);
  const tStem = new THREE.Mesh(rbox(0.008, 0.055, 0.008, 0.002), mats.chrome);
  tStem.position.set(0.14, 0.07, 0.01);
  const tHandle = new THREE.Mesh(rbox(0.068, 0.016, 0.018, 0.005), mats.gold);
  tHandle.position.set(0.14, 0.098, 0.01);
  const jogWheel = new THREE.Mesh(
    cached('varJogWheel', () => new THREE.CylinderGeometry(0.038, 0.042, 0.022, 24)),
    mats.aluminium
  );
  jogWheel.position.set(0.22, 0.052, 0.03);
  g.add(tSlot, tStem, tHandle, jogWheel);

  enableShadows(g, true);
  return g;
}

// ---------------------------------------------------------------------------
// Pro Esports Wireless Headset on an Aluminium Desk Stand
// ---------------------------------------------------------------------------

export function buildHeadsetStand(mats: BunkerMaterials, accent: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(cached('hsBase', () => new THREE.CylinderGeometry(0.065, 0.072, 0.012, 24)), mats.aluminium);
  base.position.y = 0.006;
  const post = new THREE.Mesh(cached('hsPost', () => new THREE.CylinderGeometry(0.008, 0.01, 0.25, 14)), mats.aluminium);
  post.position.y = 0.13;
  const hanger = new THREE.Mesh(rbox(0.04, 0.012, 0.055, 0.005), mats.blackPlastic);
  hanger.position.set(0, 0.255, 0);
  g.add(base, post, hanger);

  // Headband arch + cushioned earcups
  const band = new THREE.Mesh(
    cached('hsBand', () => new THREE.TorusGeometry(0.078, 0.011, 10, 28, Math.PI * 1.08)),
    mats.blackPlastic
  );
  band.position.set(0, 0.175, 0);
  band.rotation.z = -0.04 * Math.PI;
  g.add(band);

  const cupGeo = cached('hsCup', () => new THREE.CylinderGeometry(0.038, 0.034, 0.032, 20));
  const padGeo = cached('hsPad', () => new THREE.TorusGeometry(0.03, 0.01, 10, 20));
  for (const sx of [-1, 1]) {
    const cup = new THREE.Mesh(cupGeo, accent);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(sx * 0.074, 0.145, 0);
    const earPad = new THREE.Mesh(padGeo, mats.softBlack);
    earPad.rotation.y = Math.PI / 2;
    earPad.position.set(sx * 0.056, 0.145, 0);
    g.add(cup, earPad);
  }

  enableShadows(g, true);
  return g;
}

// ---------------------------------------------------------------------------
// Round pod platform with LED rim (top at ~0.15 m)
// ---------------------------------------------------------------------------

export function buildPodPlatform(mats: BunkerMaterials, led: THREE.Material, radius = 1.9): THREE.Group {
  const g = new THREE.Group();
  const geo = cached(`podPlat:${radius}`, () => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(radius - 0.08, 0),
      new THREE.Vector2(radius, 0.03),
      new THREE.Vector2(radius + 0.02, 0.075),
      new THREE.Vector2(radius, 0.12),
      new THREE.Vector2(radius - 0.08, 0.15),
      new THREE.Vector2(0, 0.15),
    ];
    return new THREE.LatheGeometry(pts, 64);
  });
  const plat = new THREE.Mesh(geo, mats.blackMetal);
  plat.receiveShadow = true;
  g.add(plat);

  const ring = new THREE.Mesh(
    cached(`podRing:${radius}`, () => new THREE.TorusGeometry(radius + 0.012, 0.018, 8, 96)),
    led
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.075;
  g.add(ring);
  return g;
}

// ---------------------------------------------------------------------------
// Complete gaming station: platform + desk + curved monitor + chair + PS5 + pad + headset + peripherals.
// Player faces +Z (towards whatever the group looks at).
// ---------------------------------------------------------------------------

export interface StationParts {
  group: THREE.Group;
  led: THREE.MeshBasicMaterial;
}

export function buildGamingStation(
  mats: BunkerMaterials,
  opts: {
    screenMat: THREE.Material;
    accentLeather: THREE.Material;
    ledHex: string;
    ledBlue: THREE.Material;
    withPlatform?: boolean;
    withPS5?: boolean;
    platRadius?: number;
  }
): StationParts {
  const group = new THREE.Group();
  const led = ledMaterial(opts.ledHex);
  const base = opts.withPlatform === false ? 0 : 0.15;

  if (opts.withPlatform !== false) {
    group.add(buildPodPlatform(mats, led, opts.platRadius ?? 1.9));
  }

  // Desk in front of the player (rotate 180° so its player edge faces the chair)
  const desk = buildGamingDesk(mats, led);
  desk.position.set(0, base, 0.42);
  desk.rotation.y = Math.PI;
  group.add(desk);

  const monitor = buildCurvedMonitor(mats, opts.screenMat, 0.84, 0.44, 1.45, led);
  monitor.position.set(0, base + 0.76, 0.6);
  monitor.rotation.y = Math.PI;
  group.add(monitor);

  if (opts.withPS5 !== false) {
    const ps5 = buildPS5(mats, opts.ledBlue);
    ps5.position.set(-0.54, base + 0.76, 0.56);
    ps5.rotation.y = Math.PI - 0.26;
    group.add(ps5);
  }

  const headset = buildHeadsetStand(mats, opts.accentLeather);
  headset.position.set(0.52, base + 0.76, 0.52);
  headset.rotation.y = 0.35;
  group.add(headset);

  // 65% Mechanical Keyboard + Wireless Gaming Mouse + BUNKER Tumbler + Braided Cable
  const peripherals = buildProDeskPeripherals(mats, led);
  peripherals.position.set(0, base + 0.762, 0);
  group.add(peripherals);

  // DualSense on Charging Dock right in front of the player on the open desk mat (unobstructed in POD_POV!)
  const pad = buildController(mats, opts.ledBlue);
  pad.scale.setScalar(1.22);
  pad.position.set(-0.21, base + 0.764, 0.27);
  pad.rotation.y = Math.PI - 0.3;
  group.add(pad);

  const chair = buildGamingChair(mats, opts.accentLeather);
  chair.position.set(0, base, -0.32);
  chair.rotation.y = -0.08;
  group.add(chair);

  return { group, led };
}

// ---------------------------------------------------------------------------
// Monumental ZSU × BUNKER UA Championship Trophy
// Stepped octagonal obsidian-gold pedestal + 5 helical 24K gold blades +
// 3D Ukrainian Tryzub shields + faceted obsidian-and-gold championship globe.
// ---------------------------------------------------------------------------

function buildSpiralBladeGeo(): THREE.BufferGeometry {
  return cached('trophySpiralBladeV2', () => {
    const steps = 42;
    const rings: THREE.Vector3[][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = t * 0.66;
      // Graceful waist -> wide sweep around globe -> curled inward tip
      const r = 0.105 + 0.1 * Math.sin(t * Math.PI * 0.82);
      const theta = t * 1.18;
      const taper = Math.sin(Math.PI * (0.12 + 0.87 * t));
      const w = Math.max(0.0025, 0.036 * taper);
      const d = Math.max(0.004, 0.02 * (1 - 0.68 * t));
      const dAng = w / Math.max(0.06, r);

      const pt = (rad: number, ang: number) =>
        new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad);

      rings.push([
        pt(r + d, theta), // 0: outer sharp spine ridge
        pt(r, theta + dAng), // 1: right blade edge
        pt(r - d * 0.55, theta), // 2: inner spine
        pt(r, theta - dAng), // 3: left blade edge
      ]);
    }

    const pos: number[] = [];
    const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    };

    for (let i = 0; i < steps; i++) {
      const cur = rings[i];
      const nxt = rings[i + 1];
      for (let k = 0; k < 4; k++) {
        const kn = (k + 1) % 4;
        pushTri(cur[k], nxt[k], nxt[kn]);
        pushTri(cur[k], nxt[kn], cur[kn]);
      }
    }
    // Cap bottom & tip
    const bot = rings[0];
    pushTri(bot[0], bot[2], bot[1]);
    pushTri(bot[0], bot[3], bot[2]);
    const top = rings[steps];
    pushTri(top[0], top[1], top[2]);
    pushTri(top[0], top[2], top[3]);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  });
}

function buildTryzubGeo(): THREE.BufferGeometry {
  return cached('uaTryzubV2', () => {
    // Crisp symmetrical Ukrainian Tryzub silhouette (~0.13w x 0.18h)
    const shapes: THREE.Shape[] = [];

    // 1. Central Spear + Bottom Point
    const center = new THREE.Shape();
    center.moveTo(0, 0.095);
    center.lineTo(0.015, 0.058);
    center.lineTo(0.01, -0.045);
    center.lineTo(0.022, -0.062);
    center.lineTo(0, -0.095);
    center.lineTo(-0.022, -0.062);
    center.lineTo(-0.01, -0.045);
    center.lineTo(-0.015, 0.058);
    center.closePath();
    shapes.push(center);

    // 2. Right & Left Swooping Prongs + Crossbar Loop
    for (const sx of [-1, 1]) {
      const prong = new THREE.Shape();
      prong.moveTo(sx * 0.064, 0.084);
      prong.lineTo(sx * 0.068, -0.032);
      prong.quadraticCurveTo(sx * 0.066, -0.068, sx * 0.02, -0.068);
      prong.lineTo(sx * 0.008, -0.052);
      prong.lineTo(sx * 0.038, -0.05);
      prong.quadraticCurveTo(sx * 0.048, -0.048, sx * 0.048, -0.022);
      prong.lineTo(sx * 0.046, 0.046);
      // Inner arch swooping toward central spear
      prong.lineTo(sx * 0.024, 0.005);
      prong.lineTo(sx * 0.008, 0.005);
      prong.lineTo(sx * 0.008, -0.012);
      prong.lineTo(sx * 0.032, -0.012);
      prong.lineTo(sx * 0.052, 0.068);
      prong.closePath();
      shapes.push(prong);
    }

    const g = new THREE.ExtrudeGeometry(shapes, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 3,
      curveSegments: 16,
    });
    g.translate(0, 0, -0.007);
    return g;
  });
}

export function buildTrophy(
  mats: BunkerMaterials,
  goldLed?: THREE.Material,
  blueLed?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // 1. Stepped Octagonal Obsidian & 24K Gold Pedestal Base (y = 0 .. 0.24)
  const baseTier1 = new THREE.Mesh(
    cached('trBase1', () => new THREE.CylinderGeometry(0.28, 0.31, 0.055, 8)),
    mats.marble
  );
  baseTier1.position.y = 0.0275;
  const goldCollar1 = new THREE.Mesh(
    cached('trCollar1', () => new THREE.CylinderGeometry(0.286, 0.292, 0.014, 8)),
    mats.trophyGold
  );
  goldCollar1.position.y = 0.058;

  const baseTier2 = new THREE.Mesh(
    cached('trBase2', () => new THREE.CylinderGeometry(0.22, 0.25, 0.1, 8)),
    mats.marble
  );
  baseTier2.position.y = 0.115;

  // Engraved 24K Gold Championship Plaques on 4 faces of the octagonal base
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const plaque = new THREE.Mesh(rbox(0.14, 0.052, 0.008, 0.002), mats.trophyGold);
    plaque.position.set(Math.sin(a) * 0.222, 0.115, Math.cos(a) * 0.222);
    plaque.rotation.y = a;
    g.add(plaque);
  }

  // Ukrainian Blue & Gold Glowing Halo Rings recessed into the pedestal
  if (blueLed) {
    const bRing = new THREE.Mesh(
      cached('trBlueHalo', () => new THREE.TorusGeometry(0.26, 0.0055, 8, 64)),
      blueLed
    );
    bRing.rotation.x = Math.PI / 2;
    bRing.position.y = 0.068;
    g.add(bRing);
  }
  if (goldLed) {
    const gRing = new THREE.Mesh(
      cached('trGoldHalo', () => new THREE.TorusGeometry(0.205, 0.0055, 8, 64)),
      goldLed
    );
    gRing.rotation.x = Math.PI / 2;
    gRing.position.y = 0.168;
    g.add(gRing);
  }

  // Stepped 24K Gold Turntable Crown Collar
  const turntableGeo = cached('trTurntable', () =>
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.2, 0),
        new THREE.Vector2(0.19, 0.025),
        new THREE.Vector2(0.145, 0.045),
        new THREE.Vector2(0.135, 0.07),
        new THREE.Vector2(0, 0.07),
      ],
      48
    )
  );
  const turntable = new THREE.Mesh(turntableGeo, mats.trophyGold);
  turntable.position.y = 0.165;
  g.add(baseTier1, goldCollar1, baseTier2, turntable);

  // 2. Revolving Sculpted Upper Championship Crown (named 'trophyCrown' for live rotation!)
  const crown = new THREE.Group();
  crown.name = 'trophyCrown';
  crown.position.y = 0.23;

  // Tapered dark-obsidian inner core spire for high-contrast silhouette
  const coreGeo = cached('trObsidianCore', () =>
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.088, 0),
        new THREE.Vector2(0.052, 0.14),
        new THREE.Vector2(0.036, 0.26),
        new THREE.Vector2(0.058, 0.36),
        new THREE.Vector2(0, 0.38),
      ],
      36
    )
  );
  const core = new THREE.Mesh(coreGeo, mats.marble);
  crown.add(core);

  // 5 Helical Spiraling 24K Gold Blades cradling the Championship Football Globe
  const bladeGeo = buildSpiralBladeGeo();
  for (let i = 0; i < 5; i++) {
    const blade = new THREE.Mesh(bladeGeo, mats.trophyGold);
    blade.rotation.y = (i / 5) * Math.PI * 2;
    crown.add(blade);
  }

  // Golden Waist Ring + Front & Back Sculpted 3D Ukrainian Tryzub Shield Medallions
  const waistRing = new THREE.Mesh(
    cached('trWaistRing', () => new THREE.TorusGeometry(0.122, 0.01, 12, 48)),
    mats.trophyGold
  );
  waistRing.rotation.x = Math.PI / 2;
  waistRing.position.y = 0.2;
  crown.add(waistRing);

  const shieldDiscGeo = cached('trShieldDisc', () => new THREE.CylinderGeometry(0.095, 0.095, 0.016, 8));
  const shieldRimGeo = cached('trShieldRim', () => new THREE.TorusGeometry(0.095, 0.007, 10, 32));
  const tryzubGeo = buildTryzubGeo();
  for (const sz of [-1, 1]) {
    const medallion = new THREE.Group();
    medallion.position.set(0, 0.21, sz * 0.132);
    if (sz < 0) medallion.rotation.y = Math.PI;

    const disc = new THREE.Mesh(shieldDiscGeo, mats.marble);
    disc.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(shieldRimGeo, mats.trophyGold);
    const tryzub = new THREE.Mesh(tryzubGeo, mats.trophyGold);
    tryzub.scale.setScalar(0.76);
    tryzub.position.z = 0.012;
    medallion.add(disc, rim, tryzub);
    crown.add(medallion);
  }

  // 3. Crowning Faceted Black-Obsidian & 24K-Gold Championship Football Globe (y = 0.52)
  const globeGroup = new THREE.Group();
  globeGroup.position.set(0, 0.52, 0);

  const soccerCore = new THREE.Mesh(
    cached('trSoccerObsidian', () => new THREE.IcosahedronGeometry(0.142, 1)),
    mats.obsidianFacet
  );
  globeGroup.add(soccerCore);

  // 24K Gold Geodesic Soccer Seam Cage (1 single InstancedMesh over all 120 buckyball edges!)
  const edgesGeo = cached('trSoccerEdges', () => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.145, 1), 1));
  const edgePos = edgesGeo.attributes.position as THREE.BufferAttribute;
  const segCount = Math.floor(edgePos.count / 2);
  const strutGeo = cached('trSeamStrut', () => new THREE.CylinderGeometry(0.0036, 0.0036, 1, 8));
  const seamInst = new THREE.InstancedMesh(strutGeo, mats.trophyGold, segCount);
  const aVec = new THREE.Vector3();
  const bVec = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const upY = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  for (let s = 0; s < segCount; s++) {
    aVec.fromBufferAttribute(edgePos, s * 2);
    bVec.fromBufferAttribute(edgePos, s * 2 + 1);
    mid.addVectors(aVec, bVec).multiplyScalar(0.5);
    dir.subVectors(bVec, aVec);
    const len = dir.length();
    quat.setFromUnitVectors(upY, dir.normalize());
    sc.set(1, len, 1);
    mat4.compose(mid, quat, sc);
    seamInst.setMatrixAt(s, mat4);
  }
  seamInst.instanceMatrix.needsUpdate = true;
  globeGroup.add(seamInst);

  // Tilted 24K Gold Championship Orbital Ring (Ballon d'Or / Champions Crown Halo)
  const orbitRing1 = new THREE.Mesh(
    cached('trOrbit1', () => new THREE.TorusGeometry(0.195, 0.0085, 12, 72)),
    mats.trophyGold
  );
  orbitRing1.rotation.set(Math.PI * 0.36, 0.25, 0.32);
  const orbitRing2 = new THREE.Mesh(
    cached('trOrbit2', () => new THREE.TorusGeometry(0.172, 0.0045, 10, 64)),
    mats.trophyGold
  );
  orbitRing2.rotation.set(-Math.PI * 0.28, -0.3, -0.22);
  globeGroup.add(orbitRing1, orbitRing2);

  crown.add(globeGroup);
  g.add(crown);

  enableShadows(g, true);
  return g;
}

// ---------------------------------------------------------------------------
// Sculpted Esports Pro Gamer (Seated Fleet Instance + Articulated Walk-In Rig)
// ---------------------------------------------------------------------------

export interface ArticulatedEsportsPlayer {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  controllerGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  accentMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

let sharedPlayerHoodieMat: THREE.MeshStandardMaterial | null = null;
let sharedPlayerPantsMat: THREE.MeshStandardMaterial | null = null;
let sharedPlayerSkinMat: THREE.MeshStandardMaterial | null = null;
let sharedSoftShadowTex: THREE.CanvasTexture | null = null;

function getSharedPlayerMaterials() {
  if (!sharedPlayerHoodieMat) {
    sharedPlayerHoodieMat = new THREE.MeshStandardMaterial({
      color: '#1b2232',
      roughness: 0.72,
      metalness: 0.06,
    });
  }
  if (!sharedPlayerPantsMat) {
    sharedPlayerPantsMat = new THREE.MeshStandardMaterial({
      color: '#0e121a',
      roughness: 0.84,
      metalness: 0.04,
    });
  }
  if (!sharedPlayerSkinMat) {
    sharedPlayerSkinMat = new THREE.MeshStandardMaterial({
      color: '#dfa985',
      roughness: 0.62,
      metalness: 0.02,
    });
  }
  if (!sharedSoftShadowTex) {
    sharedSoftShadowTex = createSoftShadowTexture();
  }
  return {
    hoodieMat: sharedPlayerHoodieMat,
    pantsMat: sharedPlayerPantsMat,
    skinMat: sharedPlayerSkinMat,
    shadowTex: sharedSoftShadowTex,
  };
}

export function buildArticulatedEsportsPlayer(
  mats: BunkerMaterials,
  opts: { accentHex: string; ledHex: string; withShadow?: boolean }
): ArticulatedEsportsPlayer {
  const shared = getSharedPlayerMaterials();
  const accentMat = new THREE.MeshStandardMaterial({
    color: opts.accentHex,
    roughness: 0.44,
    metalness: 0.12,
  });
  const ledMat = ledMaterial(opts.ledHex, 1.85);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shared.shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });

  const root = new THREE.Group();

  const contactShadow = new THREE.Mesh(
    cached('plShadowDisc', () => new THREE.PlaneGeometry(0.95, 0.95)),
    shadowMat
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  contactShadow.visible = opts.withShadow !== false;
  root.add(contactShadow);

  const hips = new THREE.Group();
  hips.position.set(0, 0.88, 0);
  root.add(hips);

  const pelvis = new THREE.Mesh(
    cached('plPelvis', () => rbox(0.32, 0.14, 0.21, 0.055, 2)),
    shared.pantsMat
  );
  pelvis.position.set(0, -0.02, 0);
  hips.add(pelvis);

  // Torso + Athletic Cyber-Hoodie + Team Stripes
  const torso = new THREE.Group();
  torso.position.set(0, 0.03, 0);
  hips.add(torso);

  const chest = new THREE.Mesh(
    cached('plChest', () => rbox(0.37, 0.43, 0.22, 0.075, 2)),
    shared.hoodieMat
  );
  chest.position.set(0, 0.23, 0);
  torso.add(chest);

  // Hood collar + rear folded hood
  const collar = new THREE.Mesh(
    cached('plCollar', () => new THREE.TorusGeometry(0.115, 0.038, 8, 20)),
    shared.hoodieMat
  );
  collar.rotation.x = Math.PI / 2 + 0.18;
  collar.position.set(0, 0.435, -0.015);
  const hoodBack = new THREE.Mesh(
    cached('plHoodBack', () => rbox(0.24, 0.14, 0.13, 0.055, 2)),
    shared.hoodieMat
  );
  hoodBack.position.set(0, 0.39, -0.105);
  hoodBack.rotation.x = 0.25;
  torso.add(collar, hoodBack);

  // Accent shoulder stripes & back pro emblem
  const stripeGeo = cached('plShoulderStripe', () => rbox(0.105, 0.045, 0.18, 0.016, 1));
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(stripeGeo, accentMat);
    sh.position.set(sx * 0.155, 0.425, 0);
    sh.rotation.z = sx * -0.16;
    torso.add(sh);
  }
  const backCrest = new THREE.Mesh(
    cached('plBackCrest', () => rbox(0.17, 0.15, 0.022, 0.008, 1)),
    accentMat
  );
  backCrest.position.set(0, 0.25, -0.11);
  const chestStripe = new THREE.Mesh(
    cached('plChestStripe', () => rbox(0.26, 0.055, 0.02, 0.008, 1)),
    accentMat
  );
  chestStripe.position.set(0, 0.31, 0.108);
  torso.add(backCrest, chestStripe);

  // Head + Hair/Cap + Wireless Esports Headset
  const head = new THREE.Group();
  head.position.set(0, 0.46, 0.01);
  torso.add(head);

  const neck = new THREE.Mesh(
    cached('plNeck', () => new THREE.CylinderGeometry(0.052, 0.06, 0.09, 12)),
    shared.skinMat
  );
  neck.position.set(0, 0.04, 0);
  const skull = new THREE.Mesh(
    cached('plSkull', () => new THREE.CapsuleGeometry(0.088, 0.065, 6, 14)),
    shared.skinMat
  );
  skull.position.set(0, 0.16, 0.01);
  const hair = new THREE.Mesh(
    cached('plHair', () => new THREE.SphereGeometry(0.098, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    mats.blackPlastic
  );
  hair.position.set(0, 0.175, -0.004);
  hair.rotation.x = -0.15;
  const headband = new THREE.Mesh(
    cached('plHeadsetBand', () => new THREE.TorusGeometry(0.114, 0.014, 8, 22, Math.PI * 1.08)),
    mats.blackPlastic
  );
  headband.position.set(0, 0.165, 0.0);
  headband.rotation.z = -Math.PI * 0.04;
  head.add(neck, skull, hair, headband);

  const cupGeo = cached('plEarCup', () => new THREE.CylinderGeometry(0.046, 0.046, 0.028, 14));
  const cupRingGeo = cached('plEarRing', () => new THREE.TorusGeometry(0.037, 0.006, 6, 16));
  for (const sx of [-1, 1]) {
    const cup = new THREE.Mesh(cupGeo, mats.blackPlastic);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(sx * 0.106, 0.155, 0.005);
    const ring = new THREE.Mesh(cupRingGeo, ledMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(sx * 0.122, 0.155, 0.005);
    head.add(cup, ring);
  }
  const mic = new THREE.Mesh(
    cached('plBoomMic', () => rbox(0.012, 0.012, 0.11, 0.004, 1)),
    mats.blackPlastic
  );
  mic.position.set(-0.085, 0.105, 0.07);
  mic.rotation.y = 0.45;
  head.add(mic);

  // Arms + Forearms + Hands
  const upperArmGeo = cached('plUpperArm', () => new THREE.CapsuleGeometry(0.052, 0.17, 5, 10));
  const forearmGeo = cached('plForearm', () => new THREE.CapsuleGeometry(0.042, 0.16, 5, 10));
  const handGeo = cached('plHand', () => new THREE.SphereGeometry(0.04, 10, 8));

  const buildArm = (sx: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.215, 0.39, -0.01);
    const upper = new THREE.Mesh(upperArmGeo, shared.hoodieMat);
    upper.position.y = -0.12;
    const cuff = new THREE.Mesh(
      cached('plCuffBand', () => new THREE.CylinderGeometry(0.048, 0.046, 0.028, 10)),
      accentMat
    );
    cuff.position.y = -0.22;
    arm.add(upper, cuff);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.24, 0);
    const lower = new THREE.Mesh(forearmGeo, shared.hoodieMat);
    lower.position.y = -0.105;
    const hand = new THREE.Mesh(handGeo, shared.skinMat);
    hand.position.y = -0.22;
    forearm.add(lower, hand);
    arm.add(forearm);
    torso.add(arm);
    return { arm, forearm };
  };
  const leftA = buildArm(-1);
  const rightA = buildArm(1);

  // Handheld DualSense Controller shown when player sits in chair
  const controllerGroup = new THREE.Group();
  controllerGroup.position.set(0, 0.02, 0.29);
  const padShell = new THREE.Mesh(
    cached('plDualSense', () => rbox(0.155, 0.042, 0.095, 0.016, 2)),
    mats.glossyWhite
  );
  const padGlow = new THREE.Mesh(
    cached('plDualSenseGlow', () => rbox(0.055, 0.012, 0.042, 0.004, 1)),
    ledMat
  );
  padGlow.position.set(0, 0.022, 0.008);
  controllerGroup.add(padShell, padGlow);
  controllerGroup.visible = false;
  torso.add(controllerGroup);

  // Legs + Shins + Sculpted Esports Sneakers
  const thighGeo = cached('plThigh', () => new THREE.CapsuleGeometry(0.068, 0.23, 5, 10));
  const shinGeo = cached('plShin', () => new THREE.CapsuleGeometry(0.053, 0.27, 5, 10));
  const shoeUpperGeo = cached('plShoeUp', () => rbox(0.1, 0.075, 0.21, 0.025, 1));
  const shoeSoleGeo = cached('plShoeSole', () => rbox(0.106, 0.026, 0.22, 0.008, 1));

  const buildLeg = (sx: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.105, -0.02, 0);
    const thigh = new THREE.Mesh(thighGeo, shared.pantsMat);
    thigh.position.y = -0.175;
    leg.add(thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.35, 0);
    const calf = new THREE.Mesh(shinGeo, shared.pantsMat);
    calf.position.y = -0.19;
    const shoeUp = new THREE.Mesh(shoeUpperGeo, shared.hoodieMat);
    shoeUp.position.set(0, -0.435, 0.045);
    const shoeSole = new THREE.Mesh(shoeSoleGeo, accentMat);
    shoeSole.position.set(0, -0.482, 0.045);
    shin.add(calf, shoeUp, shoeSole);
    leg.add(shin);
    hips.add(leg);
    return { leg, shin };
  };
  const leftL = buildLeg(-1);
  const rightL = buildLeg(1);

  return {
    root,
    hips,
    torso,
    head,
    leftArm: leftA.arm,
    leftForearm: leftA.forearm,
    rightArm: rightA.arm,
    rightForearm: rightA.forearm,
    leftLeg: leftL.leg,
    leftShin: leftL.shin,
    rightLeg: rightL.leg,
    rightShin: rightL.shin,
    controllerGroup,
    contactShadow,
    accentMat,
    ledMat,
    dispose: () => {
      accentMat.dispose();
      ledMat.dispose();
      shadowMat.dispose();
    },
  };
}

/**
 * Sets articulated player into an authentic seated esports posture inside a racing chair
 * whose base sits at `baseElev` (z = -0.32 facing +Z monitor).
 */
export function poseEsportsPlayerSeated(
  player: ArticulatedEsportsPlayer,
  baseElev: number,
  idleTime = 0
): void {
  const sway = Math.sin(idleTime * 1.35);
  const micro = Math.sin(idleTime * 2.4);

  player.hips.position.set(0, baseElev + 0.56, -0.31);
  player.hips.rotation.set(0, 0, 0);

  player.torso.position.set(0, 0.03, 0);
  player.torso.rotation.set(0.11 + sway * 0.018, 0, 0);

  player.head.rotation.set(-0.06 + micro * 0.025, Math.sin(idleTime * 0.8) * 0.055, 0);

  // Legs bent forward comfortably beneath desk, sneakers grounded on pod platform
  player.leftLeg.rotation.set(-1.46, -0.06, -0.04);
  player.rightLeg.rotation.set(-1.46, 0.06, 0.04);
  player.leftShin.rotation.set(1.5, 0, 0);
  player.rightShin.rotation.set(1.5, 0, 0);

  // Arms relaxed forward toward lap/desk edge holding DualSense
  player.leftArm.rotation.set(-0.54 + micro * 0.02, 0.14, -0.14);
  player.rightArm.rotation.set(-0.54 - micro * 0.02, -0.14, 0.14);
  player.leftForearm.rotation.set(-0.96, 0, 0.24);
  player.rightForearm.rotation.set(-0.96, 0, -0.24);

  player.controllerGroup.visible = true;
  player.controllerGroup.position.set(0, 0.04, 0.30);
  player.controllerGroup.rotation.set(-0.32 + micro * 0.04, 0, 0);
  player.contactShadow.visible = false;
}

/**
 * Blends player smoothly through athletic stride, stair climb, and sit-down animation.
 */
export function poseEsportsPlayerWalk(
  player: ArticulatedEsportsPlayer,
  phase: number,
  strideAmount: number,
  climbFactor: number,
  sitBlend: number
): void {
  const s = THREE.MathUtils.clamp(sitBlend, 0, 1);
  const kWalk = (1 - s) * THREE.MathUtils.clamp(strideAmount, 0, 1);

  const lSwing = Math.sin(phase) * (0.58 + climbFactor * 0.24) * kWalk;
  const rSwing = -lSwing;
  const lKnee = Math.max(0.08, (Math.cos(phase) * 0.55 + 0.38 + climbFactor * 0.52) * kWalk);
  const rKnee = Math.max(0.08, (-Math.cos(phase) * 0.55 + 0.38 + climbFactor * 0.52) * kWalk);

  const bob = Math.abs(Math.cos(phase)) * 0.032 * kWalk;
  const walkHipY = 0.88 + bob;
  // Relative to pod platform top (y_pod = 0.15): cushion seat height is 0.56m -> matches seated height (0.71m)
  const sitHipY = 0.56;
  player.hips.position.set(0, THREE.MathUtils.lerp(walkHipY, sitHipY, s), 0);
  player.hips.rotation.set(0, 0, 0);

  // Slight forward lean while climbing stairs or sitting forward in racing seat
  const walkLean = climbFactor * 0.14 * kWalk;
  player.torso.rotation.set(
    THREE.MathUtils.lerp(walkLean, 0.11, s),
    Math.sin(phase) * 0.06 * kWalk,
    0
  );
  player.head.rotation.set(THREE.MathUtils.lerp(-0.04 * climbFactor, -0.06, s), 0, 0);

  // Legs interpolate smoothly from stride to seated chair angle
  player.leftLeg.rotation.set(
    THREE.MathUtils.lerp(-lSwing, -1.46, s),
    THREE.MathUtils.lerp(0, -0.06, s),
    THREE.MathUtils.lerp(0, -0.04, s)
  );
  player.rightLeg.rotation.set(
    THREE.MathUtils.lerp(-rSwing, -1.46, s),
    THREE.MathUtils.lerp(0, 0.06, s),
    THREE.MathUtils.lerp(0, 0.04, s)
  );
  player.leftShin.rotation.set(THREE.MathUtils.lerp(lKnee, 1.5, s), 0, 0);
  player.rightShin.rotation.set(THREE.MathUtils.lerp(rKnee, 1.5, s), 0, 0);

  // Arms swing opposite legs while walking, then rise together to grip DualSense
  player.leftArm.rotation.set(
    THREE.MathUtils.lerp(-rSwing * 0.75, -0.54, s),
    THREE.MathUtils.lerp(0, 0.14, s),
    THREE.MathUtils.lerp(-0.08, -0.14, s)
  );
  player.rightArm.rotation.set(
    THREE.MathUtils.lerp(-lSwing * 0.75, -0.54, s),
    THREE.MathUtils.lerp(0, -0.14, s),
    THREE.MathUtils.lerp(0.08, 0.14, s)
  );
  player.leftForearm.rotation.set(THREE.MathUtils.lerp(-0.34, -0.96, s), 0, THREE.MathUtils.lerp(0, 0.24, s));
  player.rightForearm.rotation.set(THREE.MathUtils.lerp(-0.34, -0.96, s), 0, THREE.MathUtils.lerp(0, -0.24, s));

  player.controllerGroup.visible = s > 0.55;
  player.controllerGroup.position.set(0, 0.04, 0.30);
  player.controllerGroup.rotation.set(-0.32, 0, 0);

  const shadowMat = player.contactShadow.material as THREE.MeshBasicMaterial;
  shadowMat.opacity = 0.85 * (1 - s);
  player.contactShadow.visible = s < 0.96;
}

// ---------------------------------------------------------------------------
// GPU-Instanced 128-Pod Colosseum Fleet (~12 draw calls total for all 128 stations +
// ~4 draw calls for 128 seated esports players + 2 screen calls + 1 badge call!)
// ---------------------------------------------------------------------------

export interface PodFleetItemSpec {
  slot: number;
  matrix: THREE.Matrix4;
  badgePos: THREE.Vector3;
  isOccupied: boolean;
  isClub: boolean;
  label: string;
}

export interface InstancedPodFleet {
  root: THREE.Group;
  setHoverAndPulse: (
    hoverSlot: number | null,
    selectedSlot: number | null,
    pulse: number,
    getParticipant: (slot: number) => { nickname: string; badge?: string | null } | undefined,
    isSlotWalking?: (slot: number) => boolean
  ) => void;
}

function buildSeatedFleetGamerProto(
  mats: BunkerMaterials,
  opts: {
    hoodieMat: THREE.Material;
    pantsMat: THREE.Material;
    skinMat: THREE.Material;
    accentMat: THREE.Material;
    capMat: THREE.Material;
  }
): THREE.Group {
  const g = new THREE.Group();
  const base = 0.15;

  // Root matches chair position & rotation so seated gamer aligns 1:1 with chair
  const hipRoot = new THREE.Group();
  hipRoot.position.set(0, base + 0.56, -0.31);

  const chest = new THREE.Mesh(
    cached('flGamerChest', () => new THREE.BoxGeometry(0.35, 0.42, 0.21)),
    opts.hoodieMat
  );
  chest.position.set(0, 0.24, 0.025);
  chest.rotation.x = 0.12;
  hipRoot.add(chest);

  const collar = new THREE.Mesh(
    cached('flGamerCollar', () => new THREE.CylinderGeometry(0.11, 0.12, 0.07, 10)),
    opts.hoodieMat
  );
  collar.position.set(0, 0.45, 0.04);
  hipRoot.add(collar);

  const stripeGeo = cached('flGamerStripe', () => new THREE.BoxGeometry(0.09, 0.04, 0.17));
  for (const sx of [-1, 1]) {
    const st = new THREE.Mesh(stripeGeo, opts.accentMat);
    st.position.set(sx * 0.15, 0.43, 0.03);
    hipRoot.add(st);
  }
  const backBadge = new THREE.Mesh(
    cached('flGamerBadge', () => new THREE.BoxGeometry(0.16, 0.14, 0.02)),
    opts.accentMat
  );
  backBadge.position.set(0, 0.26, -0.085);
  hipRoot.add(backBadge);

  const neck = new THREE.Mesh(
    cached('flGamerNeck', () => new THREE.CylinderGeometry(0.05, 0.058, 0.08, 8)),
    opts.skinMat
  );
  neck.position.set(0, 0.49, 0.05);
  const head = new THREE.Mesh(
    cached('flGamerHead', () => new THREE.CapsuleGeometry(0.085, 0.055, 4, 10)),
    opts.skinMat
  );
  head.position.set(0, 0.61, 0.06);
  const hair = new THREE.Mesh(
    cached('flGamerHair', () => new THREE.SphereGeometry(0.094, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    opts.capMat
  );
  hair.position.set(0, 0.625, 0.048);
  const band = new THREE.Mesh(
    cached('flGamerBand', () => new THREE.TorusGeometry(0.108, 0.013, 6, 14, Math.PI)),
    opts.capMat
  );
  band.position.set(0, 0.61, 0.055);
  hipRoot.add(neck, head, hair, band);

  const earGeo = cached('flGamerEar', () => new THREE.CylinderGeometry(0.042, 0.042, 0.028, 10));
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, opts.accentMat);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(sx * 0.104, 0.605, 0.058);
    hipRoot.add(ear);
  }

  // Arms angled forward holding hands together near desk edge
  const armGeo = cached('flGamerArm', () => new THREE.CapsuleGeometry(0.048, 0.20, 4, 8));
  const forearmGeo = cached('flGamerForearm', () => new THREE.CapsuleGeometry(0.038, 0.18, 4, 8));
  for (const sx of [-1, 1]) {
    const uArm = new THREE.Mesh(armGeo, opts.hoodieMat);
    uArm.position.set(sx * 0.21, 0.28, 0.09);
    uArm.rotation.set(-0.58, 0, sx * 0.14);
    const fArm = new THREE.Mesh(forearmGeo, opts.hoodieMat);
    fArm.position.set(sx * 0.14, 0.18, 0.24);
    fArm.rotation.set(-1.38, sx * -0.42, 0);
    hipRoot.add(uArm, fArm);
  }
  const handsPad = new THREE.Mesh(
    cached('flGamerPad', () => new THREE.BoxGeometry(0.15, 0.04, 0.09)),
    opts.capMat
  );
  handsPad.position.set(0, 0.18, 0.34);
  hipRoot.add(handsPad);

  // Thighs + Shins + Sneakers seated cleanly under desk
  const thighGeo = cached('flGamerThigh', () => new THREE.CapsuleGeometry(0.064, 0.24, 4, 8));
  const shinGeo = cached('flGamerShin', () => new THREE.CapsuleGeometry(0.05, 0.28, 4, 8));
  const shoeGeo = cached('flGamerShoe', () => new THREE.BoxGeometry(0.098, 0.075, 0.19));
  for (const sx of [-1, 1]) {
    const thigh = new THREE.Mesh(thighGeo, opts.pantsMat);
    thigh.rotation.x = -1.46;
    thigh.position.set(sx * 0.105, -0.03, 0.17);
    const shin = new THREE.Mesh(shinGeo, opts.pantsMat);
    shin.position.set(sx * 0.11, -0.25, 0.35);
    const shoe = new THREE.Mesh(shoeGeo, opts.hoodieMat);
    shoe.position.set(sx * 0.11, -0.45, 0.39);
    hipRoot.add(thigh, shin, shoe);
  }

  g.add(hipRoot);
  return g;
}

/**
 * Clean, silhouette-identical architectural stadium pod prototype (~950 tris vs ~55,000 tris)
 * used for the 128 distant amphitheater instances (eliminates ~6.8M sub-pixel triangles,
 * staircase shimmering, and mobile GPU vertex bottlenecks). When any pod is clicked for
 * 1st-person close-up (`POD_POV`), `buildInstancedPodFleet` seamlessly swaps that slot to
 * a full-ultra-detail Hero `buildGamingStation`!
 */
function buildStadiumFleetPodProto(
  mats: BunkerMaterials,
  opts: {
    screenMat: THREE.Material;
    accentLeather: THREE.Material;
    led: THREE.Material;
    ledBlue: THREE.Material;
    platRadius: number;
  }
): THREE.Group {
  const group = new THREE.Group();
  const base = 0.15;
  const R = opts.platRadius;

  // 1. Round pod platform + glowing perimeter LED ring
  const platGeo = cached(`fleetPlat:${R}`, () =>
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(R - 0.06, 0),
        new THREE.Vector2(R, 0.04),
        new THREE.Vector2(R, 0.12),
        new THREE.Vector2(R - 0.06, 0.15),
        new THREE.Vector2(0, 0.15),
      ],
      28
    )
  );
  const plat = new THREE.Mesh(platGeo, mats.blackMetal);
  const platRing = new THREE.Mesh(
    cached(`fleetPlatRing:${R}`, () => new THREE.TorusGeometry(R + 0.012, 0.02, 6, 44)),
    opts.led
  );
  platRing.rotation.x = Math.PI / 2;
  platRing.position.y = 0.078;
  group.add(plat, platRing);

  // 2. Carbon gaming desk + steel Z-legs + glowing front/rear LED edge strips (matches desk @ z=0.42 rot PI)
  const desk = new THREE.Group();
  desk.position.set(0, base, 0.42);
  desk.rotation.y = Math.PI;
  const deskTop = new THREE.Mesh(
    cached('fleetDeskTop', () => new THREE.BoxGeometry(1.38, 0.032, 0.7)),
    mats.carbon
  );
  deskTop.position.y = 0.735;
  const deskMat = new THREE.Mesh(
    cached('fleetDeskMat', () => new THREE.BoxGeometry(1.04, 0.006, 0.38)),
    mats.softBlack
  );
  deskMat.position.set(0, 0.755, -0.1);
  const ledStripGeo = cached('fleetDeskLed', () => new THREE.BoxGeometry(1.26, 0.014, 0.014));
  const ledFront = new THREE.Mesh(ledStripGeo, opts.led);
  ledFront.position.set(0, 0.71, -0.32);
  const ledBack = new THREE.Mesh(ledStripGeo, opts.led);
  ledBack.position.set(0, 0.71, 0.32);
  desk.add(deskTop, deskMat, ledFront, ledBack);

  const legGeo = cached('fleetDeskLeg', () => new THREE.BoxGeometry(0.072, 0.71, 0.085));
  const footGeo = cached('fleetDeskFoot', () => new THREE.BoxGeometry(0.078, 0.04, 0.64));
  const legLedGeo = cached('fleetLegLed', () => new THREE.BoxGeometry(0.012, 0.46, 0.014));
  for (const sx of [-1, 1]) {
    const lx = sx * 0.56;
    const leg = new THREE.Mesh(legGeo, mats.blackMetal);
    leg.position.set(lx, 0.36, 0.06);
    const foot = new THREE.Mesh(footGeo, mats.blackMetal);
    foot.position.set(lx, 0.02, 0);
    const legLed = new THREE.Mesh(legLedGeo, opts.led);
    legLed.position.set(lx + sx * 0.04, 0.38, 0.06);
    desk.add(leg, foot, legLed);
  }
  group.add(desk);

  // 3. Curved OLED monitor + stand + rear CoreSync RGB ring (matches monitor @ z=0.6 rot PI)
  const mon = new THREE.Group();
  mon.position.set(0, base + 0.76, 0.6);
  mon.rotation.y = Math.PI;
  const monScreen = new THREE.Mesh(
    cached('fleetMonScr', () => {
      const g = new THREE.PlaneGeometry(0.84, 0.44, 12, 1);
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const a = x / 1.45;
        pos.setX(i, Math.sin(a) * 1.45);
        pos.setZ(i, 1.45 - Math.cos(a) * 1.45);
      }
      g.computeVertexNormals();
      return g;
    }),
    opts.screenMat
  );
  monScreen.name = 'podScreen';
  monScreen.position.set(0, 0.52, 0);
  const monShell = new THREE.Mesh(
    cached('fleetMonShell', () => {
      const g = new THREE.PlaneGeometry(0.86, 0.462, 12, 1);
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const a = x / 1.45;
        pos.setX(i, Math.sin(a) * 1.45);
        pos.setZ(i, 1.45 - Math.cos(a) * 1.45);
      }
      g.computeVertexNormals();
      return g;
    }),
    mats.blackPlasticDouble
  );
  monShell.position.set(0, 0.52, -0.02);
  const monCoreRing = new THREE.Mesh(
    cached('fleetMonCoreRing', () => new THREE.TorusGeometry(0.108, 0.008, 6, 20)),
    opts.led
  );
  monCoreRing.position.set(0, 0.52, -0.045);
  const monCol = new THREE.Mesh(
    cached('fleetMonCol', () => new THREE.CylinderGeometry(0.022, 0.028, 0.42, 10)),
    mats.aluminium
  );
  monCol.position.set(0, 0.22, -0.09);
  const vLegGeo = cached('fleetMonVLeg', () => new THREE.BoxGeometry(0.24, 0.014, 0.028));
  for (const sx of [-1, 1]) {
    const vl = new THREE.Mesh(vLegGeo, mats.aluminium);
    vl.position.set(sx * 0.105, 0.009, -0.035);
    vl.rotation.y = sx * -0.46;
    mon.add(vl);
  }
  mon.add(monScreen, monShell, monCoreRing, monCol);
  group.add(mon);

  // 4. Vertical PS5 Pro silhouette + DualSense dock + Headset silhouette on desk
  const ps5 = new THREE.Group();
  ps5.position.set(-0.54, base + 0.76, 0.56);
  ps5.rotation.y = Math.PI - 0.26;
  const ps5Core = new THREE.Mesh(
    cached('fleetPs5Core', () => new THREE.BoxGeometry(0.068, 0.38, 0.24)),
    mats.blackPlastic
  );
  ps5Core.position.y = 0.2;
  const ps5PlateGeo = cached('fleetPs5Plate', () => new THREE.BoxGeometry(0.014, 0.4, 0.255));
  const ps5LedGeo = cached('fleetPs5Led', () => new THREE.BoxGeometry(0.006, 0.33, 0.006));
  for (const sx of [-1, 1]) {
    const plate = new THREE.Mesh(ps5PlateGeo, mats.glossyWhite);
    plate.position.set(sx * 0.044, 0.205, 0);
    const pLed = new THREE.Mesh(ps5LedGeo, opts.ledBlue);
    pLed.position.set(sx * 0.035, 0.21, 0.12);
    ps5.add(plate, pLed);
  }
  group.add(ps5);

  const pad = new THREE.Mesh(
    cached('fleetPad', () => new THREE.BoxGeometry(0.17, 0.06, 0.12)),
    mats.glossyWhite
  );
  pad.position.set(-0.21, base + 0.8, 0.27);
  pad.rotation.set(-0.45, Math.PI - 0.3, 0);
  group.add(pad);

  // 5. Sculpted Racing Chair silhouette with accent bolsters, carbon spine & gold crest
  const chair = new THREE.Group();
  chair.position.set(0, base, -0.32);
  chair.rotation.y = -0.08;
  const chairPed = new THREE.Mesh(
    cached('fleetChairPed', () => new THREE.CylinderGeometry(0.035, 0.05, 0.36, 10)),
    mats.blackMetal
  );
  chairPed.position.y = 0.24;
  const starLegGeo = cached('fleetChairLeg', () => new THREE.BoxGeometry(0.58, 0.036, 0.054));
  for (let k = 0; k < 3; k++) {
    const sl = new THREE.Mesh(starLegGeo, mats.aluminium);
    sl.position.y = 0.065;
    sl.rotation.y = (k / 3) * Math.PI;
    chair.add(sl);
  }
  const seat = new THREE.Mesh(
    cached('fleetSeat', () => new THREE.BoxGeometry(0.5, 0.1, 0.5)),
    mats.leather
  );
  seat.position.set(0, 0.5, 0.02);
  const bolsterGeo = cached('fleetBolster', () => new THREE.BoxGeometry(0.075, 0.135, 0.48));
  const armGeo = cached('fleetArm', () => new THREE.BoxGeometry(0.08, 0.22, 0.24));
  for (const sx of [-1, 1]) {
    const bol = new THREE.Mesh(bolsterGeo, opts.accentLeather);
    bol.position.set(sx * 0.265, 0.53, 0.02);
    const arm = new THREE.Mesh(armGeo, mats.blackMetal);
    arm.position.set(sx * 0.305, 0.62, -0.02);
    chair.add(bol, arm);
  }
  const backPivot = new THREE.Group();
  backPivot.position.set(0, 0.55, -0.22);
  backPivot.rotation.x = -0.14;
  const backrest = new THREE.Mesh(
    cached('fleetBack', () => new THREE.BoxGeometry(0.48, 0.68, 0.085)),
    mats.leather
  );
  backrest.position.y = 0.35;
  const headrest = new THREE.Mesh(
    cached('fleetHead', () => new THREE.BoxGeometry(0.32, 0.26, 0.08)),
    mats.leather
  );
  headrest.position.y = 0.82;
  const wingGeo = cached('fleetBackWing', () => new THREE.BoxGeometry(0.072, 0.54, 0.1));
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, opts.accentLeather);
    w.position.set(sx * 0.255, 0.33, 0.015);
    backPivot.add(w);
  }
  const spine = new THREE.Mesh(
    cached('fleetSpine', () => new THREE.BoxGeometry(0.22, 0.56, 0.018)),
    mats.carbon
  );
  spine.position.set(0, 0.37, -0.048);
  const goldCrest = new THREE.Mesh(
    cached('fleetCrest', () => new THREE.BoxGeometry(0.13, 0.034, 0.01)),
    mats.gold
  );
  goldCrest.position.set(0, 0.88, -0.046);
  backPivot.add(backrest, headrest, spine, goldCrest);
  chair.add(chairPed, seat, backPivot);
  group.add(chair);

  return group;
}

export function buildInstancedPodFleet(
  mats: BunkerMaterials,
  specs: PodFleetItemSpec[],
  ledBlue: THREE.Material,
  liveScreenMat: THREE.Material,
  lobbyScreenMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  opts?: { bloomEnabled?: boolean; castShadows?: boolean; maxAnisotropy?: number }
): InstancedPodFleet {
  const bloomEnabled = opts?.bloomEnabled ?? true;
  const castShadows = opts?.castShadows ?? true;
  const maxAniso = opts?.maxAnisotropy ?? 4;
  const count = specs.length;
  const root = new THREE.Group();
  root.name = 'instancedPodFleet';
  root.matrixAutoUpdate = false;

  const dummyScreenMat = new THREE.MeshBasicMaterial();
  const accentMarkerMat = new THREE.MeshStandardMaterial();
  const protoLedMat = new THREE.MeshBasicMaterial();

  const protoGroup = buildStadiumFleetPodProto(mats, {
    screenMat: dummyScreenMat,
    accentLeather: accentMarkerMat,
    led: protoLedMat,
    ledBlue,
    platRadius: 1.06,
  });
  protoGroup.updateMatrixWorld(true);

  const normalizeGeo = (src: THREE.BufferGeometry, worldMat: THREE.Matrix4): THREE.BufferGeometry => {
    const g = src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(worldMat);
    const vCount = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vCount * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        g.deleteAttribute(k);
      }
    }
    return g;
  };

  const mergeBucketGeos = (geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null => {
    if (geos.length === 1) return geos[0];
    const allIndexed = geos.every((geo) => geo.index !== null);
    const inputs = allIndexed ? geos : geos.map((geo) => (geo.index ? geo.toNonIndexed() : geo));
    const merged = mergeGeometries(inputs, false);
    inputs.forEach((g) => g.dispose());
    geos.forEach((g) => g.dispose());
    return merged;
  };

  let screenProtoGeo: THREE.BufferGeometry | null = null;
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();

  protoGroup.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    if (m.name === 'podScreen') {
      screenProtoGeo = normalizeGeo(m.geometry, m.matrixWorld);
      return;
    }
    const mat = m.material as THREE.Material;
    let list = buckets.get(mat);
    if (!list) {
      list = [];
      buckets.set(mat, list);
    }
    list.push(normalizeGeo(m.geometry, m.matrixWorld));
  });

  const ledBaseMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const accentBaseMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    bumpMap: castShadows ? mats.leather.bumpMap : null,
    bumpScale: 0.006,
    roughness: 0.46,
    metalness: 0.05,
  });
  disposables.push(ledBaseMat, accentBaseMat);

  const fleetBodyInsts: THREE.InstancedMesh[] = [];
  let ledInst: THREE.InstancedMesh | null = null;
  let accentInst: THREE.InstancedMesh | null = null;

  for (const [origMat, geos] of buckets.entries()) {
    const merged = mergeBucketGeos(geos);
    if (!merged) continue;
    disposables.push(merged);

    const isLed = origMat === protoLedMat;
    const isAccent = origMat === accentMarkerMat;
    const targetMat = isLed ? ledBaseMat : isAccent ? accentBaseMat : origMat;

    const inst = new THREE.InstancedMesh(merged, targetMat, count);
    inst.frustumCulled = false;
    inst.matrixAutoUpdate = false;
    const isMacroOpaque =
      origMat === mats.leather ||
      isAccent ||
      origMat === mats.carbon ||
      origMat === mats.blackMetal ||
      origMat === mats.glossyWhite;
    inst.castShadow = castShadows && isMacroOpaque;
    inst.receiveShadow = castShadows && !isLed;

    for (let i = 0; i < count; i++) {
      inst.setMatrixAt(i, specs[i].matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
    fleetBodyInsts.push(inst);
    disposables.push(inst);

    if (isLed) ledInst = inst;
    if (isAccent) accentInst = inst;
  }

  protoLedMat.dispose();
  dummyScreenMat.dispose();
  accentMarkerMat.dispose();

  // 2 Draw Calls for all 128 Curved OLED Monitor Screens (Live Match vs Stadium Lobby)
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  let liveScreenInst: THREE.InstancedMesh | null = null;
  let lobbyScreenInst: THREE.InstancedMesh | null = null;
  if (screenProtoGeo) {
    disposables.push(screenProtoGeo);
    liveScreenInst = new THREE.InstancedMesh(screenProtoGeo, liveScreenMat, count);
    lobbyScreenInst = new THREE.InstancedMesh(screenProtoGeo, lobbyScreenMat, count);
    liveScreenInst.frustumCulled = false;
    lobbyScreenInst.frustumCulled = false;
    liveScreenInst.matrixAutoUpdate = false;
    lobbyScreenInst.matrixAutoUpdate = false;
    for (let i = 0; i < count; i++) {
      liveScreenInst.setMatrixAt(i, specs[i].isOccupied ? specs[i].matrix : zeroMat);
      lobbyScreenInst.setMatrixAt(i, specs[i].isOccupied ? zeroMat : specs[i].matrix);
    }
    liveScreenInst.instanceMatrix.needsUpdate = true;
    lobbyScreenInst.instanceMatrix.needsUpdate = true;
    root.add(liveScreenInst, lobbyScreenInst);
    disposables.push(liveScreenInst, lobbyScreenInst);
  }

  // GPU-Instanced Seated Esports Pro Players for all 128 Pods (~5 draw calls total!)
  const sharedGamerMats = getSharedPlayerMaterials();
  const gamerAccentMarkerMat = new THREE.MeshStandardMaterial();
  const gamerAccentBaseMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.44,
    metalness: 0.14,
  });
  disposables.push(gamerAccentBaseMat);

  const gamerProto = buildSeatedFleetGamerProto(mats, {
    hoodieMat: sharedGamerMats.hoodieMat,
    pantsMat: sharedGamerMats.pantsMat,
    skinMat: sharedGamerMats.skinMat,
    accentMat: gamerAccentMarkerMat,
    capMat: mats.blackPlastic,
  });
  gamerProto.updateMatrixWorld(true);

  const gamerBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  gamerProto.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    const mat = m.material as THREE.Material;
    let list = gamerBuckets.get(mat);
    if (!list) {
      list = [];
      gamerBuckets.set(mat, list);
    }
    list.push(normalizeGeo(m.geometry, m.matrixWorld));
  });

  const fleetGamerInsts: THREE.InstancedMesh[] = [];
  let gamerAccentInst: THREE.InstancedMesh | null = null;
  for (const [origMat, geos] of gamerBuckets.entries()) {
    const merged = mergeBucketGeos(geos);
    if (!merged) continue;
    disposables.push(merged);

    const isGamerAccent = origMat === gamerAccentMarkerMat;
    const targetMat = isGamerAccent ? gamerAccentBaseMat : origMat;
    const inst = new THREE.InstancedMesh(merged, targetMat, count);
    inst.frustumCulled = false;
    inst.matrixAutoUpdate = false;
    inst.castShadow = castShadows && (origMat === sharedGamerMats.hoodieMat || isGamerAccent);
    inst.receiveShadow = castShadows;
    for (let i = 0; i < count; i++) {
      inst.setMatrixAt(i, specs[i].isOccupied ? specs[i].matrix : zeroMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
    fleetGamerInsts.push(inst);
    disposables.push(inst);
    if (isGamerAccent) gamerAccentInst = inst;
  }
  gamerAccentMarkerMat.dispose();

  // Dedicated Ultra-High-Detail Hero Pod Station (shown ONLY when user clicks a pod `#01`..`#128` for 1st-person close-up!)
  const heroAccentMat = new THREE.MeshStandardMaterial({
    color: '#2b6fb6',
    bumpMap: mats.leather.bumpMap,
    bumpScale: 0.006,
    roughness: 0.46,
    metalness: 0.05,
  });
  const heroStation = buildGamingStation(mats, {
    screenMat: lobbyScreenMat,
    accentLeather: heroAccentMat,
    ledHex: '#38BDF8',
    ledBlue,
    withPlatform: true,
    withPS5: true,
    platRadius: 1.06,
  });
  const heroSeatedGamer = buildArticulatedEsportsPlayer(mats, {
    accentHex: '#F5C451',
    ledHex: '#F5C451',
    withShadow: false,
  });
  poseEsportsPlayerSeated(heroSeatedGamer, 0.15, 0);
  heroSeatedGamer.root.visible = false;
  heroStation.group.add(heroSeatedGamer.root);

  heroStation.group.visible = false;
  heroStation.group.matrixAutoUpdate = false;
  let heroScreenMesh: THREE.Mesh | null = null;
  heroStation.group.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.name === 'podScreen') heroScreenMesh = m;
  });
  root.add(heroStation.group);
  disposables.push(heroAccentMat, heroStation.led, heroSeatedGamer);

  // 1 Single Draw Call for all 128 Billboard Pod Badges (#01..#128) via Power-of-Two 2048x1024 8x16 Atlas
  const COLS = 8;
  const ROWS = 16;
  const CW = 256;
  const CH = 64;
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = COLS * CW;
  atlasCanvas.height = ROWS * CH;
  const actx = atlasCanvas.getContext('2d')!;
  const atlasTex = new THREE.CanvasTexture(atlasCanvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.generateMipmaps = true;
  atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
  atlasTex.magFilter = THREE.LinearFilter;
  atlasTex.anisotropy = maxAniso;
  disposables.push(atlasTex);

  const drawBadgeCell = (idx: number, slot: number, label: string, hex: string) => {
    const col = idx % COLS;
    const row = Math.floor(idx / COLS);
    const ox = col * CW;
    const oy = row * CH;
    actx.clearRect(ox, oy, CW, CH);
    actx.fillStyle = 'rgba(6, 10, 19, 0.92)';
    actx.beginPath();
    actx.roundRect(ox + 10, oy + 8, CW - 20, CH - 16, 18);
    actx.fill();
    actx.strokeStyle = hex;
    actx.lineWidth = 3;
    actx.stroke();
    actx.font = '900 21px system-ui, -apple-system, monospace';
    actx.fillStyle = hex;
    actx.textAlign = 'center';
    actx.textBaseline = 'middle';
    const numStr = slot < 100 ? String(slot).padStart(2, '0') : String(slot);
    actx.fillText(`#${numStr} ${label.slice(0, 9)}`, ox + CW / 2, oy + CH / 2 + 1);
  };

  const badgeGeo = new THREE.PlaneGeometry(1.78, 0.45);
  const cellAttr = new Float32Array(count * 2);
  const hideAttr = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    cellAttr[i * 2] = i % COLS;
    cellAttr[i * 2 + 1] = Math.floor(i / COLS);
    hideAttr[i] = 0;
  }
  badgeGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cellAttr, 2));
  const hideInstAttr = new THREE.InstancedBufferAttribute(hideAttr, 1);
  badgeGeo.setAttribute('aHidden', hideInstAttr);

  const badgeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uAtlas: { value: atlasTex } },
    vertexShader: `
      attribute vec2 aCell;
      attribute float aHidden;
      varying vec2 vCellUv;
      varying float vAlpha;
      void main() {
        vec2 safeUv = mix(vec2(0.025, 0.06), vec2(0.975, 0.94), uv);
        vCellUv = vec2((aCell.x + safeUv.x) / 8.0, (15.0 - aCell.y + safeUv.y) / 16.0);
        vec4 worldCenter = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float dist = distance(worldCenter.xyz, cameraPosition);
        vAlpha = (1.0 - aHidden) * smoothstep(5.5, 10.5, dist) * (1.0 - smoothstep(42.0, 52.0, dist));
        vec4 mvCenter = viewMatrix * worldCenter;
        mvCenter.xy += position.xy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: `
      uniform sampler2D uAtlas;
      varying vec2 vCellUv;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.02) discard;
        vec4 c = texture2D(uAtlas, vCellUv);
        gl_FragColor = vec4(c.rgb, c.a * vAlpha);
      }
    `,
  });
  disposables.push(badgeGeo, badgeMat);

  const badgeInst = new THREE.InstancedMesh(badgeGeo, badgeMat, count);
  badgeInst.frustumCulled = false;
  badgeInst.matrixAutoUpdate = false;
  const bMat4 = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    bMat4.makeTranslation(specs[i].badgePos.x, specs[i].badgePos.y, specs[i].badgePos.z);
    badgeInst.setMatrixAt(i, bMat4);
  }
  badgeInst.instanceMatrix.needsUpdate = true;
  root.add(badgeInst);
  disposables.push(badgeInst);

  // Per-slot state tracking for zero-allocation, zero-buffer-upload steady-state frames!
  const lastKeys = new Array<string>(count).fill('__init__');
  const leatherGoldCol = new THREE.Color('#c8922f');
  const leatherEmeraldCol = new THREE.Color('#0f9f6e');
  const leatherBlueCol = new THREE.Color('#2b6fb6');
  const ledGoldCol = new THREE.Color('#F5C451');
  const ledEmeraldCol = new THREE.Color('#00F59B');
  const ledBlueCol = new THREE.Color('#38BDF8');
  const tmpCol = new THREE.Color();
  const baseLedScale = bloomEnabled ? 1.85 : 1.04;
  const hoverLedScale = bloomEnabled ? 3.2 : 1.28;
  let prevSelected: number | null = -1;
  let prevHover: number | null = -1;

  const syncHeroPod = (
    selSlot: number | null,
    getParticipant: (slot: number) => { nickname: string; badge?: string | null } | undefined,
    isSlotWalking?: (slot: number) => boolean
  ) => {
    if (selSlot === null || selSlot < 1 || selSlot > count) {
      heroStation.group.visible = false;
      heroSeatedGamer.root.visible = false;
      return;
    }
    const selIdx = selSlot - 1;
    const p = getParticipant(selSlot);
    const walking = isSlotWalking?.(selSlot) ?? false;
    const seatedOccupied = Boolean(p) && !walking;
    const isClub = p?.badge === 'BROTHERS_CLUB';
    heroStation.group.visible = true;
    heroStation.group.matrix.copy(specs[selIdx].matrix);
    heroStation.group.matrixWorldNeedsUpdate = true;
    heroAccentMat.color.copy(p ? (isClub ? leatherGoldCol : leatherEmeraldCol) : leatherBlueCol);
    heroStation.led.color
      .copy(p ? (isClub ? ledGoldCol : ledEmeraldCol) : ledBlueCol)
      .multiplyScalar(bloomEnabled ? 2.1 : 1.08);
    heroSeatedGamer.root.visible = seatedOccupied;
    if (seatedOccupied) {
      heroSeatedGamer.accentMat.color.copy(isClub ? ledGoldCol : ledEmeraldCol);
      heroSeatedGamer.ledMat.color
        .copy(isClub ? ledGoldCol : ledEmeraldCol)
        .multiplyScalar(bloomEnabled ? 1.85 : 1.05);
    }
    if (heroScreenMesh) {
      heroScreenMesh.material = seatedOccupied ? liveScreenMat : lobbyScreenMat;
    }
  };

  const setSlotGamerVisible = (idx: number, vis: boolean) => {
    const m = vis ? specs[idx].matrix : zeroMat;
    for (const inst of fleetGamerInsts) {
      inst.setMatrixAt(idx, m);
      inst.instanceMatrix.needsUpdate = true;
    }
  };

  const setSlotFleetVisible = (idx: number, vis: boolean, occupied: boolean) => {
    const m = vis ? specs[idx].matrix : zeroMat;
    for (const inst of fleetBodyInsts) {
      inst.setMatrixAt(idx, m);
      inst.instanceMatrix.needsUpdate = true;
    }
    if (liveScreenInst && lobbyScreenInst) {
      liveScreenInst.setMatrixAt(idx, vis && occupied ? specs[idx].matrix : zeroMat);
      lobbyScreenInst.setMatrixAt(idx, vis && !occupied ? specs[idx].matrix : zeroMat);
      liveScreenInst.instanceMatrix.needsUpdate = true;
      lobbyScreenInst.instanceMatrix.needsUpdate = true;
    }
  };

  const setHoverAndPulse: InstancedPodFleet['setHoverAndPulse'] = (
    hoverSlot,
    selectedSlot,
    pulse,
    getParticipant,
    isSlotWalking
  ) => {
    let atlasDirty = false;
    let screensDirty = false;
    let accentDirty = false;
    let gamerAccentDirty = false;
    let gamerMatrixDirty = false;
    let ledDirty = false;

    // Gentle global LED breathing via 1 single uniform scalar (ZERO per-frame GPU buffer uploads!)
    const globalPulse = bloomEnabled ? 0.88 + pulse * 0.24 : 0.94 + pulse * 0.1;
    ledBaseMat.color.setScalar(globalPulse);

    if (selectedSlot !== prevSelected) {
      if (prevSelected !== null && prevSelected >= 1 && prevSelected <= count) {
        const oldIdx = prevSelected - 1;
        const oldSeated = Boolean(getParticipant(prevSelected)) && !(isSlotWalking?.(prevSelected) ?? false);
        setSlotFleetVisible(oldIdx, true, oldSeated);
        setSlotGamerVisible(oldIdx, oldSeated);
      }
      if (selectedSlot !== null && selectedSlot >= 1 && selectedSlot <= count) {
        setSlotFleetVisible(selectedSlot - 1, false, false);
        setSlotGamerVisible(selectedSlot - 1, false);
      }
      prevSelected = selectedSlot;
      const selSpec =
        selectedSlot !== null && selectedSlot >= 1 && selectedSlot <= count
          ? specs[selectedSlot - 1]
          : null;
      const selLen = selSpec
        ? Math.max(0.001, Math.hypot(selSpec.badgePos.x, selSpec.badgePos.z))
        : 1;
      const inX = selSpec ? -selSpec.badgePos.x / selLen : 0;
      const inZ = selSpec ? -selSpec.badgePos.z / selLen : 0;

      for (let i = 0; i < count; i++) {
        let hidden = specs[i].slot === selectedSlot ? 1 : 0;
        if (!hidden && selSpec) {
          const bp = specs[i].badgePos;
          const dx = bp.x - selSpec.badgePos.x;
          const dz = bp.z - selSpec.badgePos.z;
          const forwardDist = dx * inX + dz * inZ;
          const lateralDist = Math.abs(dx * -inZ + dz * inX);
          if (
            forwardDist > 0.8 &&
            forwardDist < 22.0 &&
            lateralDist < 5.0 &&
            bp.y <= selSpec.badgePos.y + 0.8
          ) {
            hidden = 1;
          }
        }
        hideAttr[i] = hidden;
      }
      hideInstAttr.needsUpdate = true;
      syncHeroPod(selectedSlot, getParticipant, isSlotWalking);
    }

    const hoverChanged = hoverSlot !== prevHover;
    prevHover = hoverSlot;

    for (let i = 0; i < count; i++) {
      const slot = specs[i].slot;
      const p = getParticipant(slot);
      const walking = isSlotWalking?.(slot) ?? false;
      const seatedOccupied = Boolean(p) && !walking;
      const isClub = p?.badge === 'BROTHERS_CLUB';
      const key = p ? `${p.nickname}:${p.badge ?? ''}:${walking ? 'W' : 'S'}` : '';
      const stateChanged = key !== lastKeys[i];

      if (stateChanged) {
        lastKeys[i] = key;
        const hex = p ? (isClub ? '#F5C451' : '#00F59B') : '#38BDF8';
        drawBadgeCell(i, slot, p ? p.nickname.replace(/^BRS_/i, '') : 'ВІЛЬНО', hex);
        atlasDirty = true;

        if (accentInst) {
          accentInst.setColorAt(i, p ? (isClub ? leatherGoldCol : leatherEmeraldCol) : leatherBlueCol);
          accentDirty = true;
        }
        if (gamerAccentInst && seatedOccupied) {
          gamerAccentInst.setColorAt(i, isClub ? ledGoldCol : ledEmeraldCol);
          gamerAccentDirty = true;
        }
        if (slot !== selectedSlot) {
          const gm = seatedOccupied ? specs[i].matrix : zeroMat;
          for (const inst of fleetGamerInsts) {
            inst.setMatrixAt(i, gm);
          }
          gamerMatrixDirty = true;
          if (liveScreenInst && lobbyScreenInst) {
            liveScreenInst.setMatrixAt(i, seatedOccupied ? specs[i].matrix : zeroMat);
            lobbyScreenInst.setMatrixAt(i, seatedOccupied ? zeroMat : specs[i].matrix);
            screensDirty = true;
          }
        } else {
          syncHeroPod(selectedSlot, getParticipant, isSlotWalking);
        }
      }

      if ((stateChanged || hoverChanged) && ledInst) {
        const base = p ? (isClub ? ledGoldCol : ledEmeraldCol) : ledBlueCol;
        const k = slot === hoverSlot ? hoverLedScale : walking ? hoverLedScale * 1.15 : baseLedScale;
        tmpCol.copy(base).multiplyScalar(k);
        ledInst.setColorAt(i, tmpCol);
        ledDirty = true;
      }
    }

    if (atlasDirty) atlasTex.needsUpdate = true;
    if (accentDirty && accentInst?.instanceColor) accentInst.instanceColor.needsUpdate = true;
    if (gamerAccentDirty && gamerAccentInst?.instanceColor) gamerAccentInst.instanceColor.needsUpdate = true;
    if (gamerMatrixDirty) {
      for (const inst of fleetGamerInsts) {
        inst.instanceMatrix.needsUpdate = true;
      }
    }
    if (screensDirty && liveScreenInst && lobbyScreenInst) {
      liveScreenInst.instanceMatrix.needsUpdate = true;
      lobbyScreenInst.instanceMatrix.needsUpdate = true;
    }
    if (ledDirty && ledInst?.instanceColor) ledInst.instanceColor.needsUpdate = true;
  };

  // Initialize initial colors/atlas immediately!
  setHoverAndPulse(null, null, 1, (slot) => {
    const sp = specs[slot - 1];
    if (!sp || !sp.isOccupied) return undefined;
    return { nickname: sp.label, badge: sp.isClub ? 'BROTHERS_CLUB' : 'NONE' };
  });

  return { root, setHoverAndPulse };
}
