import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BUNKER_MEDIA } from '@/lib/visual-assets';
import type { JarState, Match, Participant } from '@/lib/types';
import {
  batchStaticMeshes,
  buildBroadcastSwitcher,
  buildCurvedMonitor,
  buildGamingChair,
  buildGamingDesk,
  buildGamingStation,
  buildInstancedPodFleet,
  buildMiniGoal,
  buildServerRack,
  buildTrophy,
  createBunkerMaterials,
  createConcreteTexture,
  disposeModelCache,
  ledMaterial,
  type PodFleetItemSpec,
  rbox,
  roundedRectShape,
} from './models';

export type LandmarkPreset = 'ZSU_VIP' | 'AUTOVAR_BAY' | 'DUEL_STAGE';

export interface CameraGoal {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

export interface BunkerSceneOptions {
  container: HTMLDivElement;
  videoEl: HTMLVideoElement | null;
  maxSlots: number;
  initialCamera: CameraGoal;
  getParticipantBySlot: () => Map<number, Participant>;
  getJar: () => JarState;
  getFeaturedMatch: () => Match | null;
  getCameraGoal: () => CameraGoal;
  getSelectedSlot: () => number | null;
  orbitOffset: { current: { yaw: number; pitch: number } };
  onHoverSlot: (slot: number | null) => void;
  onSelectPod: (slot: number, pos: [number, number, number], look: [number, number, number]) => void;
  onHoverLandmark?: (label: string | null) => void;
  onSelectLandmark?: (preset: LandmarkPreset) => void;
  onRegisterFocusPod?: (fn: (slot: number) => void) => void;
}

const DUEL_SCALE = 1.75;
const STUDIO_POD_CAPACITY = 128;

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
  const cr = w / h;
  let dw = w;
  let dh = h;
  let dx = 0;
  let dy = 0;
  if (ir > cr) {
    dh = h;
    dw = h * ir;
    dx = (w - dw) * 0.5;
  } else {
    dw = w;
    dh = w / ir;
    dy = (h - dh) * 0.5;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
}

/**
 * Photorealistic EA SPORTS FC 27 Live 1v1 Broadcast Screen (Tele-Cam night stadium + live Scorebug + Radar + Stamina HUD).
 */
function createLiveFcMatchScreen(getFeaturedMatch: () => Match | null): {
  tex: THREE.CanvasTexture;
  redraw: (elapsedSec: number) => void;
} {
  const W = 768;
  const H = 408;
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = W;
  baseCanvas.height = H;
  const bctx = baseCanvas.getContext('2d')!;

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  function bakeStaticLayer(loadedImg: HTMLImageElement | null) {
    if (loadedImg) {
      drawCoverImage(bctx, loadedImg, W, H);
    } else {
      for (let i = 0; i < 12; i++) {
        bctx.fillStyle = i % 2 === 0 ? '#185c2d' : '#1d6b35';
        bctx.fillRect((i * W) / 12, 0, W / 12 + 1, H);
      }
    }
    const topGrad = bctx.createLinearGradient(0, 0, 0, 76);
    topGrad.addColorStop(0, 'rgba(4, 7, 15, 0.65)');
    topGrad.addColorStop(1, 'rgba(4, 7, 15, 0)');
    bctx.fillStyle = topGrad;
    bctx.fillRect(0, 0, W, 76);

    const botGrad = bctx.createLinearGradient(0, H - 96, 0, H);
    botGrad.addColorStop(0, 'rgba(4, 7, 15, 0)');
    botGrad.addColorStop(1, 'rgba(4, 7, 15, 0.72)');
    bctx.fillStyle = botGrad;
    bctx.fillRect(0, H - 96, W, 96);

    // Top-Right EA FC Live Broadcast Watermark (static)
    bctx.fillStyle = 'rgba(8, 12, 22, 0.78)';
    bctx.beginPath();
    bctx.roundRect(W - 148, 14, 130, 26, 7);
    bctx.fill();
    bctx.fillStyle = '#EF4444';
    bctx.beginPath();
    bctx.arc(W - 133, 27, 4, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = '#F8FAFC';
    bctx.font = '800 10px system-ui, sans-serif';
    bctx.textAlign = 'left';
    bctx.textBaseline = 'middle';
    bctx.fillText('EA FC 27 • 120FPS', W - 123, 28);

    // Active Player Cursor Indicators (static)
    for (const [cx, cy, col] of [
      [362, 174, '#F5C451'],
      [411, 178, '#00F59B'],
    ] as const) {
      bctx.fillStyle = col;
      bctx.beginPath();
      bctx.moveTo(cx, cy + 10);
      bctx.lineTo(cx - 6, cy);
      bctx.lineTo(cx + 6, cy);
      bctx.closePath();
      bctx.fill();
    }
  }

  bakeStaticLayer(null);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    bakeStaticLayer(img);
    redraw(0);
  };
  img.src = BUNKER_MEDIA.screenFcMatch;

  function redraw(elapsedSec: number) {
    ctx.drawImage(baseCanvas, 0, 0);

    const m = getFeaturedMatch();
    const p1Full = (m?.player1?.nickname || 'BRS_YoungChamp18').replace(/^BRS_/i, '');
    const p2Full = (m?.player2?.nickname || 'Elaizer').replace(/^BRS_/i, '');
    const p1Tag = p1Full.slice(0, 3).toUpperCase();
    const p2Tag = p2Full.slice(0, 3).toUpperCase();
    const s1 = m?.score1 ?? 2;
    const s2 = m?.score2 ?? 1;
    const totalSec = 78 * 60 + 14 + Math.floor(elapsedSec % 45);
    const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const ss = String(totalSec % 60).padStart(2, '0');

    // 1. Broadcast Scorebug (Top-Left)
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
    ctx.beginPath();
    ctx.roundRect(18, 14, 272, 32, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#F5C451';
    ctx.beginPath();
    ctx.roundRect(23, 18, 58, 24, 5);
    ctx.fill();
    ctx.fillStyle = '#090D16';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BUNKER', 52, 30);

    ctx.fillStyle = '#F5C451';
    ctx.fillRect(87, 19, 3, 22);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText(p1Tag, 108, 30);

    ctx.fillStyle = '#141C2E';
    ctx.beginPath();
    ctx.roundRect(128, 18, 52, 24, 5);
    ctx.fill();
    ctx.fillStyle = '#00F59B';
    ctx.font = '900 14px monospace';
    ctx.fillText(`${s1} - ${s2}`, 154, 31);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText(p2Tag, 201, 30);
    ctx.fillStyle = '#00F59B';
    ctx.fillRect(220, 19, 3, 22);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 12px monospace';
    ctx.fillText(`${mm}:${ss}`, 257, 31);
    ctx.restore();

    // 2. Bottom Player Stamina Plates
    const drawPlayerPlate = (x: number, alignRight: boolean, name: string, accent: string) => {
      ctx.save();
      ctx.fillStyle = 'rgba(7, 11, 20, 0.84)';
      ctx.beginPath();
      ctx.roundRect(x, H - 52, 172, 36, 6);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(alignRight ? x + 168 : x, H - 52, 4, 36);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = alignRight ? 'right' : 'left';
      ctx.fillText(name.slice(0, 15), alignRight ? x + 160 : x + 12, H - 36);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 12, H - 25, 148, 4);
      ctx.fillStyle = '#00F59B';
      ctx.fillRect(x + 12, H - 25, 122, 4);
      ctx.restore();
    };
    drawPlayerPlate(18, false, p1Full, '#F5C451');
    drawPlayerPlate(W - 190, true, p2Full, '#00F59B');

    // 3. Bottom-Center 2D Tactical Pitch Radar
    const rx = W / 2 - 72;
    const ry = H - 78;
    const rw = 144;
    const rh = 64;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 28, 20, 0.82)';
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(rx + 5, ry + 5, rw - 10, rh - 10);
    ctx.beginPath();
    ctx.moveTo(W / 2, ry + 5);
    ctx.lineTo(W / 2, ry + rh - 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, ry + rh / 2, 10, 0, Math.PI * 2);
    ctx.stroke();

    for (let p = 0; p < 10; p++) {
      const side = p < 5 ? -1 : 1;
      const basePx = W / 2 + side * (12 + (p % 5) * 11) + Math.sin(elapsedSec * 1.4 + p * 1.7) * 6;
      const basePy = ry + 12 + ((p * 17) % (rh - 24)) + Math.cos(elapsedSec * 1.2 + p) * 3;
      ctx.fillStyle = side < 0 ? '#F5C451' : '#00F59B';
      ctx.beginPath();
      ctx.arc(basePx, basePy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(W / 2 + Math.sin(elapsedSec * 1.8) * 10, ry + rh / 2 + Math.cos(elapsedSec * 1.5) * 6, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    tex.needsUpdate = true;
  }

  redraw(0);
  return { tex, redraw };
}

/**
 * Photorealistic EA SPORTS FC 27 Pre-Match Stadium Lobby Screen for available pods (#01..#24).
 */
function createLobbyFcScreen(): {
  tex: THREE.CanvasTexture;
  redraw: () => void;
} {
  const W = 1024;
  const H = 544;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  let loadedImg: HTMLImageElement | null = null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    loadedImg = img;
    redraw();
  };
  img.src = BUNKER_MEDIA.screenFcLobby;

  function redraw() {
    if (loadedImg) {
      drawCoverImage(ctx, loadedImg, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#07111e');
      g.addColorStop(1, '#103824');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle top & bottom console vignette (keeps center match ball & stadium floodlights crystal clear!)
    const topV = ctx.createLinearGradient(0, 0, 0, 130);
    topV.addColorStop(0, 'rgba(5, 8, 16, 0.82)');
    topV.addColorStop(1, 'rgba(5, 8, 16, 0)');
    ctx.fillStyle = topV;
    ctx.fillRect(0, 0, W, 130);

    const botV = ctx.createLinearGradient(0, H - 115, 0, H);
    botV.addColorStop(0, 'rgba(5, 8, 16, 0)');
    botV.addColorStop(1, 'rgba(5, 8, 16, 0.88)');
    ctx.fillStyle = botV;
    ctx.fillRect(0, H - 115, W, 115);

    // Top-Left EA SPORTS FC 27 • BUNKER 1v1 Header Badge
    ctx.save();
    ctx.fillStyle = '#F5C451';
    ctx.beginPath();
    ctx.roundRect(28, 22, 152, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#070B14';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EA SPORTS FC 27', 104, 38);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BUNKER 1v1 • ТУРНІРНЕ ЛОБІ', 194, 39);

    // Top-Right Console Telemetry Pill
    ctx.fillStyle = 'rgba(8, 13, 24, 0.82)';
    ctx.beginPath();
    ctx.roundRect(W - 306, 22, 278, 32, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.stroke();
    ctx.fillStyle = '#00F59B';
    ctx.beginPath();
    ctx.arc(W - 288, 38, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 13px monospace';
    ctx.fillText('PS5 PRO • PING 12ms • AUTO-VAR', W - 274, 39);

    // Upper-Left Sleek Glass Mode Card (does NOT cover center ball or goal!)
    ctx.fillStyle = 'rgba(7, 12, 22, 0.76)';
    ctx.beginPath();
    ctx.roundRect(28, 70, 316, 92, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 196, 81, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.font = '800 12px monospace';
    ctx.fillText('● КАПСУЛА ВІЛЬНА ДО БРОНЮВАННЯ', 44, 94);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillText('SWISS ЛІГА ЧЕМПІОНІВ • BO3', 44, 121);
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('🇺🇦 Благодійний внесок 100% на Банку ЗСУ', 44, 145);

    // Bottom PlayStation DualSense Action Bar
    ctx.fillStyle = 'rgba(7, 11, 20, 0.84)';
    ctx.beginPath();
    ctx.roundRect(28, H - 62, W - 56, 42, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    // [X] Primary CTA Pill
    ctx.fillStyle = '#F5C451';
    ctx.beginPath();
    ctx.roundRect(38, H - 55, 268, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#070B14';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillText('✕  ЗАЙНЯТИ КАПСУЛУ (15 СЕК)', 52, H - 40);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('△  СІТКА ЛІГИ ЧЕМПІОНІВ        □  ТЕСТ КОНТРОЛЕРА DUALSENSE        ○  ОГЛЯД ЗАЛУ', 332, H - 40);
    ctx.restore();

    tex.needsUpdate = true;
  }

  redraw();
  return { tex, redraw };
}

export function createBunkerScene(opts: BunkerSceneOptions): () => void {
  const { container } = opts;
  let disposed = false;
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || 720;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b14');
  scene.fog = new THREE.FogExp2('#070b14', 0.0031);

  const camera = new THREE.PerspectiveCamera(opts.initialCamera.fov, width / height, 0.1, 280);
  camera.position.copy(opts.initialCamera.pos);
  const currentLook = opts.initialCamera.look.clone();
  camera.lookAt(currentLook);

  const isMobileViewport = width < 768;
  const bloomEnabled = !isMobileViewport;
  let renderer: THREE.WebGLRenderer;
  try {
    // On mobile (Apple TBDR / Adreno), native hardware MSAA in tile memory is nearly free AND
    // eliminates jagged staircase squares without 13 offscreen HalfFloat EffectComposer passes!
    renderer = new THREE.WebGLRenderer({
      antialias: isMobileViewport,
      powerPreference: 'high-performance',
    });
  } catch {
    return () => { };
  }
  const pixelRatio = Math.min(window.devicePixelRatio || 1, isMobileViewport ? 2 : 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isMobileViewport ? 1.12 : 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.style.touchAction = 'pan-y';
  container.appendChild(renderer.domElement);

  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobileViewport ? 4 : 8);

  // Desktop Post-processing: 2x MSAA render target + half-res high-threshold neon bloom.
  // Mobile renders directly to hardware-MSAA Retina backbuffer (2.0x DPR) for crisp 60 FPS!
  let rt: THREE.WebGLRenderTarget | null = null;
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (bloomEnabled) {
    rt = new THREE.WebGLRenderTarget(Math.floor(width * pixelRatio), Math.floor(height * pixelRatio), {
      type: THREE.HalfFloatType,
      samples: 2,
    });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
      0.34,
      0.42,
      1.25
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = isMobileViewport ? 0.52 : 0.34;
  pmrem.dispose();

  const texLoader = new THREE.TextureLoader();
  const mats = createBunkerMaterials();
  const disposables: Array<{ dispose: () => void }> = [];

  // ---------------------------------------------------------------- Lights
  scene.add(new THREE.HemisphereLight('#8fa0bc', '#0c111b', isMobileViewport ? 1.06 : 0.82));

  const shadowRes = isMobileViewport ? 1024 : 1536;
  const stageKey = new THREE.SpotLight('#fff1d6', 540, 56, 0.64, 0.65, 1.55);
  stageKey.position.set(0, 28, 2);
  stageKey.target.position.set(0, 0, 0);
  stageKey.castShadow = true;
  stageKey.shadow.mapSize.set(shadowRes, shadowRes);
  stageKey.shadow.bias = -0.00025;
  stageKey.shadow.normalBias = 0.025;
  stageKey.shadow.camera.near = 8;
  stageKey.shadow.camera.far = 52;
  scene.add(stageKey, stageKey.target);

  const hallKey = new THREE.SpotLight('#ffe2b5', isMobileViewport ? 860 : 760, 115, 1.18, 0.85, 1.4);
  hallKey.position.set(0, 38, 6);
  hallKey.target.position.set(0, 2, -22);
  // Wide 115m cone would stretch 1024px into 14cm blocky shadow squares on mobile; keep crisp shadows focused on stageKey!
  hallKey.castShadow = !isMobileViewport;
  if (!isMobileViewport) {
    hallKey.shadow.mapSize.set(shadowRes, shadowRes);
    hallKey.shadow.bias = -0.00035;
    hallKey.shadow.normalBias = 0.03;
    hallKey.shadow.camera.near = 10;
    hallKey.shadow.camera.far = 110;
  }
  scene.add(hallKey, hallKey.target);

  if (!isMobileViewport) {
    // Dedicated architectural accent light on the Elevated North Champions Vault Portal
    const doorSpot = new THREE.SpotLight('#ffd699', 135, 60, 0.72, 0.75, 1.4);
    doorSpot.position.set(0, 27, -34);
    doorSpot.target.position.set(0, 19.5, -56.0);
    scene.add(doorSpot, doorSpot.target);

    // Amphitheater bowl fill lights so all 4 tiers (128 pods) gleam evenly
    const bowlFillL = new THREE.PointLight('#ffdca8', 180, 68, 1.45);
    bowlFillL.position.set(-28, 19, -28);
    const bowlFillR = new THREE.PointLight('#bae6fd', 180, 68, 1.45);
    bowlFillR.position.set(28, 19, -28);
    scene.add(bowlFillL, bowlFillR);
  }

  const pitchGlow = new THREE.PointLight('#00F59B', 14, 22, 1.7);
  pitchGlow.position.set(0, 3.4, 0);
  scene.add(pitchGlow);

  const leftWash = new THREE.PointLight('#F5A623', isMobileViewport ? 165 : 120, 66, 1.45);
  leftWash.position.set(-30, 12, 2);
  const rightWash = new THREE.PointLight('#38BDF8', isMobileViewport ? 165 : 120, 66, 1.45);
  rightWash.position.set(30, 12, 2);
  scene.add(leftWash, rightWash);

  // ---------------------------------------------------------------- Materials
  const floorTex = createConcreteTexture('floor');
  floorTex.repeat.set(16, 16);
  floorTex.anisotropy = maxAniso;
  const wallTex = createConcreteTexture('wall');
  wallTex.repeat.set(12, 2);
  wallTex.anisotropy = maxAniso;
  const terraceTex = createConcreteTexture('wall');
  terraceTex.repeat.set(8, 1);
  terraceTex.anisotropy = maxAniso;
  const studioBackdropTex = texLoader.load(BUNKER_MEDIA.studioBackdrop);
  studioBackdropTex.wrapS = THREE.MirroredRepeatWrapping;
  studioBackdropTex.wrapT = THREE.ClampToEdgeWrapping;
  studioBackdropTex.repeat.set(8, 1);
  studioBackdropTex.colorSpace = THREE.SRGBColorSpace;
  studioBackdropTex.minFilter = THREE.LinearMipmapLinearFilter;
  studioBackdropTex.anisotropy = maxAniso;
  disposables.push(floorTex, wallTex, terraceTex, studioBackdropTex);

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    bumpMap: isMobileViewport ? null : floorTex,
    bumpScale: 0.012,
    color: '#959fb0',
    roughness: 0.48,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    bumpMap: isMobileViewport ? null : wallTex,
    bumpScale: 0.018,
    color: '#9ea8ba',
    roughness: 0.9,
    metalness: 0.02,
  });
  const studioBackdropMat = new THREE.MeshStandardMaterial({
    map: studioBackdropTex,
    emissiveMap: studioBackdropTex,
    emissive: new THREE.Color('#ffe5bd'),
    emissiveIntensity: 0.96,
    roughness: 0.58,
    metalness: 0.22,
    side: THREE.BackSide,
  });
  const terraceMat = new THREE.MeshStandardMaterial({
    map: terraceTex,
    bumpMap: isMobileViewport ? null : terraceTex,
    bumpScale: 0.014,
    color: '#8a94a6',
    roughness: 0.86,
    metalness: 0.02,
  });
  const gunmetal = new THREE.MeshStandardMaterial({ color: '#1b212c', roughness: 0.38, metalness: 0.8 });
  const ledIntensity = bloomEnabled ? 2.2 : 1.08;
  const amberLed = ledMaterial('#F5A623', ledIntensity);
  const emeraldLed = ledMaterial('#00F59B', ledIntensity);
  const blueLed = ledMaterial('#38BDF8', bloomEnabled ? 2.4 : 1.08);
  disposables.push(floorMat, wallMat, studioBackdropMat, terraceMat, gunmetal, amberLed, emeraldLed, blueLed);

  // ---------------------------------------------------------------- Panoramic Studio Shell & Dome Architecture
  const floor = new THREE.Mesh(new THREE.CircleGeometry(64, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Lower concrete plinth (y = 0..8.6) + Upper Photorealistic Panoramic Broadcast Studio Wall & VIP Skybox Gallery (y = 8.2..31.2)
  const lowerWall = new THREE.Mesh(new THREE.CylinderGeometry(58, 58, 8.8, 96, 1, true), wallMat);
  lowerWall.position.y = 4.4;
  (lowerWall.material as THREE.Material).side = THREE.BackSide;
  lowerWall.receiveShadow = true;
  scene.add(lowerWall);

  const mezzanineCornice = new THREE.Mesh(new THREE.TorusGeometry(57.45, 0.32, 12, 160), gunmetal);
  mezzanineCornice.rotation.x = Math.PI / 2;
  mezzanineCornice.position.y = 8.45;
  scene.add(mezzanineCornice);

  const upperStudioWall = new THREE.Mesh(
    new THREE.CylinderGeometry(57.6, 57.6, 23.0, 96, 1, true),
    studioBackdropMat
  );
  upperStudioWall.position.y = 19.7;
  scene.add(upperStudioWall);

  // Glowing 360° Horizon Fascia Rings (from floor baseboard up to upper skybox gallery)
  for (const [ry, rMat] of [
    [0.26, amberLed],
    [4.45, emeraldLed],
    [8.85, amberLed],
    [16.2, blueLed],
    [23.4, amberLed],
  ] as const) {
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(57.3, 0.068, 8, 180), rMat);
    hRing.rotation.x = Math.PI / 2;
    hRing.position.y = ry;
    scene.add(hRing);
  }

  // Coffered Studio Dome Ceiling + Oculus Light Rings + HVAC Duct Ring
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(58, 96), wallMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 31.2;
  scene.add(ceiling);
  for (const [r, m] of [
    [15, amberLed],
    [28, blueLed],
    [42, amberLed],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.12, 8, 160), m);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 30.8;
    scene.add(ring);
  }
  const hvacDuct = new THREE.Mesh(new THREE.TorusGeometry(48.5, 0.52, 16, 128), gunmetal);
  hvacDuct.rotation.x = Math.PI / 2;
  hvacDuct.position.y = 28.2;
  scene.add(hvacDuct);

  // 16 Structural Mega-Buttress Columns + Angled Dome Steel Arch Ribs
  const pilasterGeo = rbox(2.4, 31.2, 1.8, 0.22, 3);
  const beamGeo = rbox(1.4, 1.2, 26, 0.18, 3);
  const archStrutGeo = rbox(1.1, 0.9, 14, 0.14, 2);
  const ledChannelGeo = rbox(0.14, 21, 0.14, 0.05, 2);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    // Skip columns on North Vault Portal (i = 12) and South Macro Camera Sightline (i = 4)
    if (i === 12 || i === 4) continue;
    const grp = new THREE.Group();
    grp.position.set(Math.cos(a) * 56.8, 0, Math.sin(a) * 56.8);
    grp.lookAt(0, 0, 0);
    const pil = new THREE.Mesh(pilasterGeo, gunmetal);
    pil.position.y = 15.6;
    const led = new THREE.Mesh(ledChannelGeo, i % 2 ? amberLed : emeraldLed);
    led.position.set(0, 19.5, 0.95);
    const arch = new THREE.Mesh(archStrutGeo, gunmetal);
    arch.position.set(0, 26.8, 5.2);
    arch.rotation.x = -0.52;
    const beam = new THREE.Mesh(beamGeo, gunmetal);
    beam.position.set(0, 30.3, 13);
    grp.add(pil, led, arch, beam);
    scene.add(grp);
  }

  // Elevated North Grand Champions Armored Vault Portal (crowning the top of the 4-tier 128-pod bowl!)
  const door = new THREE.Group();
  door.position.set(0, 20.2, -56.0);
  door.scale.setScalar(0.82);
  const doorFrame = new THREE.Mesh(new THREE.TorusGeometry(10.2, 0.9, 24, 96), gunmetal);
  const doorDisc = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.4, 1.2, 96), mats.blackMetal);
  doorDisc.rotation.x = Math.PI / 2;
  const doorLedMat = ledMaterial('#F5C451', 1.35);
  disposables.push(doorLedMat);
  const doorLed = new THREE.Mesh(new THREE.TorusGeometry(9.45, 0.08, 8, 128), doorLedMat);
  doorLed.position.z = 0.65;
  const innerHubRing = new THREE.Mesh(new THREE.TorusGeometry(7.75, 0.18, 14, 96), mats.gold);
  innerHubRing.position.z = 0.68;
  const shieldTex = texLoader.load(BUNKER_MEDIA.vaultShield);
  shieldTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(shieldTex);
  const shieldMat = new THREE.MeshStandardMaterial({
    map: shieldTex,
    emissiveMap: shieldTex,
    emissive: new THREE.Color('#ffd88a'),
    emissiveIntensity: 0.24,
    roughness: 0.62,
    metalness: 0.25,
  });
  disposables.push(shieldMat);
  const shield = new THREE.Mesh(new THREE.CircleGeometry(7.6, 96), shieldMat);
  shield.position.z = 0.62;
  for (let b = 0; b < 12; b++) {
    const ba = (b / 12) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 20), mats.chrome);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(Math.cos(ba) * 8.6, Math.sin(ba) * 8.6, 0.7);
    door.add(bolt);
    if (b % 2 === 0) {
      const spoke = new THREE.Mesh(rbox(0.36, 2.35, 0.28, 0.06), mats.chrome);
      spoke.position.set(Math.cos(ba) * 8.95, Math.sin(ba) * 8.95, 0.82);
      spoke.rotation.z = ba - Math.PI / 2;
      door.add(spoke);
    }
  }
  for (const sx of [-1, 1]) {
    const ramHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 4.2, 20), gunmetal);
    ramHousing.rotation.z = Math.PI / 2;
    ramHousing.position.set(sx * 11.4, 0, 0.6);
    const ramRod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.0, 20), mats.chrome);
    ramRod.rotation.z = Math.PI / 2;
    ramRod.position.set(sx * 9.8, 0, 0.6);
    door.add(ramHousing, ramRod);
  }
  door.add(doorFrame, doorDisc, doorLed, innerHubRing, shield);
  scene.add(door);

  // ---------------------------------------------------------------- 4-Tier 128-Player Amphitheater Bowl + 5 Radial Stairways + Balustrade
  function makeTerrace(
    innerR: number,
    outerR: number,
    h: number,
    a0: number,
    a1: number,
    lipMat: THREE.Material
  ) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, a0, a1, false);
    shape.absarc(0, 0, innerR, a1, a0, true);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: h,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 3,
      curveSegments: 72,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, terraceMat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(innerR - 0.04, 0.045, 6, 160, a1 - a0), lipMat);
    lip.rotation.x = Math.PI / 2;
    lip.rotation.z = a0;
    lip.position.y = h + 0.05;
    scene.add(mesh, lip);
  }

  // 4 Rising Stadium Tiers (Tier 1: 1.25m, Tier 2: 3.35m, Tier 3: 5.75m, Tier 4: 8.45m)
  makeTerrace(21.4, 26.8, 1.25, Math.PI * 0.12, Math.PI * 0.88, amberLed);
  makeTerrace(26.8, 33.4, 3.35, Math.PI * 0.08, Math.PI * 0.92, blueLed);
  makeTerrace(33.4, 40.4, 5.75, Math.PI * 0.03, Math.PI * 0.97, emeraldLed);
  makeTerrace(40.4, 48.0, 8.45, -Math.PI * 0.02, Math.PI * 1.02, amberLed);

  // Radial Illuminated Stairways climbing the terrace risers
  const stepBoxGeo = rbox(1.9, 0.26, 0.36, 0.03);
  const stepLedGeo = rbox(1.84, 0.022, 0.026, 0.005);
  const stairRisers: Array<[number, number, number, number]> = [
    [19.9, 0.0, 1.25, 4],
    [25.4, 1.25, 3.35, 5],
    [31.9, 3.35, 5.75, 5],
    [38.9, 5.75, 8.45, 6],
  ];
  for (const stairAng of [-Math.PI * 0.865, -Math.PI * 0.5, -Math.PI * 0.135]) {
    for (const [rStart, y0, y1, steps] of stairRisers) {
      for (let s = 0; s < steps; s++) {
        const frac = (s + 0.5) / steps;
        const r = rStart + s * 0.34;
        const y = THREE.MathUtils.lerp(y0, y1, frac);
        const grp = new THREE.Group();
        grp.position.set(Math.cos(stairAng) * r, y, Math.sin(stairAng) * r);
        grp.lookAt(0, y, 0);
        const stMesh = new THREE.Mesh(stepBoxGeo, gunmetal);
        stMesh.castShadow = true;
        stMesh.receiveShadow = true;
        const nosing = new THREE.Mesh(stepLedGeo, amberLed);
        nosing.position.set(0, 0.132, 0.165);
        grp.add(stMesh, nosing);
        scene.add(grp);
      }
    }
  }

  // Curved Tempered-Glass & Brushed-Chrome Safety Balustrade along back of Tier 4 (R = 47.8, y = 8.45..9.55)
  const balGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(47.8, 47.8, 1.05, 84, 1, true, Math.PI * 0.48, Math.PI * 1.04),
    mats.glass
  );
  balGlass.position.y = 9.02;
  scene.add(balGlass);
  const topRail = new THREE.Mesh(
    new THREE.TorusGeometry(47.8, 0.045, 10, 140, Math.PI * 1.04),
    mats.chrome
  );
  topRail.rotation.x = Math.PI / 2;
  topRail.rotation.z = -Math.PI * 0.02;
  topRail.position.y = 9.56;
  scene.add(topRail);
  const postRailGeo = rbox(0.065, 1.12, 0.065, 0.015);
  for (let p = 0; p <= 22; p++) {
    const a = THREE.MathUtils.lerp(-Math.PI * 1.01, Math.PI * 0.01, p / 22);
    const post = new THREE.Mesh(postRailGeo, mats.blackMetal);
    post.position.set(Math.cos(a) * 47.8, 9.02, Math.sin(a) * 47.8);
    post.lookAt(0, 9.02, 0);
    scene.add(post);
  }

  for (const [rad, hex] of [
    [15.5, '#F5C451'],
    [19.5, '#00F59B'],
  ] as const) {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(rad - 0.05, rad + 0.05, 160),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.45 })
    );
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.02;
    scene.add(r);
  }

  // South Broadcast Production Runway & Dual Pedestal Studio Cameras (fills South 360° orbit with zero extra draw calls!)
  const runway = new THREE.Mesh(rbox(7.2, 0.06, 26.0, 0.02, 1), mats.marble);
  runway.position.set(0, 0.03, 33.5);
  runway.receiveShadow = true;
  scene.add(runway);
  for (const sx of [-1, 1]) {
    const runwayTrim = new THREE.Mesh(rbox(0.05, 0.07, 25.6, 0.01, 1), sx < 0 ? amberLed : blueLed);
    runwayTrim.position.set(sx * 3.62, 0.045, 33.5);
    scene.add(runwayTrim);

    // Broadcast Studio Pedestal Camera Deck on South flank aimed at 1v1 stage
    const bcGrp = new THREE.Group();
    bcGrp.position.set(sx * 7.4, 0, 25.5);
    bcGrp.lookAt(0, 2.2, 0);
    const bcDais = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.16, 28), gunmetal);
    bcDais.position.y = 0.08;
    const bcRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.022, 6, 48), sx < 0 ? amberLed : blueLed);
    bcRing.rotation.x = Math.PI / 2;
    bcRing.position.y = 0.09;
    const bcColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.35, 16), mats.blackMetal);
    bcColumn.position.y = 0.82;
    const bcBody = new THREE.Mesh(rbox(0.42, 0.36, 0.68, 0.04, 2), gunmetal);
    bcBody.position.set(0, 1.62, 0);
    const bcHood = new THREE.Mesh(rbox(0.48, 0.34, 0.36, 0.03, 1), mats.blackPlastic);
    bcHood.position.set(0, 1.64, 0.48);
    const bcTally = new THREE.Mesh(rbox(0.12, 0.04, 0.04, 0.01, 1), mats.psRed);
    bcTally.position.set(0, 1.84, 0.42);
    bcGrp.add(bcDais, bcRing, bcColumn, bcBody, bcHood, bcTally);
    scene.add(bcGrp);
  }

  // ---------------------------------------------------------------- Stage + 3D Pitch Diorama (Goals, Flags, Live Tactical Pucks & Ball, PTZ Cams)
  const stageGeo = new THREE.ExtrudeGeometry(roundedRectShape(25, 14.5, 2.2), {
    depth: 0.85,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.12,
    bevelSegments: 4,
    curveSegments: 24,
  });
  stageGeo.rotateX(-Math.PI / 2);
  const stage = new THREE.Mesh(stageGeo, mats.marble);
  stage.position.y = 0.0;
  stage.receiveShadow = true;
  stage.castShadow = true;
  scene.add(stage);

  const stepGeo = new THREE.ExtrudeGeometry(roundedRectShape(27.4, 16.9, 2.8), {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 3,
    curveSegments: 24,
  });
  stepGeo.rotateX(-Math.PI / 2);
  const step = new THREE.Mesh(stepGeo, gunmetal);
  step.receiveShadow = true;
  scene.add(step);

  // LED band around the stage side (rounded-rect tube)
  const bandCurve = new THREE.CurvePath<THREE.Vector3>();
  const bandPts = roundedRectShape(25.25, 14.75, 2.3).getPoints(24).map((p) => new THREE.Vector3(p.x, 0.5, -p.y));
  bandCurve.add(new THREE.CatmullRomCurve3(bandPts, true));
  const band = new THREE.Mesh(new THREE.TubeGeometry(bandCurve.curves[0] as THREE.CatmullRomCurve3, 240, 0.045, 8, true), amberLed);
  scene.add(band);

  const STAGE_TOP = 0.97;

  // Holographic pitch + Recessed Beveled Pitch Frame + 3D Goals + Corner Flags + Live 7v7 Tactical Pucks
  const pitchFrameL = new THREE.Mesh(rbox(12.6, 0.06, 0.14, 0.02), gunmetal);
  pitchFrameL.position.set(0, STAGE_TOP + 0.03, 4.02);
  const pitchFrameR = new THREE.Mesh(rbox(12.6, 0.06, 0.14, 0.02), gunmetal);
  pitchFrameR.position.set(0, STAGE_TOP + 0.03, -4.02);
  scene.add(pitchFrameL, pitchFrameR);

  const pitchUniforms = { uTime: { value: 0 } };
  const pitchMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: pitchUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float sx = vUv.x * 12.0;
        float fwStripe = max(fwidth(sx), 0.002);
        float stripe = smoothstep(0.25 - fwStripe, 0.25 + fwStripe, abs(fract(sx) - 0.5));
        vec3 turf = mix(vec3(0.02,0.25,0.15), vec3(0.03,0.36,0.22), stripe*0.65);

        float fwP = max(max(fwidth(p.x), fwidth(p.y)), 0.003);
        float edgeDist = max(abs(p.x), abs(p.y));
        float border = smoothstep(0.955 - fwP, 0.955 + fwP, edgeDist) - smoothstep(0.985 - fwP, 0.985 + fwP, edgeDist);
        float mid = 1.0 - smoothstep(0.004, 0.004 + fwP * 1.4, abs(p.x));
        float cDist = abs(length(vec2(p.x * 1.55, p.y)) - 0.28);
        float cc = 1.0 - smoothstep(0.005, 0.005 + fwP * 1.6, cDist);
        float dL = min(abs(abs(p.x + 0.82) - 0.16), abs(abs(p.y) - 0.48));
        float bl = (abs(p.x + 0.82) < 0.16 + fwP && abs(p.y) < 0.48 + fwP) ? (1.0 - smoothstep(0.005, 0.005 + fwP * 1.5, dL)) : 0.0;
        float dR = min(abs(abs(p.x - 0.82) - 0.16), abs(abs(p.y) - 0.48));
        float br = (abs(p.x - 0.82) < 0.16 + fwP && abs(p.y) < 0.48 + fwP) ? (1.0 - smoothstep(0.005, 0.005 + fwP * 1.5, dR)) : 0.0;
        float lines = clamp(border + mid + cc + bl + br, 0.0, 1.0);
        float scan = exp(-22.0 * abs(fract(uTime * 0.18) - vUv.x)) * 0.32;
        vec3 col = mix(turf, vec3(0.65, 1.0, 0.86), lines * 0.92) + vec3(0.0, 0.85, 0.52) * scan;
        gl_FragColor = vec4(col, 0.95);
      }`,
  });
  disposables.push(pitchMat);
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 7.8), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = STAGE_TOP + 0.02;
  scene.add(pitch);

  // Two 3D Football Goals with Translucent Holographic Nets
  const goalNetMat = new THREE.MeshBasicMaterial({
    color: '#6ee7b7',
    wireframe: true,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
  });
  disposables.push(goalNetMat);
  const goalLeft = buildMiniGoal(mats, goalNetMat);
  goalLeft.position.set(-5.8, STAGE_TOP + 0.02, 0);
  const goalRight = buildMiniGoal(mats, goalNetMat);
  goalRight.position.set(5.8, STAGE_TOP + 0.02, 0);
  goalRight.rotation.y = Math.PI;
  scene.add(goalLeft, goalRight);

  // 4 Glowing Corner Flags
  const flagPoleGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.46, 10);
  const flagPennantGeo = new THREE.PlaneGeometry(0.16, 0.1);
  disposables.push(flagPoleGeo, flagPennantGeo);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(flagPoleGeo, mats.glossyWhite);
      pole.position.set(sx * 5.8, STAGE_TOP + 0.25, sz * 3.72);
      const pennant = new THREE.Mesh(flagPennantGeo, sx < 0 ? amberLed : emeraldLed);
      pennant.position.set(sx * 5.8 + 0.08, STAGE_TOP + 0.42, sz * 3.72);
      scene.add(pole, pennant);
    }
  }

  // Live Animated 7v7 Tactical Holographic Player Pucks + 3D Passing Football on the Center Pitch
  const puckGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.05, 20);
  const puckRingGeo = new THREE.TorusGeometry(0.19, 0.016, 8, 24);
  disposables.push(puckGeo, puckRingGeo);
  const baseFormations: Array<[number, number, 1 | -1]> = [
    [-5.1, 0, -1],
    [-3.6, -1.8, -1],
    [-3.6, 1.8, -1],
    [-1.8, -2.2, -1],
    [-1.6, 0, -1],
    [-1.8, 2.2, -1],
    [-0.4, 0.5, -1],
    [5.1, 0, 1],
    [3.6, -1.8, 1],
    [3.6, 1.8, 1],
    [1.8, -2.2, 1],
    [1.6, 0, 1],
    [1.8, 2.2, 1],
    [0.4, -0.5, 1],
  ];
  const tacticalPucks: Array<{ grp: THREE.Group; bx: number; bz: number; team: 1 | -1; idx: number }> = [];
  baseFormations.forEach(([bx, bz, team], idx) => {
    const grp = new THREE.Group();
    const disc = new THREE.Mesh(puckGeo, team < 0 ? mats.leatherGold : mats.leatherEmerald);
    disc.position.y = 0.025;
    const ring = new THREE.Mesh(puckRingGeo, team < 0 ? amberLed : emeraldLed);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    grp.add(disc, ring);
    grp.position.set(bx, STAGE_TOP + 0.03, bz);
    scene.add(grp);
    tacticalPucks.push({ grp, bx, bz, team, idx });
  });
  const livePitchBall = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 1), mats.glossyWhite);
  livePitchBall.position.set(0, STAGE_TOP + 0.15, 0);
  scene.add(livePitchBall);

  // 4 Corner Robotic Broadcast PTZ Cameras on Stage Corners
  const ptzStandGeo = new THREE.CylinderGeometry(0.05, 0.16, 0.52, 16);
  const ptzHeadGeo = rbox(0.22, 0.18, 0.28, 0.04);
  disposables.push(ptzStandGeo, ptzHeadGeo);
  for (const [cx, cz] of [
    [-11.2, 5.9],
    [11.2, 5.9],
    [-11.2, -5.9],
    [11.2, -5.9],
  ] as const) {
    const camGrp = new THREE.Group();
    camGrp.position.set(cx, STAGE_TOP, cz);
    camGrp.lookAt(0, STAGE_TOP + 1.0, 0);
    const ped = new THREE.Mesh(ptzStandGeo, mats.blackMetal);
    ped.position.y = 0.26;
    const head = new THREE.Mesh(ptzHeadGeo, gunmetal);
    head.position.y = 0.58;
    const tally = new THREE.Mesh(rbox(0.06, 0.025, 0.02, 0.005), mats.psRed);
    tally.position.set(0, 0.68, 0.13);
    camGrp.add(ped, head, tally);
    scene.add(camGrp);
  }

  // Shared screen textures: Jumbotron video (desktop) / crisp 4K Live Match Broadcast (mobile, zero H.264 VideoTexture stalls!)
  const liveMatchScreen = createLiveFcMatchScreen(opts.getFeaturedMatch);
  const lobbyScreen = createLobbyFcScreen();
  liveMatchScreen.tex.anisotropy = maxAniso;
  lobbyScreen.tex.anisotropy = maxAniso;
  disposables.push(liveMatchScreen.tex, lobbyScreen.tex);
  const liveMatchScreenMat = new THREE.MeshBasicMaterial({ map: liveMatchScreen.tex, toneMapped: false });
  const lobbyScreenMat = new THREE.MeshBasicMaterial({ map: lobbyScreen.tex, toneMapped: false });
  disposables.push(liveMatchScreenMat, lobbyScreenMat);

  let videoScreenMat: THREE.MeshBasicMaterial;
  if (isMobileViewport) {
    // Pause hidden background MP4 decode on mobile so iOS WKWebView never stalls on 60Hz gl.texImage2D(video)!
    opts.videoEl?.pause();
    videoScreenMat = liveMatchScreenMat;
  } else {
    let videoTex: THREE.Texture;
    if (opts.videoEl) {
      opts.videoEl.preload = 'auto';
      opts.videoEl.play().catch(() => { });
      videoTex = new THREE.VideoTexture(opts.videoEl);
    } else {
      videoTex = texLoader.load(BUNKER_MEDIA.heroPoster);
    }
    videoTex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(videoTex);
    videoScreenMat = new THREE.MeshBasicMaterial({ map: videoTex, toneMapped: false });
    disposables.push(videoScreenMat);
  }

  // Overhead circular steel truss ring + 3D moving-head spotlight fixtures + feather-soft GLSL volumetric cones
  const trussRing = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.16, 12, 96), gunmetal);
  trussRing.rotation.x = Math.PI / 2;
  trussRing.position.y = 20.6;
  const trussRingUpper = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.12, 10, 96), gunmetal);
  trussRingUpper.rotation.x = Math.PI / 2;
  trussRingUpper.position.y = 21.3;
  scene.add(trussRing, trussRingUpper);

  // Duel stations on stage
  for (const [x, ledHex, accent] of [
    [-8.6, '#F5C451', mats.leatherGold],
    [8.6, '#00F59B', mats.leatherEmerald],
  ] as const) {
    const st = buildGamingStation(mats, {
      screenMat: liveMatchScreenMat,
      accentLeather: accent,
      ledHex,
      ledBlue: blueLed,
    });
    st.group.scale.setScalar(DUEL_SCALE);
    st.group.position.set(x, STAGE_TOP, 0);
    st.group.lookAt(0, STAGE_TOP, 0);
    scene.add(st.group);
    disposables.push(st.led);

    // 3D Moving-head spotlight housing mounted on overhead truss ring at y = 20.2
    const fixture = new THREE.Group();
    fixture.position.set(x, 20.2, 0);
    const yoke = new THREE.Mesh(rbox(0.55, 0.5, 0.22, 0.05), gunmetal);
    yoke.position.y = 0.25;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.65, 24), mats.blackMetal);
    head.position.y = -0.15;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), ledMaterial(ledHex, 2.0));
    lens.rotation.x = Math.PI / 2;
    lens.position.y = -0.48;
    fixture.add(yoke, head, lens);
    scene.add(fixture);

    // Soft-faded GLSL volumetric cone (zero hard top/bottom cuts, fresnel silhouette fade)
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(ledHex) } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          float vFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          float rim = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 1.75);
          float alpha = vFade * rim * 0.055;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    disposables.push(beamMat);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 3.8, 18.6, 40, 1, true), beamMat);
    beam.position.set(x, 10.4, 0);
    scene.add(beam);
  }

  // ---------------------------------------------------------------- Jumbotron
  const jumbo = new THREE.Group();
  jumbo.position.set(0, 16, 0);
  for (const [cx, cz] of [
    [-4.4, -4.4],
    [4.4, -4.4],
    [-4.4, 4.4],
    [4.4, 4.4],
  ]) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 14, 8), mats.chrome);
    cable.position.set(cx, 8.5, cz);
    jumbo.add(cable);
  }
  const chassis = new THREE.Mesh(rbox(11, 6.2, 11, 0.45, 4), mats.blackMetal);
  jumbo.add(chassis);
  const trimTop = new THREE.Mesh(rbox(11.25, 0.16, 11.25, 0.08, 2), amberLed);
  trimTop.position.y = 3.15;
  const trimBot = new THREE.Mesh(rbox(11.25, 0.14, 11.25, 0.07, 2), emeraldLed);
  trimBot.position.y = -3.15;
  jumbo.add(trimTop, trimBot);

  // 4 Suspended Concert Line-Array Speaker Hangs beneath the Jumbotron corners
  const spkBoxGeo = rbox(1.15, 0.34, 0.68, 0.04);
  disposables.push(spkBoxGeo);
  for (const [sx, sz] of [
    [-4.8, -4.8],
    [4.8, -4.8],
    [-4.8, 4.8],
    [4.8, 4.8],
  ] as const) {
    const arrayGrp = new THREE.Group();
    arrayGrp.position.set(sx, -4.35, sz);
    arrayGrp.lookAt(sx * 3, -6.2, sz * 3);
    for (let k = 0; k < 4; k++) {
      const box = new THREE.Mesh(spkBoxGeo, mats.blackMetal);
      box.position.set(0, -k * 0.38, k * 0.08);
      box.rotation.x = k * 0.11;
      arrayGrp.add(box);
    }
    jumbo.add(arrayGrp);
  }

  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 1024;
  sbCanvas.height = 576;
  const sb = sbCanvas.getContext('2d')!;
  const sbTex = new THREE.CanvasTexture(sbCanvas);
  sbTex.colorSpace = THREE.SRGBColorSpace;
  sbTex.anisotropy = 8;
  disposables.push(sbTex);

  function redrawScoreboard() {
    const m = opts.getFeaturedMatch();
    const jar = opts.getJar();
    const bg = sb.createLinearGradient(0, 0, 1024, 576);
    bg.addColorStop(0, '#050811');
    bg.addColorStop(0.5, '#0b1222');
    bg.addColorStop(1, '#050811');
    sb.fillStyle = bg;
    sb.fillRect(0, 0, 1024, 576);

    // Outer broadcast gold/emerald frame
    sb.strokeStyle = 'rgba(245, 196, 81, 0.7)';
    sb.lineWidth = 6;
    sb.beginPath();
    sb.roundRect(20, 20, 984, 536, 24);
    sb.stroke();

    // Header pill
    sb.fillStyle = 'rgba(245, 196, 81, 0.15)';
    sb.beginPath();
    sb.roundRect(260, 44, 504, 48, 24);
    sb.fill();
    sb.textAlign = 'center';
    sb.textBaseline = 'middle';
    sb.fillStyle = '#F5C451';
    sb.font = '900 24px system-ui, sans-serif';
    sb.fillText('⚔️ БУНКЕР 1V1 • ГОЛОВНА ДУЕЛЬ ПЛЕЙ-ОФФ', 512, 69);

    const rawP1 = m?.player1?.nickname || 'BRS_YoungChamp18';
    const rawP2 = m?.player2?.nickname || 'Elaizer';
    const p1Club = /^BRS_/i.test(rawP1);
    const p2Club = /^BRS_/i.test(rawP2);
    const p1Clean = rawP1.replace(/^BRS_/i, '');
    const p2Clean = rawP2.replace(/^BRS_/i, '');
    const sc = m && m.score1 !== null && m.score2 !== null ? `${m.score1} : ${m.score2}` : 'VS';

    // Left & Right Player Cards (collision-free maxWidth = 320!)
    const drawSideCard = (cx: number, name: string, isClub: boolean, elo: number | undefined, accent: string) => {
      sb.fillStyle = 'rgba(15, 23, 42, 0.72)';
      sb.beginPath();
      sb.roundRect(cx - 185, 134, 370, 210, 20);
      sb.fill();
      sb.strokeStyle = accent;
      sb.lineWidth = 3;
      sb.stroke();

      if (isClub) {
        sb.fillStyle = '#F5C451';
        sb.beginPath();
        sb.roundRect(cx - 95, 154, 190, 28, 14);
        sb.fill();
        sb.fillStyle = '#070B14';
        sb.font = '900 14px system-ui, sans-serif';
        sb.fillText('⚜️ BROTHERS CLUB', cx, 169);
      } else {
        sb.fillStyle = 'rgba(56, 189, 248, 0.2)';
        sb.beginPath();
        sb.roundRect(cx - 85, 154, 170, 28, 14);
        sb.fill();
        sb.fillStyle = '#7DD3FC';
        sb.font = '800 14px monospace';
        sb.fillText('BUNKER PRO UA', cx, 169);
      }

      sb.fillStyle = '#FFFFFF';
      sb.font = '900 42px system-ui, sans-serif';
      sb.fillText(name, cx, 242, 330);

      sb.fillStyle = '#94A3B8';
      sb.font = '800 22px monospace';
      sb.fillText(`ELO ${elo ?? 1430} • PS5`, cx, 305);
    };

    drawSideCard(235, p1Clean, p1Club, m?.player1?.eloRating, '#F5C451');
    drawSideCard(789, p2Clean, p2Club, m?.player2?.eloRating, '#00F59B');

    // Center Score / VS Badge
    sb.fillStyle = '#09111E';
    sb.beginPath();
    sb.roundRect(436, 182, 152, 114, 24);
    sb.fill();
    sb.strokeStyle = '#00F59B';
    sb.lineWidth = 4;
    sb.stroke();
    sb.fillStyle = '#00F59B';
    sb.font = '900 52px monospace';
    sb.fillText(sc, 512, 232);
    sb.fillStyle = '#CBD5E1';
    sb.font = '800 18px monospace';
    sb.fillText(m?.seriesFormat || 'BO3', 512, 274);

    // Bottom ZSU Charity Jar Progress Bar (with crisp drawn UA flag badge)
    const pct = Math.min(100, Math.max(4, jar.progressPct || 22));
    sb.fillStyle = '#0057B7';
    sb.fillRect(156, 419, 34, 12);
    sb.fillStyle = '#FFD700';
    sb.fillRect(156, 431, 34, 12);
    sb.fillStyle = '#FDE68A';
    sb.font = '900 26px system-ui, sans-serif';
    sb.fillText(`БАНКА ЗСУ (PROJECT UKRAINE): ${jar.balanceUah.toLocaleString('uk-UA')} ₴ (${jar.progressPct}%)`, 532, 434);

    sb.fillStyle = 'rgba(255, 255, 255, 0.12)';
    sb.beginPath();
    sb.roundRect(140, 468, 744, 24, 12);
    sb.fill();
    const barGrad = sb.createLinearGradient(140, 0, 884, 0);
    barGrad.addColorStop(0, '#38BDF8');
    barGrad.addColorStop(0.5, '#F5C451');
    barGrad.addColorStop(1, '#00F59B');
    sb.fillStyle = barGrad;
    sb.beginPath();
    sb.roundRect(140, 468, (744 * pct) / 100, 24, 12);
    sb.fill();

    sbTex.needsUpdate = true;
  }
  redrawScoreboard();

  const sbMat = new THREE.MeshBasicMaterial({ map: sbTex, toneMapped: false });
  disposables.push(sbMat);
  const faces: Array<[number, number, number, THREE.Material]> = [
    [0, 5.52, 0, videoScreenMat],
    [0, -5.52, Math.PI, videoScreenMat],
    [-5.52, 0, -Math.PI / 2, sbMat],
    [5.52, 0, Math.PI / 2, sbMat],
  ];
  for (const [fx, fz, ry, m] of faces) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(10.1, 5.5), m);
    s.position.set(fx, 0, fz);
    s.rotation.y = ry;
    jumbo.add(s);
  }

  const tkCanvas = document.createElement('canvas');
  tkCanvas.width = 2048;
  tkCanvas.height = 112;
  const tk = tkCanvas.getContext('2d')!;
  const tkTex = new THREE.CanvasTexture(tkCanvas);
  tkTex.wrapS = THREE.RepeatWrapping;
  tkTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tkTex);
  function redrawTicker() {
    const jar = opts.getJar();
    tk.fillStyle = '#050811';
    tk.fillRect(0, 0, 2048, 112);
    tk.fillStyle = '#F5C451';
    tk.fillRect(0, 0, 2048, 5);
    tk.fillStyle = '#00F59B';
    tk.fillRect(0, 107, 2048, 5);

    const drawUaBlock = (x: number) => {
      tk.fillStyle = '#0057B7';
      tk.fillRect(x, 36, 42, 20);
      tk.fillStyle = '#FFD700';
      tk.fillRect(x, 56, 42, 20);
    };

    tk.font = '900 38px system-ui, sans-serif';
    tk.fillStyle = '#F8FAFC';
    tk.textAlign = 'left';
    const segment = `БАНКА ЗСУ: ${jar.balanceUah.toLocaleString('uk-UA')} ₴   •   BUNKER 1v1 UKRAINE   •   AI AUTO-VAR`;
    drawUaBlock(24);
    tk.fillText(segment, 80, 70);
    drawUaBlock(1048);
    tk.fillText(segment, 1104, 70);
    tkTex.needsUpdate = true;
  }
  redrawTicker();
  const tkMat = new THREE.MeshBasicMaterial({ map: tkTex, toneMapped: false });
  disposables.push(tkMat);
  for (const [tx, tz, ry] of [
    [0, 5.62, 0],
    [0, -5.62, Math.PI],
    [-5.62, 0, -Math.PI / 2],
    [5.62, 0, Math.PI / 2],
  ] as const) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 0.95), tkMat);
    strip.position.set(tx, -3.8, tz);
    strip.rotation.y = ry;
    jumbo.add(strip);
  }
  scene.add(jumbo);

  // ---------------------------------------------------------------- ZSU trophy shrine (open museum apse + 3-point jewelry lighting + live rotation)
  const shrine = new THREE.Group();
  shrine.position.set(-24.5, 0, 4.5);
  shrine.lookAt(-13.5, 0, 18.5);

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 4.1, 0.52, 64), mats.marble);
  dais.position.y = 0.26;
  dais.receiveShadow = true;
  const daisGoldLed = ledMaterial('#F5C451', 1.45);
  disposables.push(daisGoldLed);
  const shrineBlueLed = ledMaterial('#38BDF8', 1.5);
  disposables.push(shrineBlueLed);
  const daisLedOuter = new THREE.Mesh(new THREE.TorusGeometry(3.92, 0.035, 8, 128), daisGoldLed);
  daisLedOuter.rotation.x = Math.PI / 2;
  daisLedOuter.position.y = 0.28;
  const daisLedInner = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.026, 8, 128), shrineBlueLed);
  daisLedInner.rotation.x = Math.PI / 2;
  daisLedInner.position.y = 0.53;

  // Octagonal obsidian museum pedestal
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.12, 2.0, 8), mats.marble);
  column.position.y = 1.52;
  column.castShadow = true;
  column.receiveShadow = true;
  const columnCap = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.0, 0.06, 8), mats.blackMetal);
  columnCap.position.y = 2.53;

  // Monumental Revolving 24K Gold & Obsidian Championship Trophy
  const trophy = buildTrophy(mats, daisGoldLed, shrineBlueLed);
  trophy.scale.setScalar(3.35);
  trophy.position.y = 2.56;
  const trophyCrown = trophy.getObjectByName('trophyCrown') ?? null;

  // Curved Dark-Obsidian Architectural Museum Apse Backdrop (pure black-velvet contrast behind the 3D gold blades!)
  const apseMat = new THREE.MeshStandardMaterial({
    color: '#06080f',
    roughness: 0.92,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  disposables.push(apseMat);
  const apseWall = new THREE.Mesh(
    new THREE.CylinderGeometry(3.1, 3.1, 6.4, 48, 1, true, Math.PI * 0.72, Math.PI * 0.56),
    apseMat
  );
  apseWall.position.set(0, 3.45, -0.2);
  shrine.add(apseWall);

  // Overhead Halo Canopy Ring + Framing Ukrainian Gold & Blue Light Pillars on the Apse Edges
  const canopyRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.07, 12, 96), mats.marble);
  canopyRing.rotation.x = Math.PI / 2;
  canopyRing.position.set(0, 6.65, 0.15);
  const canopyGlow = new THREE.Mesh(new THREE.TorusGeometry(1.96, 0.024, 8, 96), daisGoldLed);
  canopyGlow.rotation.x = Math.PI / 2;
  canopyGlow.position.set(0, 6.6, 0.15);
  shrine.add(canopyRing, canopyGlow);

  for (const [sx, ledM] of [
    [-1, shrineBlueLed],
    [1, daisGoldLed],
  ] as const) {
    const ang = Math.PI + sx * (Math.PI * 0.28);
    const px = Math.sin(ang) * 3.08;
    const pz = -0.2 + Math.cos(ang) * 3.08;
    const trimPost = new THREE.Mesh(rbox(0.14, 6.4, 0.14, 0.03), mats.gold);
    trimPost.position.set(px, 3.45, pz);
    const lightBar = new THREE.Mesh(rbox(0.032, 6.0, 0.032, 0.01), ledM);
    lightBar.position.set(px * 0.96, 3.45, pz + 0.08);
    shrine.add(trimPost, lightBar);
  }

  shrine.add(
    dais,
    daisLedOuter,
    daisLedInner,
    column,
    columnCap,
    trophy
  );
  if (!isMobileViewport) {
    // Controlled 3-Point Jewelry Spotlights on Desktop (on mobile, boosted PMREM RoomEnvironment IBL sculpts 24K gold at zero extra light cost!)
    const trophyKeySpot = new THREE.SpotLight('#ffdfa0', 26, 16, 0.52, 0.65, 1.4);
    trophyKeySpot.position.set(-2.6, 7.6, 4.2);
    trophyKeySpot.target = trophy;

    const trophyRimSpot = new THREE.SpotLight('#60a5fa', 22, 15, 0.55, 0.65, 1.4);
    trophyRimSpot.position.set(2.8, 6.2, 2.4);
    trophyRimSpot.target = trophy;
    shrine.add(trophyKeySpot, trophyRimSpot);
  }
  scene.add(shrine);

  // ---------------------------------------------------------------- AI Auto-VAR bay (Triple Curved Monitors + Twin AI GPU Server Racks + Replay Switcher)
  const varBay = new THREE.Group();
  varBay.position.set(24.5, 0, 4.5);
  varBay.lookAt(13.5, 0, 18.5);
  const varDais = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.3, 0.44, 64), gunmetal);
  varDais.position.y = 0.22;
  varDais.receiveShadow = true;
  const varDaisLed = new THREE.Mesh(new THREE.TorusGeometry(4.12, 0.036, 8, 128), blueLed);
  varDaisLed.rotation.x = Math.PI / 2;
  varDaisLed.position.y = 0.24;
  const varTex = texLoader.load(BUNKER_MEDIA.autoVarConsole);
  varTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(varTex);
  const varScreenMat = new THREE.MeshBasicMaterial({ map: varTex, toneMapped: false });
  disposables.push(varScreenMat);
  const refDesk = buildGamingDesk(mats, blueLed, 2.5, 0.92);
  refDesk.scale.setScalar(1.45);
  refDesk.position.set(0, 0.44, -0.2);
  varBay.add(varDais, varDaisLed, refDesk);

  // Concave triple curved Auto-VAR monitor array facing outward toward viewer & stage
  for (const [mx, mz, ry] of [
    [-1.38, -0.05, 0.34],
    [0, -0.32, 0],
    [1.38, -0.05, -0.34],
  ] as const) {
    const mon = buildCurvedMonitor(mats, varScreenMat, 0.96, 0.44, 1.6, blueLed);
    mon.scale.setScalar(1.45);
    mon.position.set(mx, 0.44 + 0.76 * 1.45, mz);
    mon.rotation.y = ry;
    varBay.add(mon);
  }

  // Broadcast Replay Switcher Console (T-bar + Jog Wheel) right on the referee desk
  const switcher = buildBroadcastSwitcher(mats, daisGoldLed, blueLed);
  switcher.scale.setScalar(1.35);
  switcher.position.set(0, 0.44 + 0.76 * 1.45, 0.22);
  varBay.add(switcher);

  // Twin 19-inch AI Auto-VAR GPU Server Racks flanking the bay
  for (const sx of [-1, 1]) {
    const rack = buildServerRack(mats, emeraldLed, blueLed);
    rack.scale.setScalar(1.25);
    rack.position.set(sx * 2.55, 0.44, -1.15);
    rack.rotation.y = sx * -0.45;
    varBay.add(rack);
  }

  // Overhead Cyan Halo Canopy Arch physically anchored on two vertical gunmetal & LED columns
  const varCanopy = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.065, 10, 96), gunmetal);
  varCanopy.rotation.x = Math.PI / 2;
  varCanopy.position.set(0, 5.15, -0.35);
  const varCanopyGlow = new THREE.Mesh(new THREE.TorusGeometry(2.36, 0.024, 8, 96), blueLed);
  varCanopyGlow.rotation.x = Math.PI / 2;
  varCanopyGlow.position.set(0, 5.1, -0.35);
  varBay.add(varCanopy, varCanopyGlow);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(rbox(0.14, 4.75, 0.14, 0.03), gunmetal);
    post.position.set(sx * 2.42, 2.8, -0.35);
    const postLed = new THREE.Mesh(rbox(0.03, 4.4, 0.03, 0.008), blueLed);
    postLed.position.set(sx * 2.34, 2.8, -0.26);
    varBay.add(post, postLed);
  }

  // Referee chair angled in 3/4 view toward the triple VAR screens so screens stay unobstructed
  const refChair = buildGamingChair(mats, mats.leatherBlue);
  refChair.scale.setScalar(1.45);
  refChair.position.set(1.25, 0.44, 1.15);
  refChair.rotation.y = -2.35;
  varBay.add(refChair);
  if (!isMobileViewport) {
    const varSpot = new THREE.SpotLight('#bae6fd', 95, 16, 0.55, 0.6, 1.4);
    varSpot.position.set(0, 8.8, 2.2);
    varSpot.target = refDesk;
    varBay.add(varSpot);
  }
  scene.add(varBay);

  // ---------------------------------------------------------------- 4-Tier 128-Player Amphitheater Fleet (GPU Instanced)
  const hitboxes: THREE.Mesh[] = [];
  const podMeta = new Map<
    number,
    {
      pos: THREE.Vector3;
      look: THREE.Vector3;
      mobilePos: THREE.Vector3;
      mobileLook: THREE.Vector3;
      tier: number;
    }
  >();
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitGeo = new THREE.CylinderGeometry(1.08, 1.08, 2.5, 10);
  disposables.push(hitMat, hitGeo);

  // 4 rising stadium bowl tiers split symmetrically around the illuminated central grand stairway (24 + 28 + 36 + 40 = 128 pods!)
  const bowlTiers: Array<{
    tier: number;
    halfCount: number;
    radius: number;
    elev: number;
    leftSpan: [number, number];
    rightSpan: [number, number];
    scale: number;
  }> = [
      {
        tier: 1,
        halfCount: 12,
        radius: 24.3,
        elev: 1.26,
        leftSpan: [-Math.PI * 0.855, -Math.PI * 0.528],
        rightSpan: [-Math.PI * 0.472, -Math.PI * 0.145],
        scale: 0.93,
      },
      {
        tier: 2,
        halfCount: 14,
        radius: 30.2,
        elev: 3.36,
        leftSpan: [-Math.PI * 0.895, -Math.PI * 0.524],
        rightSpan: [-Math.PI * 0.476, -Math.PI * 0.105],
        scale: 0.97,
      },
      {
        tier: 3,
        halfCount: 18,
        radius: 36.9,
        elev: 5.76,
        leftSpan: [-Math.PI * 0.945, -Math.PI * 0.52],
        rightSpan: [-Math.PI * 0.48, -Math.PI * 0.055],
        scale: 1.0,
      },
      {
        tier: 4,
        halfCount: 20,
        radius: 44.2,
        elev: 8.46,
        leftSpan: [-Math.PI * 0.99, -Math.PI * 0.517],
        rightSpan: [-Math.PI * 0.483, -Math.PI * 0.01],
        scale: 1.04,
      },
    ];

  const participants = opts.getParticipantBySlot();
  const fleetSpecs: PodFleetItemSpec[] = [];
  const xformHelper = new THREE.Object3D();
  let nextSlot = 1;

  for (const bt of bowlTiers) {
    const totalInTier = bt.halfCount * 2;
    for (let idx = 0; idx < totalInTier && nextSlot <= STUDIO_POD_CAPACITY; idx++) {
      const slot = nextSlot++;
      const isRight = idx >= bt.halfCount;
      const localIdx = isRight ? idx - bt.halfCount : idx;
      const span = isRight ? bt.rightSpan : bt.leftSpan;
      const frac = bt.halfCount > 1 ? localIdx / (bt.halfCount - 1) : 0.5;
      const ang = THREE.MathUtils.lerp(span[0], span[1], frac);
      const px = Math.cos(ang) * bt.radius;
      const pz = Math.sin(ang) * bt.radius;

      xformHelper.position.set(px, bt.elev, pz);
      xformHelper.lookAt(0, bt.elev, 0);
      xformHelper.scale.setScalar(bt.scale);
      xformHelper.updateMatrix();

      const part = participants.get(slot) ?? null;
      const isClub = part?.badge === 'BROTHERS_CLUB';
      fleetSpecs.push({
        slot,
        matrix: xformHelper.matrix.clone(),
        badgePos: new THREE.Vector3(px, bt.elev + 2.28 * bt.scale, pz),
        isOccupied: Boolean(part),
        isClub,
        label: part ? part.nickname.replace(/^BRS_/i, '') : 'ВІЛЬНО',
      });

      // Standalone world-space raycast hitbox (kept out of scene graph for zero per-frame traversal cost!)
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(px, bt.elev + 1.25 * bt.scale, pz);
      hit.scale.setScalar(bt.scale);
      hit.updateMatrixWorld(true);
      hit.userData = { slot };
      hitboxes.push(hit);

      const outward = new THREE.Vector3(px, 0, pz).normalize();
      const rightCam = new THREE.Vector3(outward.z, 0, -outward.x);
      const S = bt.scale;
      podMeta.set(slot, {
        tier: bt.tier,
        pos: new THREE.Vector3(
          px + outward.x * (1.86 * S) + rightCam.x * (0.82 * S),
          bt.elev + 1.84 * S,
          pz + outward.z * (1.86 * S) + rightCam.z * (0.82 * S)
        ),
        look: new THREE.Vector3(
          px * 0.22,
          THREE.MathUtils.lerp(1.9, bt.elev + 0.72 * S, 0.48),
          pz * 0.22
        ),
        // Portrait iPhone framing: peeks cleanly past chair shoulder so Curved OLED Monitor + PS5 Pro + DualSense sit dead-center in the upper half of screen above the Bottom Sheet!
        mobilePos: new THREE.Vector3(
          px + outward.x * (1.48 * S) + rightCam.x * (0.58 * S),
          bt.elev + 1.72 * S,
          pz + outward.z * (1.48 * S) + rightCam.z * (0.58 * S)
        ),
        mobileLook: new THREE.Vector3(
          px - outward.x * (4.6 * S) - rightCam.x * (0.12 * S),
          bt.elev - 1.25 * S,
          pz - outward.z * (4.6 * S) - rightCam.z * (0.12 * S)
        ),
      });
    }
  }

  const podFleet = buildInstancedPodFleet(
    mats,
    fleetSpecs,
    blueLed,
    liveMatchScreenMat,
    lobbyScreenMat,
    disposables,
    {
      bloomEnabled: !isMobileViewport,
      castShadows: !isMobileViewport,
      maxAnisotropy: maxAniso,
    }
  );
  scene.add(podFleet.root);

  // Direct 3D Landmark Click Hitboxes (Trophy Shrine, AI Auto-VAR Bay & Central Duel Stage!)
  const shrineHitGeo = new THREE.CylinderGeometry(3.8, 3.8, 6.8, 16);
  const varHitGeo = new THREE.CylinderGeometry(4.0, 4.0, 5.8, 16);
  const stageHitGeo = new THREE.BoxGeometry(24, 3.2, 14);
  disposables.push(shrineHitGeo, varHitGeo, stageHitGeo);

  const shrineHit = new THREE.Mesh(shrineHitGeo, hitMat);
  shrineHit.position.set(-24.5, 3.4, 4.5);
  shrineHit.updateMatrixWorld(true);
  shrineHit.userData = { landmark: 'ZSU_VIP' as LandmarkPreset, label: '🏆 Пам’ятний Трофей ЗСУ — натисніть для огляду зблизька' };
  const varHit = new THREE.Mesh(varHitGeo, hitMat);
  varHit.position.set(24.5, 2.9, 4.5);
  varHit.updateMatrixWorld(true);
  varHit.userData = { landmark: 'AUTOVAR_BAY' as LandmarkPreset, label: '🤖 Пульт AI Auto-VAR (Gemini Vision OCR) — натисніть для огляду' };
  const stageHit = new THREE.Mesh(stageHitGeo, hitMat);
  stageHit.position.set(0, 1.8, 0);
  stageHit.updateMatrixWorld(true);
  stageHit.userData = { landmark: 'DUEL_STAGE' as LandmarkPreset, label: '⚔️ Центральна сцена Дуелі 1v1 — натисніть для наближення' };
  hitboxes.push(shrineHit, varHit, stageHit);

  opts.onRegisterFocusPod?.((slot: number) => {
    const meta = podMeta.get(slot);
    if (!meta) return;
    opts.orbitOffset.current = { yaw: 0, pitch: 0 };
    opts.onSelectPod(
      slot,
      [meta.pos.x, meta.pos.y, meta.pos.z],
      [meta.look.x, meta.look.y, meta.look.z]
    );
  });

  // Dust motes in the light
  const dustCount = 420;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 92;
    dustPos[i * 3 + 1] = Math.random() * 26 + 1.5;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 92;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: '#ffd48a', size: 0.09, transparent: true, opacity: 0.5, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);
  disposables.push(dustGeo, dustMat);

  // ---------------------------------------------------------------- Static Batching + One-Time Shadow Bake
  const dynamicRoots = new Set<THREE.Object3D>([
    podFleet.root,
    shrine,
    jumbo,
    livePitchBall,
    dust,
    ...tacticalPucks.map((p) => p.grp),
  ]);
  batchStaticMeshes(scene, dynamicRoots, disposables);
  renderer.shadowMap.needsUpdate = true;

  // ---------------------------------------------------------------- Zero-Reflow Interaction + Offscreen Auto-Pause
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let dragging = false;
  let moved = false;
  let prevX = 0;
  let prevY = 0;
  let hoverSlot: number | null = null;
  let hoverLandmark: LandmarkPreset | null = null;
  let lastRaycastMs = 0;
  let inViewport = true;
  const dom = renderer.domElement;
  let cachedRect = dom.getBoundingClientRect();

  const refreshRect = () => {
    if (!disposed) cachedRect = dom.getBoundingClientRect();
  };

  const pickAtClient = (
    clientX: number,
    clientY: number
  ): { slot: number | null; landmark: LandmarkPreset | null; label: string | null } => {
    if (
      clientX < cachedRect.left ||
      clientX > cachedRect.right ||
      clientY < cachedRect.top ||
      clientY > cachedRect.bottom
    ) {
      return { slot: null, landmark: null, label: null };
    }
    pointer.x = ((clientX - cachedRect.left) / Math.max(1, cachedRect.width)) * 2 - 1;
    pointer.y = -((clientY - cachedRect.top) / Math.max(1, cachedRect.height)) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(hitboxes, false)[0];
    return {
      slot: (hit?.object.userData.slot as number | undefined) ?? null,
      landmark: (hit?.object.userData.landmark as LandmarkPreset | undefined) ?? null,
      label: (hit?.object.userData.label as string | undefined) ?? null,
    };
  };

  let startX = 0;
  let startY = 0;

  const onDown = (e: PointerEvent) => {
    refreshRect();
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    prevX = e.clientX;
    prevY = e.clientY;
    dom.style.cursor = 'grabbing';
  };
  const onMove = (e: PointerEvent) => {
    if (dragging) {
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) moved = true;
      const isTouch = e.pointerType === 'touch';
      // On touchscreens, horizontal swipe spins the 3D arena 360° while vertical swipe passes cleanly to pan-y page scroll!
      opts.orbitOffset.current.yaw -= dx * (isTouch ? 0.0058 : 0.0042);
      if (!isTouch) {
        opts.orbitOffset.current.pitch = THREE.MathUtils.clamp(
          opts.orbitOffset.current.pitch + dy * 0.038,
          -4.5,
          6.5
        );
      }
      prevX = e.clientX;
      prevY = e.clientY;
      return;
    }

    if (e.pointerType === 'touch') return;

    const now = performance.now();
    if (now - lastRaycastMs < 32) return;
    lastRaycastMs = now;

    const picked = pickAtClient(e.clientX, e.clientY);
    if (picked.slot !== hoverSlot) {
      hoverSlot = picked.slot;
      opts.onHoverSlot(picked.slot);
    }
    if (picked.landmark !== hoverLandmark) {
      hoverLandmark = picked.landmark;
      opts.onHoverLandmark?.(picked.label);
    }
    dom.style.cursor = picked.slot || picked.landmark ? 'pointer' : 'grab';
  };
  const onUp = (e: PointerEvent) => {
    const wasDragging = dragging;
    dragging = false;
    dom.style.cursor = hoverSlot || hoverLandmark ? 'pointer' : 'grab';
    if (wasDragging && !moved) {
      // Fresh raycast on pointerup guarantees 1st-tap precision on mobile touchscreens (where no prior pointermove ran)!
      const picked = e.pointerType === 'touch' ? pickAtClient(e.clientX, e.clientY) : {
        slot: hoverSlot,
        landmark: hoverLandmark,
        label: null,
      };
      if (picked.slot) {
        const meta = podMeta.get(picked.slot);
        if (meta) {
          opts.orbitOffset.current = { yaw: 0, pitch: 0 };
          opts.onSelectPod(picked.slot, [meta.pos.x, meta.pos.y, meta.pos.z], [meta.look.x, meta.look.y, meta.look.z]);
        }
      } else if (picked.landmark) {
        opts.orbitOffset.current = { yaw: 0, pitch: 0 };
        opts.onSelectLandmark?.(picked.landmark);
      }
    }
  };
  const onCancel = () => {
    dragging = false;
    dom.style.cursor = 'grab';
  };
  dom.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onCancel, { passive: true });
  window.addEventListener('scroll', refreshRect, { passive: true });

  const io = new IntersectionObserver(
    (entries) => {
      inViewport = entries[0]?.isIntersecting ?? true;
      refreshRect();
    },
    { threshold: 0.02 }
  );
  io.observe(container);

  const onResize = () => {
    if (disposed) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || 720;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (composer && bloom) {
      composer.setSize(w, h);
      bloom.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
    refreshRect();
  };
  window.addEventListener('resize', onResize);

  // ---------------------------------------------------------------- Zero-GC dt-Damped Render Loop
  const timer = new THREE.Timer();
  let raf = 0;
  let lastHudRedraw = 0;
  let lastDataSig = '';
  const upAxis = new THREE.Vector3(0, 1, 0);
  const offVec = new THREE.Vector3();
  const desiredVec = new THREE.Vector3();
  const effectiveLook = new THREE.Vector3();

  scene.onAfterRender = (r) => {
    (window as unknown as Record<string, unknown>).__bunkerPerf = {
      calls: r.info.render.calls,
      triangles: r.info.render.triangles,
      geometries: r.info.memory.geometries,
    };
  };

  const animate = (ts?: number) => {
    if (disposed) return;
    raf = requestAnimationFrame(animate);
    timer.update(ts);

    // Auto-pause GPU work when user scrolls down past the 3D hero or switches browser tab
    if (!inViewport || document.hidden) return;

    const dt = Math.max(0, Math.min(timer.getDelta(), 0.05));
    const t = Math.max(0, timer.getElapsed());

    pitchUniforms.uTime.value = t;
    tkTex.offset.x = (t * 0.045) % 1;
    dust.rotation.y = t * 0.015;
    if (trophyCrown) {
      trophyCrown.rotation.y = t * 0.52;
    }

    // Animate 7v7 tactical holographic pucks & live 3D passing football on the central pitch
    for (const pk of tacticalPucks) {
      const isGk = Math.abs(pk.bx) > 4.8;
      const ampX = isGk ? 0.12 : 0.55;
      const ampZ = isGk ? 0.35 : 0.48;
      pk.grp.position.x = pk.bx + Math.sin(t * 0.85 + pk.idx * 1.3) * ampX;
      pk.grp.position.z = pk.bz + Math.cos(t * 0.72 + pk.idx * 1.7) * ampZ;
    }
    const passPhase = (t * 0.55) % tacticalPucks.length;
    const fromIdx = Math.floor(passPhase);
    const toIdx = (fromIdx + 3) % tacticalPucks.length;
    const alphaPass = passPhase - fromIdx;
    const smoothPass = alphaPass * alphaPass * (3 - 2 * alphaPass);
    const pFrom = tacticalPucks[fromIdx].grp.position;
    const pTo = tacticalPucks[toIdx].grp.position;
    livePitchBall.position.x = THREE.MathUtils.lerp(pFrom.x, pTo.x, smoothPass);
    livePitchBall.position.z = THREE.MathUtils.lerp(pFrom.z, pTo.z, smoothPass);
    livePitchBall.position.y = STAGE_TOP + 0.14 + Math.sin(alphaPass * Math.PI) * 0.38;
    livePitchBall.rotation.x = t * 3.2;
    livePitchBall.rotation.z = t * 2.4;

    // Never upload canvas textures mid-drag so mouse orbit stays 100% jitter-free!
    if (!dragging && t - lastHudRedraw > 1.1) {
      lastHudRedraw = t;
      liveMatchScreen.redraw(t);
    }

    const curJar = opts.getJar();
    const curMatch = opts.getFeaturedMatch();
    const dataSig = `${curJar.balanceUah}:${curJar.progressPct}:${curMatch?.id ?? ''}:${curMatch?.score1 ?? ''}:${curMatch?.score2 ?? ''}`;
    if (!dragging && dataSig !== lastDataSig) {
      lastDataSig = dataSig;
      redrawTicker();
      redrawScoreboard();
    }

    const pulse = 0.75 + 0.25 * Math.sin(t * 3.2);
    const parts = opts.getParticipantBySlot();
    const selSlot = opts.getSelectedSlot();
    podFleet.setHoverAndPulse(hoverSlot, selSlot, pulse, (slot) => parts.get(slot));

    // Responsive portrait aspect adaptation so smartphones frame Hall, 1v1, Trophy & Pod POV cleanly!
    const portraitK = camera.aspect < 1.08 ? THREE.MathUtils.clamp((1.08 - camera.aspect) / 0.38, 0, 1) : 0;
    const goal = opts.getCameraGoal();
    effectiveLook.copy(goal.look);
    const { yaw, pitch: pitchOff } = opts.orbitOffset.current;

    if (portraitK > 0) {
      if (selSlot !== null) {
        const meta = podMeta.get(selSlot);
        if (meta) {
          effectiveLook.lerp(meta.mobileLook, portraitK);
          offVec.copy(goal.pos).lerp(meta.mobilePos, portraitK).sub(effectiveLook).applyAxisAngle(upAxis, yaw);
        } else {
          effectiveLook.y -= portraitK * 1.4;
          offVec.copy(goal.pos).sub(goal.look).applyAxisAngle(upAxis, yaw);
        }
      } else if (goal.pos.z > 40) {
        // VAULT_MACRO ('Зал'): frame full North Tryzub Portal below top HUD + 1v1 Pitch above bottom dock!
        effectiveLook.y += portraitK * 1.6;
        effectiveLook.z -= portraitK * 6.0;
        offVec.copy(goal.pos);
        offVec.y -= portraitK * 6.6;
        offVec.z -= portraitK * 5.2;
        offVec.sub(effectiveLook).applyAxisAngle(upAxis, yaw);
      } else if (Math.abs(goal.pos.x) < 2 && goal.pos.z > 18 && goal.pos.z <= 30) {
        // DUEL_STAGE ('1v1'): frame full Jumbotron cleanly BELOW top HUD bar & full 1v1 Stage ABOVE bottom dock!
        effectiveLook.y += portraitK * 4.5;
        offVec.copy(goal.pos);
        offVec.y += portraitK * 1.4;
        offVec.z += portraitK * 7.5;
        offVec.sub(effectiveLook).applyAxisAngle(upAxis, yaw);
      } else if (Math.abs(goal.pos.x) > 10) {
        // ZSU_VIP ('Трофей') & AUTOVAR_BAY ('VAR'): lift 3D Trophy pedestal & Auto-VAR desk cleanly above bottom card!
        effectiveLook.y -= portraitK * 2.15;
        offVec.copy(goal.pos).sub(goal.look).multiplyScalar(1 + portraitK * 0.18).applyAxisAngle(upAxis, yaw);
      } else {
        // CYBER_PODS ('Капсули' & Tier 1-4): frame all 4 stadium bowl tiers & #01..#128 badges right in the center!
        effectiveLook.y += portraitK * 0.6;
        offVec.copy(goal.pos);
        offVec.z += portraitK * 2.4;
        offVec.sub(effectiveLook).applyAxisAngle(upAxis, yaw);
      }
    } else {
      offVec.copy(goal.pos).sub(goal.look).applyAxisAngle(upAxis, yaw);
    }

    desiredVec.copy(effectiveLook).add(offVec);
    desiredVec.y = THREE.MathUtils.clamp(desiredVec.y + pitchOff, 2.4, 28.5);
    const hd = Math.hypot(desiredVec.x, desiredVec.z);
    if (hd > 51.5) {
      const s = 51.5 / hd;
      desiredVec.x *= s;
      desiredVec.z *= s;
    }

    const curR = Math.hypot(camera.position.x, camera.position.z);
    const curA = Math.atan2(camera.position.z, camera.position.x);
    const goalR = Math.hypot(desiredVec.x, desiredVec.z);
    const goalA = Math.atan2(desiredVec.z, desiredVec.x);
    let dA = goalA - curA;
    if (dA > Math.PI) dA -= Math.PI * 2;
    if (dA < -Math.PI) dA += Math.PI * 2;

    const damp = 1 - Math.exp(-9.5 * dt);
    const lookDamp = 1 - Math.exp(-10.5 * dt);
    const nA = curA + dA * damp;
    const nR = Math.max(12, THREE.MathUtils.lerp(curR, goalR, damp));
    camera.position.set(
      Math.cos(nA) * nR,
      THREE.MathUtils.lerp(camera.position.y, desiredVec.y, damp),
      Math.sin(nA) * nR
    );
    currentLook.lerp(effectiveLook, lookDamp);
    camera.lookAt(currentLook);
    const targetFov = goal.fov + portraitK * (selSlot !== null ? 16 : 22);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, damp);
      camera.updateProjectionMatrix();
    }

    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };
  animate();

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    io.disconnect();
    dom.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('scroll', refreshRect);
    window.removeEventListener('resize', onResize);
    disposables.forEach((d) => d.dispose());
    mats.dispose();
    disposeModelCache();
    envTex.dispose();
    composer?.dispose();
    rt?.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
