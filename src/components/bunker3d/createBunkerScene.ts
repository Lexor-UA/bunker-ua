import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BUNKER_MEDIA } from '@/lib/visual-assets';
import type { JarState, Match, Participant } from '@/lib/types';
import {
  batchStaticMeshes,
  buildArticulatedEsportsPlayer,
  buildBroadcastSwitcher,
  buildBunkerStudioEnvScene,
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
  createFloorRoughnessTexture,
  createStudioDeckNormalTexture,
  disposeModelCache,
  ledMaterial,
  poseEsportsPlayerSeated,
  poseEsportsPlayerWalk,
  type ArticulatedEsportsPlayer,
  type PodFleetItemSpec,
  rbox,
  roundedRectShape,
} from './models';

export type LandmarkPreset = 'ZSU_VIP' | 'AUTOVAR_BAY' | 'DUEL_STAGE';
export type BunkerQualityMode = 'AUTO' | 'ULTRA' | 'ECO';

let cachedLowPowerGpu: boolean | null = null;
function isLowPowerOrIntegratedGpu(isMobileViewport: boolean): boolean {
  if (isMobileViewport) return true;
  if (cachedLowPowerGpu !== null) return cachedLowPowerGpu;
  let low = false;
  try {
    const nav = navigator as unknown as { deviceMemory?: number; hardwareConcurrency?: number };
    // Chromium caps navigator.deviceMemory at 8 GB even on 32-64 GB desktops, so only treat <= 4 GB as low-RAM!
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) {
      low = true;
    }
    if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) {
      low = true;
    }
    if (!low && typeof document !== 'undefined') {
      const probeCanvas = document.createElement('canvas');
      probeCanvas.width = 1;
      probeCanvas.height = 1;
      const gl = (probeCanvas.getContext('webgl2') ||
        probeCanvas.getContext('webgl')) as WebGLRenderingContext | null;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const rawRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
        const isDiscreteOrAppleM = /NVIDIA|GeForce|RTX|GTX|Radeon RX|Arc\(TM\)|Apple M[1-9]/i.test(rawRenderer);
        if (
          !isDiscreteOrAppleM &&
          /Intel|UHD|Iris|HD Graphics|Vega|Radeon\(TM\) Graphics|SwiftShader|Basic Render|llvmpipe|Mali|Adreno|PowerVR/i.test(
            rawRenderer
          )
        ) {
          low = true;
        }
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      probeCanvas.width = 0;
      probeCanvas.height = 0;
    }
  } catch {
    // ignore hardware probe errors
  }
  cachedLowPowerGpu = low;
  return low;
}

export interface CameraGoal {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

export interface WalkInTriggerOpts {
  nickname?: string;
  isClub?: boolean;
  followCamera?: boolean;
}

export interface BunkerSceneOptions {
  container: HTMLDivElement;
  videoEl: HTMLVideoElement | null;
  maxSlots: number;
  qualityMode?: BunkerQualityMode;
  onResolvedQuality?: (effective: 'ULTRA' | 'ECO') => void;
  initialCamera: CameraGoal;
  getParticipantBySlot: () => Map<number, Participant>;
  getJar: () => JarState;
  getFeaturedMatch: () => Match | null;
  getCameraGoal: () => CameraGoal;
  getSelectedSlot: () => number | null;
  orbitOffset: { current: { yaw: number; pitch: number } };
  zoomOffset?: { current: number };
  onHoverSlot: (slot: number | null) => void;
  onSelectPod: (slot: number, pos: [number, number, number], look: [number, number, number]) => void;
  onHoverLandmark?: (label: string | null) => void;
  onSelectLandmark?: (preset: LandmarkPreset) => void;
  onRegisterFocusPod?: (fn: (slot: number) => void) => void;
  onRegisterTriggerWalkIn?: (fn: (slot: number, opts?: WalkInTriggerOpts) => void) => void;
  onWalkInStatus?: (info: { slot: number; nickname: string; tier: number } | null) => void;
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
  const requestedQuality: BunkerQualityMode = opts.qualityMode ?? 'AUTO';
  const effectiveQuality: 'ULTRA' | 'ECO' =
    isMobileViewport || requestedQuality === 'ECO'
      ? 'ECO'
      : requestedQuality === 'ULTRA'
        ? 'ULTRA'
        : isLowPowerOrIntegratedGpu(isMobileViewport)
          ? 'ECO'
          : 'ULTRA';
  opts.onResolvedQuality?.(effectiveQuality);

  let drsScale = 1.0;
  const bloomEnabled = effectiveQuality === 'ULTRA';
  const computeCappedPixelRatio = (w: number, h: number): number => {
    const rawDpr = Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.85 : 1.5);
    const maxPixels = effectiveQuality === 'ECO' ? 1_850_000 : 2_300_000;
    const areaScale = Math.min(1, Math.sqrt(maxPixels / Math.max(1, w * h * rawDpr * rawDpr)));
    return Math.max(0.72, rawDpr * areaScale * drsScale);
  };

  let renderer: THREE.WebGLRenderer;
  try {
    // Native hardware MSAA backbuffer in ECO / Mobile eliminates jaggies in tile/backbuffer RAM
    // without allocating ~450-750MB of offscreen HalfFloat EffectComposer + Bloom render targets!
    renderer = new THREE.WebGLRenderer({
      antialias: !bloomEnabled,
      powerPreference: effectiveQuality === 'ECO' ? 'default' : 'high-performance',
    });
  } catch {
    return () => { };
  }
  const pixelRatio = computeCappedPixelRatio(width, height);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = bloomEnabled ? 1.05 : 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.style.touchAction = 'pan-y';
  container.appendChild(renderer.domElement);

  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), effectiveQuality === 'ECO' ? 4 : 8);

  // Desktop ULTRA Post-processing: 2x MSAA UnsignedByte render target (50% less VRAM than HalfFloat) + high-threshold neon bloom.
  // ECO / Mobile / Integrated GPUs render directly to hardware-MSAA backbuffer for silky 60 FPS & low RAM!
  let rt: THREE.WebGLRenderTarget | null = null;
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (bloomEnabled) {
    rt = new THREE.WebGLRenderTarget(Math.floor(width * pixelRatio), Math.floor(height * pixelRatio), {
      type: THREE.UnsignedByteType,
      samples: 2,
    });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
      0.32,
      0.4,
      1.05
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  const studioEnv = buildBunkerStudioEnvScene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(studioEnv.scene, 0.035).texture;
  studioEnv.dispose();
  scene.environment = envTex;
  scene.environmentIntensity = bloomEnabled ? 0.72 : 0.92;
  pmrem.dispose();

  const texLoader = new THREE.TextureLoader();
  const mats = createBunkerMaterials();
  const disposables: Array<{ dispose: () => void }> = [];

  // ---------------------------------------------------------------- Lights
  scene.add(new THREE.HemisphereLight('#8fa0bc', '#0c111b', bloomEnabled ? 0.84 : 1.04));

  const shadowRes = 1024;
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

  const hallKey = new THREE.SpotLight('#ffe2b5', bloomEnabled ? 760 : 860, 115, 1.18, 0.85, 1.4);
  hallKey.position.set(0, 38, 6);
  hallKey.target.position.set(0, 2, -22);
  hallKey.castShadow = bloomEnabled;
  if (bloomEnabled) {
    hallKey.shadow.mapSize.set(shadowRes, shadowRes);
    hallKey.shadow.bias = -0.00035;
    hallKey.shadow.normalBias = 0.03;
    hallKey.shadow.camera.near = 10;
    hallKey.shadow.camera.far = 110;
  }
  scene.add(hallKey, hallKey.target);

  if (!isMobileViewport) {
    // Shadow-free architectural accent & amphitheater fill lights run cleanly in BOTH ULTRA and ECO!
    const doorSpot = new THREE.SpotLight('#ffd699', 135, 60, 0.72, 0.75, 1.4);
    doorSpot.position.set(0, 27, -34);
    doorSpot.target.position.set(0, 19.5, -56.0);
    scene.add(doorSpot, doorSpot.target);

    const bowlFillL = new THREE.PointLight('#ffdca8', 180, 68, 1.45);
    bowlFillL.position.set(-28, 19, -28);
    const bowlFillR = new THREE.PointLight('#bae6fd', 180, 68, 1.45);
    bowlFillR.position.set(28, 19, -28);
    scene.add(bowlFillL, bowlFillR);
  }

  const pitchGlow = new THREE.PointLight('#00F59B', 14, 22, 1.7);
  pitchGlow.position.set(0, 3.4, 0);
  scene.add(pitchGlow);

  const leftWash = new THREE.PointLight('#F5A623', bloomEnabled ? 120 : 165, 66, 1.45);
  leftWash.position.set(-30, 12, 2);
  const rightWash = new THREE.PointLight('#38BDF8', bloomEnabled ? 120 : 165, 66, 1.45);
  rightWash.position.set(30, 12, 2);
  scene.add(leftWash, rightWash);

  // ---------------------------------------------------------------- Materials
  const floorTex = createConcreteTexture('floor');
  floorTex.repeat.set(22, 22);
  floorTex.anisotropy = maxAniso;
  const floorRoughTex = createFloorRoughnessTexture();
  floorRoughTex.repeat.set(22, 22);
  floorRoughTex.anisotropy = maxAniso;
  const floorNormalTex = createStudioDeckNormalTexture();
  floorNormalTex.repeat.set(22, 22);
  floorNormalTex.anisotropy = maxAniso;
  const wallTex = createConcreteTexture('wall');
  wallTex.repeat.set(12, 2);
  wallTex.anisotropy = maxAniso;
  const studioBackdropTex = texLoader.load(BUNKER_MEDIA.studioBackdrop);
  studioBackdropTex.wrapS = THREE.MirroredRepeatWrapping;
  studioBackdropTex.wrapT = THREE.ClampToEdgeWrapping;
  studioBackdropTex.repeat.set(8, 1);
  studioBackdropTex.colorSpace = THREE.SRGBColorSpace;
  studioBackdropTex.minFilter = THREE.LinearMipmapLinearFilter;
  studioBackdropTex.anisotropy = maxAniso;
  disposables.push(floorTex, floorRoughTex, floorNormalTex, wallTex, studioBackdropTex);

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughnessMap: floorRoughTex,
    normalMap: floorNormalTex,
    normalScale: new THREE.Vector2(0.14, 0.14),
    color: '#6e7d94',
    roughness: 0.46,
    metalness: 0.32,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    bumpMap: effectiveQuality === 'ECO' ? null : wallTex,
    bumpScale: 0.018,
    color: '#8894a8',
    roughness: 0.88,
    metalness: 0.04,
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
    map: wallTex,
    bumpMap: effectiveQuality === 'ECO' ? null : wallTex,
    bumpScale: 0.016,
    color: '#5a6478',
    roughness: 0.62,
    metalness: 0.18,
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

  const mezzanineCornice = new THREE.Mesh(new THREE.TorusGeometry(57.45, 0.32, 10, 96), gunmetal);
  mezzanineCornice.rotation.x = Math.PI / 2;
  mezzanineCornice.position.y = 8.45;
  scene.add(mezzanineCornice);

  // Armored Acoustic Louver Wall Bays along the lower concrete perimeter (zero extra draw calls via batching!)
  const acBayFrameGeo = rbox(16.2, 6.9, 0.24, 0.04, 1);
  const acRibVGeo = rbox(0.22, 6.7, 0.32, 0.02, 1);
  const acSlatHGeo = rbox(15.6, 0.14, 0.18, 0.02, 1);
  for (let i = 0; i < 16; i++) {
    if (i === 11 || i === 12 || i === 3 || i === 4) continue;
    const bayAng = ((i + 0.5) / 16) * Math.PI * 2;
    const bayGrp = new THREE.Group();
    bayGrp.position.set(Math.cos(bayAng) * 57.35, 4.3, Math.sin(bayAng) * 57.35);
    bayGrp.lookAt(0, 4.3, 0);
    const backing = new THREE.Mesh(acBayFrameGeo, mats.blackMetal);
    bayGrp.add(backing);
    for (const rx of [-5.2, 0, 5.2]) {
      const ribV = new THREE.Mesh(acRibVGeo, gunmetal);
      ribV.position.set(rx, 0, 0.12);
      bayGrp.add(ribV);
    }
    for (const sy of [-2.4, -1.2, 0, 1.2, 2.4]) {
      const slat = new THREE.Mesh(acSlatHGeo, gunmetal);
      slat.position.set(0, sy, 0.14);
      bayGrp.add(slat);
    }
    scene.add(bayGrp);
  }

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
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(57.3, 0.068, 8, 96), rMat);
    hRing.rotation.x = Math.PI / 2;
    hRing.position.y = ry;
    scene.add(hRing);
  }

  // Coffered Studio Dome Ceiling + Oculus Light Rings + HVAC Duct Ring
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(58, 72), wallMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 31.2;
  scene.add(ceiling);
  for (const [r, m] of [
    [15, amberLed],
    [28, blueLed],
    [42, amberLed],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.12, 8, 96), m);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 30.8;
    scene.add(ring);
  }
  const hvacDuct = new THREE.Mesh(new THREE.TorusGeometry(48.5, 0.52, 12, 96), gunmetal);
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

  // Two North Tryzub Vault Architectural Support Pylons grounding the elevated vault portal down to Tier 4
  const vaultPylonGeo = rbox(1.15, 22.8, 1.35, 0.08, 2);
  const vaultPylonLedGeo = rbox(0.1, 20.6, 0.06, 0.02, 1);
  for (const sx of [-1, 1]) {
    const pylon = new THREE.Mesh(vaultPylonGeo, gunmetal);
    pylon.position.set(sx * 10.6, 11.4, -55.3);
    const pylonLed = new THREE.Mesh(vaultPylonLedGeo, amberLed);
    pylonLed.position.set(sx * 10.6, 11.8, -54.6);
    scene.add(pylon, pylonLed);
  }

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
    const lip = new THREE.Mesh(new THREE.TorusGeometry(innerR - 0.04, 0.045, 6, 96, a1 - a0), lipMat);
    lip.rotation.x = -Math.PI / 2;
    lip.rotation.z = a0;
    lip.position.y = h + 0.05;
    scene.add(mesh, lip);
  }

  // 4 Rising Stadium Tiers (Tier 1: 1.25m, Tier 2: 3.35m, Tier 3: 5.75m, Tier 4: 8.45m)
  makeTerrace(21.4, 26.8, 1.25, Math.PI * 0.12, Math.PI * 0.88, amberLed);
  makeTerrace(26.8, 33.4, 3.35, Math.PI * 0.08, Math.PI * 0.92, blueLed);
  makeTerrace(33.4, 40.4, 5.75, Math.PI * 0.03, Math.PI * 0.97, emeraldLed);
  makeTerrace(40.4, 48.0, 8.45, -Math.PI * 0.02, Math.PI * 1.02, amberLed);

  // Clean Gunmetal Corner Pilasters on all 8 exposed terrace wing cut-faces (0 distraction behind Trophy/VAR!)
  const bulkheadSpecs: Array<[number, number, number, number, number]> = [
    [21.4, 26.8, 1.25, -Math.PI * 0.12, -Math.PI * 0.88],
    [26.8, 33.4, 3.35, -Math.PI * 0.08, -Math.PI * 0.92],
    [33.4, 40.4, 5.75, -Math.PI * 0.03, -Math.PI * 0.97],
    [40.4, 48.0, 8.45, Math.PI * 0.02, -Math.PI * 1.02],
  ];
  for (const [innerR, outerR, h, angRight, angLeft] of bulkheadSpecs) {
    const rMid = (innerR + outerR) * 0.5;
    const radialSpan = outerR - innerR - 0.28;
    const panelH = Math.max(0.7, h - 0.14);
    const slabGeo = rbox(0.18, panelH, radialSpan, 0.04, 1);
    const pilasterGeo = rbox(0.24, panelH + 0.04, 0.24, 0.03, 1);

    for (const [ang, outSign] of [
      [angRight, 1],
      [angLeft, -1],
    ] as const) {
      const grp = new THREE.Group();
      grp.position.set(Math.cos(ang) * rMid, h * 0.5, Math.sin(ang) * rMid);
      grp.lookAt(0, h * 0.5, 0);
      const slab = new THREE.Mesh(slabGeo, gunmetal);
      slab.castShadow = bloomEnabled;
      slab.receiveShadow = true;
      grp.add(slab);
      for (const rz of [-radialSpan * 0.44, radialSpan * 0.44]) {
        const pil = new THREE.Mesh(pilasterGeo, mats.blackMetal);
        pil.position.set(outSign * 0.03, 0, rz);
        grp.add(pil);
      }
      scene.add(grp);
    }
  }

  // Low-Profile Brushed-Chrome Front Walkway Guardrails on Tiers 2, 3 & 4 (open at stairways!)
  const tierRailSpecs: Array<[number, number, number, number]> = [
    [26.92, 3.35, -Math.PI * 0.92, -Math.PI * 0.08],
    [33.52, 5.75, -Math.PI * 0.97, -Math.PI * 0.03],
    [40.52, 8.45, -Math.PI * 1.02, Math.PI * 0.02],
  ];
  const aisleClearance = 0.056;
  const railPostGeo = rbox(0.045, 0.44, 0.045, 0.01, 1);
  for (const [r, elev, wMin, wMax] of tierRailSpecs) {
    const segs: Array<[number, number]> = [
      [wMin + 0.015, -Math.PI * 0.865 - aisleClearance],
      [-Math.PI * 0.865 + aisleClearance, -Math.PI * 0.5 - aisleClearance],
      [-Math.PI * 0.5 + aisleClearance, -Math.PI * 0.135 - aisleClearance],
      [-Math.PI * 0.135 + aisleClearance, wMax - 0.015],
    ];
    for (const [s0, s1] of segs) {
      if (s1 - s0 < 0.12) continue;
      // Shape->Torus XY rotated X=PI/2 maps arc z0..z1 to world angles -z1..-z0; use aStart=-s1, arcLen=s1-s0!
      const rail = new THREE.Mesh(new THREE.TorusGeometry(r, 0.024, 8, 40, s1 - s0), mats.chrome);
      rail.rotation.x = Math.PI / 2;
      rail.rotation.z = s0;
      rail.position.y = elev + 0.44;
      scene.add(rail);
      const pCount = Math.max(2, Math.round((s1 - s0) / 0.24));
      for (let k = 0; k <= pCount; k++) {
        const ang = THREE.MathUtils.lerp(s0, s1, k / pCount);
        const post = new THREE.Mesh(railPostGeo, gunmetal);
        post.position.set(Math.cos(ang) * r, elev + 0.22, Math.sin(ang) * r);
        post.lookAt(0, elev + 0.22, 0);
        scene.add(post);
      }
    }
  }

  // Armored Gunmetal Fascia Ribs along every terrace riser (batched into 1 draw call!)
  const riserConfigs: Array<[number, number, number, number, number, THREE.Material]> = [
    [21.34, 1.25, 1.25, -Math.PI * 0.88, -Math.PI * 0.12, amberLed],
    [26.74, 1.25, 2.1, -Math.PI * 0.92, -Math.PI * 0.08, blueLed],
    [33.34, 3.35, 2.4, -Math.PI * 0.97, -Math.PI * 0.03, emeraldLed],
    [40.34, 5.75, 2.7, -Math.PI * 1.02, Math.PI * 0.02, amberLed],
  ];
  for (const [r, yBot, segH, aMin, aMax, rLed] of riserConfigs) {
    const ribGeo = rbox(0.24, Math.max(0.5, segH - 0.16), 0.14, 0.02, 1);
    const ledSlitGeo = rbox(0.05, Math.max(0.4, segH - 0.34), 0.04, 0.01, 1);
    const count = 26;
    for (let k = 0; k <= count; k++) {
      const ang = THREE.MathUtils.lerp(aMin, aMax, k / count);
      if (Math.abs(ang + Math.PI * 0.5) < 0.06) continue;
      if (r < 22 && (Math.abs(ang + Math.PI * 0.865) < 0.06 || Math.abs(ang + Math.PI * 0.135) < 0.06)) continue;
      const rib = new THREE.Mesh(ribGeo, gunmetal);
      rib.position.set(Math.cos(ang) * r, yBot + segH * 0.5, Math.sin(ang) * r);
      rib.lookAt(0, yBot + segH * 0.5, 0);
      const slit = new THREE.Mesh(ledSlitGeo, rLed);
      slit.position.set(Math.cos(ang) * (r - 0.075), yBot + segH * 0.5, Math.sin(ang) * (r - 0.075));
      slit.lookAt(0, yBot + segH * 0.5, 0);
      scene.add(rib, slit);
    }
  }

  // Monolithic Closed Architectural Stairways + Overlapping Treads + Chrome Handrails (zero floating step gaps!)
  const stepLedGeo = rbox(1.84, 0.022, 0.026, 0.005);
  const stanchionGeo = rbox(0.042, 0.88, 0.042, 0.01, 1);
  const stairFlights: Array<[number, number, number, number, number]> = [
    [19.68, 21.42, 0.0, 1.25, 5],
    [25.08, 26.82, 1.25, 3.35, 7],
    [31.58, 33.42, 3.35, 5.75, 8],
    [38.54, 40.42, 5.75, 8.45, 9],
  ];
  for (const stairAng of [-Math.PI * 0.865, -Math.PI * 0.5, -Math.PI * 0.135]) {
    for (const [rBot, rTop, y0, y1, steps] of stairFlights) {
      const spanR = rTop - rBot;
      const runPerStep = spanR / steps;
      const treadDepth = runPerStep + 0.06;
      const treadGeo = rbox(1.92, 0.055, treadDepth + 0.02, 0.012, 1);

      for (let s = 0; s < steps; s++) {
        const r = rBot + (s + 0.5) * runPerStep;
        const topY = THREE.MathUtils.lerp(y0, y1, (s + 1) / steps);
        const blockH = Math.max(0.18, topY - y0);
        const grp = new THREE.Group();
        grp.position.set(Math.cos(stairAng) * r, 0, Math.sin(stairAng) * r);
        grp.lookAt(0, 0, 0);

        // Solid riser body extending all the way down to y0 (no floating air gaps!)
        const riserBody = new THREE.Mesh(
          new THREE.BoxGeometry(1.88, blockH, treadDepth),
          terraceMat
        );
        riserBody.position.set(0, y0 + blockH * 0.5, 0);
        riserBody.castShadow = bloomEnabled;
        riserBody.receiveShadow = true;

        // Top gunmetal tread cap + warm amber LED safety nosing strip
        const tread = new THREE.Mesh(treadGeo, mats.blackMetal);
        tread.position.set(0, topY - 0.02, 0.01);
        tread.receiveShadow = true;
        const nosing = new THREE.Mesh(stepLedGeo, amberLed);
        nosing.position.set(0, topY - 0.016, treadDepth * 0.5 + 0.015);

        grp.add(riserBody, tread, nosing);
        scene.add(grp);
      }

      // Full-length sloped gunmetal stringers + brushed-chrome tubular handrails + vertical stanchion posts
      const midR = (rBot + rTop) * 0.5;
      const midY = (y0 + y1) * 0.5;
      const pitchAng = Math.atan2(y1 - y0, spanR);
      const diagLen = Math.hypot(y1 - y0, spanR) + 0.24;
      const fullStringerGeo = rbox(0.12, 0.28, diagLen, 0.02, 1);
      const railBarGeo = new THREE.CylinderGeometry(0.024, 0.024, diagLen + 0.08, 10);
      railBarGeo.rotateX(Math.PI / 2);

      for (const sx of [-1, 1]) {
        const strGrp = new THREE.Group();
        strGrp.position.set(Math.cos(stairAng) * midR, midY, Math.sin(stairAng) * midR);
        strGrp.lookAt(0, midY, 0);

        const beam = new THREE.Mesh(fullStringerGeo, mats.blackMetal);
        beam.position.set(sx * 1.0, 0, 0);
        beam.rotation.x = -pitchAng;
        const rail = new THREE.Mesh(railBarGeo, mats.chrome);
        rail.position.set(sx * 1.0, 0.88, 0);
        rail.rotation.x = -pitchAng;
        strGrp.add(beam, rail);

        for (const frac of [0.08, 0.5, 0.92]) {
          const py = THREE.MathUtils.lerp(y0 - midY, y1 - midY, frac);
          const pz = THREE.MathUtils.lerp(spanR * 0.5, -spanR * 0.5, frac);
          const post = new THREE.Mesh(stanchionGeo, gunmetal);
          post.position.set(sx * 1.0, py + 0.44, pz);
          strGrp.add(post);
        }
        scene.add(strGrp);
      }
    }
  }

  // Recessed Neon Floor Power Conduits + 3 Illuminated Player Walkout Portal Pads
  const addFloorConduit = (x0: number, z0: number, x1: number, z1: number, mat: THREE.Material) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const grp = new THREE.Group();
    grp.position.set((x0 + x1) * 0.5, 0.014, (z0 + z1) * 0.5);
    grp.lookAt(x1, 0.014, z1);
    const channel = new THREE.Mesh(rbox(0.56, 0.025, len, 0.008, 1), gunmetal);
    const core = new THREE.Mesh(rbox(0.11, 0.032, len, 0.004, 1), mat);
    grp.add(channel, core);
    scene.add(grp);
  };
  addFloorConduit(-13.2, 1.8, -21.0, 3.8, amberLed);
  addFloorConduit(13.2, 1.8, 21.0, 3.8, blueLed);

  for (const stairAng of [-Math.PI * 0.865, -Math.PI * 0.5, -Math.PI * 0.135]) {
    const r0 = stairAng === -Math.PI * 0.5 ? 8.6 : 11.2;
    const r1 = 16.32;
    addFloorConduit(
      Math.cos(stairAng) * r0,
      Math.sin(stairAng) * r0,
      Math.cos(stairAng) * r1,
      Math.sin(stairAng) * r1,
      stairAng === -Math.PI * 0.5 ? amberLed : emeraldLed
    );
    // Walkout Spawn Portal Pad on arena floor
    const px = Math.cos(stairAng) * 17.6;
    const pz = Math.sin(stairAng) * 17.6;
    const padDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.04, 28), gunmetal);
    padDisc.position.set(px, 0.02, pz);
    const padRing = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.032, 8, 40), amberLed);
    padRing.rotation.x = Math.PI / 2;
    padRing.position.set(px, 0.042, pz);
    scene.add(padDisc, padRing);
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
  topRail.rotation.x = -Math.PI / 2;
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

  // Unified Analytical Faux-SSR Specular Floor Spill & Tactical Compass Shader Disc (1 draw call!)
  const floorSpillMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vWorldXZ;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldXZ = wp.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vWorldXZ;
      void main() {
        vec2 p = vWorldXZ;
        float r = length(p);
        float fwR = max(fwidth(r), 0.006);

        // Soft analytical faux-SSR reflection pools beneath stage, trophy & AI Auto-VAR bay
        vec3 goldCol = vec3(0.96, 0.72, 0.24);
        vec3 emCol = vec3(0.0, 0.96, 0.61);
        vec3 cyanCol = vec3(0.22, 0.74, 0.98);

        float dLeft = length(p - vec2(-8.6, 0.0));
        float dRight = length(p - vec2(8.6, 0.0));
        float dShrine = length(p - vec2(-24.5, 4.5));
        float dVar = length(p - vec2(24.5, 4.5));
        float dStage = max(0.0, length(p * vec2(0.52, 0.86)) - 6.2);

        vec3 spill =
          goldCol * exp(-dLeft * dLeft * 0.022) * 0.16 +
          emCol * exp(-dRight * dRight * 0.022) * 0.16 +
          emCol * exp(-dStage * dStage * 0.11) * 0.14 +
          goldCol * exp(-max(0.0, dShrine - 3.6) * max(0.0, dShrine - 3.6) * 0.28) * 0.20 +
          cyanCol * exp(-max(0.0, dVar - 3.8) * max(0.0, dVar - 3.8) * 0.28) * 0.20;

        // Crisp anti-aliased tactical floor compass rings (15.5m, 19.5m, 23.4m) + degree ticks
        float ringGold = 1.0 - smoothstep(0.03, 0.03 + fwR * 1.6, abs(r - 15.5));
        float ringEm = 1.0 - smoothstep(0.035, 0.035 + fwR * 1.6, abs(r - 19.5));
        float ringCyan = 1.0 - smoothstep(0.022, 0.022 + fwR * 1.6, abs(r - 23.4));
        float ang = atan(p.y, p.x);
        float tickWave = smoothstep(0.92, 0.99, cos(ang * 72.0));
        float tickMask = smoothstep(19.65, 19.72, r) * (1.0 - smoothstep(20.12, 20.22, r));
        float ticks = tickWave * tickMask * 0.28;

        vec3 lines = goldCol * (ringGold * 0.48) + emCol * (ringEm * 0.5 + ticks) + cyanCol * (ringCyan * 0.28);
        vec3 col = spill + lines;
        float alpha = clamp(length(col), 0.0, 0.72) * smoothstep(35.8, 29.0, r);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  disposables.push(floorSpillMat);
  const floorSpillDisc = new THREE.Mesh(new THREE.CircleGeometry(36, 72), floorSpillMat);
  floorSpillDisc.rotation.x = -Math.PI / 2;
  floorSpillDisc.position.y = 0.016;
  scene.add(floorSpillDisc);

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

  // Broadcast Camera Jib Crane on the South Production Flank (sculpted 4K broadcast realism)
  const jibGrp = new THREE.Group();
  jibGrp.position.set(-10.8, 0, 27.2);
  jibGrp.lookAt(0, 3.0, 0);
  const jibDais = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 0.18, 28), gunmetal);
  jibDais.position.y = 0.09;
  const jibDaisLed = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.025, 6, 48), emeraldLed);
  jibDaisLed.rotation.x = Math.PI / 2;
  jibDaisLed.position.y = 0.1;
  const jibTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 1.85, 16), mats.blackMetal);
  jibTurret.position.y = 1.08;
  const jibArm = new THREE.Mesh(rbox(0.2, 0.24, 5.8, 0.03, 1), gunmetal);
  jibArm.position.set(0, 2.75, 1.25);
  jibArm.rotation.x = -0.34;
  const jibCounterWeight = new THREE.Mesh(rbox(0.56, 0.38, 0.62, 0.04, 1), mats.blackMetal);
  jibCounterWeight.position.set(0, 1.82, -1.35);
  jibCounterWeight.rotation.x = -0.34;
  const jibGimbal = new THREE.Mesh(rbox(0.46, 0.34, 0.56, 0.04, 1), gunmetal);
  jibGimbal.position.set(0, 3.65, 3.85);
  const jibLens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.28, 16), mats.chrome);
  jibLens.rotation.x = Math.PI / 2;
  jibLens.position.set(0, 3.65, 4.2);
  const jibTally = new THREE.Mesh(rbox(0.12, 0.045, 0.04, 0.01, 1), mats.psRed);
  jibTally.position.set(0, 3.86, 3.9);
  jibGrp.add(jibDais, jibDaisLed, jibTurret, jibArm, jibCounterWeight, jibGimbal, jibLens, jibTally);
  scene.add(jibGrp);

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
  const band = new THREE.Mesh(new THREE.TubeGeometry(bandCurve.curves[0] as THREE.CatmullRomCurve3, 128, 0.045, 8, true), amberLed);
  scene.add(band);

  const STAGE_TOP = 0.97;

  // Front & Rear Illuminated Stage Access Steps (South +Z and North -Z sides of Main Stage)
  const stageStepGeoW = rbox(5.4, 0.24, 0.56, 0.03, 1);
  const stageStepLedGeo = rbox(5.15, 0.024, 0.028, 0.005);
  for (const sz of [-1, 1]) {
    for (let st = 0; st < 3; st++) {
      const sy = 0.14 + st * 0.26;
      const distZ = 8.42 - st * 0.48;
      const sMesh = new THREE.Mesh(stageStepGeoW, mats.marble);
      sMesh.position.set(0, sy, sz * distZ);
      sMesh.receiveShadow = true;
      const sLed = new THREE.Mesh(stageStepLedGeo, amberLed);
      sLed.position.set(0, sy + 0.122, sz * (distZ + 0.275));
      scene.add(sMesh, sLed);
    }
  }

  // 8 Recessed Stage Perimeter Uplight Housings around the obsidian stage bevel
  const podHousingGeo = rbox(0.56, 0.1, 0.26, 0.02, 1);
  const podLensGeo = rbox(0.42, 0.03, 0.16, 0.008, 1);
  for (const [ux, uz] of [
    [-10.4, 6.45],
    [-5.0, 6.8],
    [5.0, 6.8],
    [10.4, 6.45],
    [-10.4, -6.45],
    [-5.0, -6.8],
    [5.0, -6.8],
    [10.4, -6.45],
  ] as const) {
    const housing = new THREE.Mesh(podHousingGeo, gunmetal);
    housing.position.set(ux, STAGE_TOP + 0.04, uz);
    const lens = new THREE.Mesh(podLensGeo, ux < 0 ? amberLed : emeraldLed);
    lens.position.set(ux, STAGE_TOP + 0.095, uz);
    scene.add(housing, lens);
  }

  // Sculpted Hero Duelist Corner Backdrop Arches centered behind Gold (-11.45) & Emerald (+11.45) stations
  const archPlinthGeo = rbox(0.84, 0.16, 3.25, 0.04, 1);
  const archCenterGeo = rbox(0.32, 2.38, 0.92, 0.06, 2);
  const archCenterLedGeo = rbox(0.08, 2.18, 0.1, 0.02, 1);
  const archWingGeo = rbox(0.24, 1.48, 0.82, 0.05, 2);
  const archWingLedGeo = rbox(0.06, 1.32, 0.08, 0.02, 1);
  const archCrownGeo = rbox(0.42, 0.12, 1.05, 0.03, 1);
  for (const sx of [-1, 1]) {
    const finLed = sx < 0 ? amberLed : emeraldLed;
    const archGrp = new THREE.Group();
    archGrp.position.set(sx * 11.45, STAGE_TOP, 0);
    archGrp.lookAt(0, STAGE_TOP, 0);

    const plinth = new THREE.Mesh(archPlinthGeo, mats.blackMetal);
    plinth.position.y = 0.08;
    const spine = new THREE.Mesh(archCenterGeo, gunmetal);
    spine.position.set(0, 1.32, -0.16);
    spine.rotation.x = 0.18;
    spine.castShadow = bloomEnabled;
    const spineLed = new THREE.Mesh(archCenterLedGeo, finLed);
    spineLed.position.set(0, 1.34, 0.3);
    spineLed.rotation.x = 0.18;
    const crown = new THREE.Mesh(archCrownGeo, sx < 0 ? mats.gold : mats.chrome);
    crown.position.set(0, 2.52, 0.06);
    crown.rotation.x = 0.18;
    archGrp.add(plinth, spine, spineLed, crown);

    for (const sz of [-1, 1]) {
      const wing = new THREE.Mesh(archWingGeo, mats.blackMetal);
      wing.position.set(sz * 1.08, 0.88, 0.12);
      wing.rotation.set(0.16, sz * -0.34, 0);
      const wingLed = new THREE.Mesh(archWingLedGeo, finLed);
      wingLed.position.set(sz * 0.96, 0.9, 0.5);
      wingLed.rotation.set(0.16, sz * -0.34, 0);
      archGrp.add(wing, wingLed);
    }
    scene.add(archGrp);
  }

  // Low-Profile Double-Sided Broadcast Stadium LED Ad-Boards flanking the 1v1 Pitch (North & South sidelines)
  const adCanvas = document.createElement('canvas');
  adCanvas.width = 512;
  adCanvas.height = 64;
  const adCtx = adCanvas.getContext('2d')!;
  adCtx.fillStyle = '#060a14';
  adCtx.fillRect(0, 0, 512, 64);
  adCtx.fillStyle = '#F5C451';
  adCtx.fillRect(0, 0, 512, 4);
  adCtx.fillStyle = '#00F59B';
  adCtx.fillRect(0, 60, 512, 4);
  adCtx.font = '900 22px system-ui, sans-serif';
  adCtx.fillStyle = '#F8FAFC';
  adCtx.textAlign = 'center';
  adCtx.textBaseline = 'middle';
  adCtx.fillText('BUNKER 1v1 UA  •  100% БАНКА ЗСУ  •  AUTO-VAR', 256, 33);
  const adBoardTex = new THREE.CanvasTexture(adCanvas);
  adBoardTex.wrapS = THREE.RepeatWrapping;
  adBoardTex.repeat.set(4, 1);
  adBoardTex.colorSpace = THREE.SRGBColorSpace;
  adBoardTex.anisotropy = maxAniso;
  const adBoardMat = new THREE.MeshBasicMaterial({ map: adBoardTex, toneMapped: false });
  disposables.push(adBoardTex, adBoardMat);
  for (const sz of [-1, 1]) {
    const adBacking = new THREE.Mesh(rbox(11.4, 0.24, 0.07, 0.015, 1), mats.blackMetal);
    adBacking.position.set(0, STAGE_TOP + 0.12, sz * 4.18);
    adBacking.rotation.x = sz * -0.26;
    const adFaceIn = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 0.2), adBoardMat);
    adFaceIn.position.set(0, STAGE_TOP + 0.125, sz * 4.14);
    adFaceIn.rotation.x = sz * -0.26;
    adFaceIn.rotation.y = sz > 0 ? Math.PI : 0;
    const adFaceOut = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 0.2), adBoardMat);
    adFaceOut.position.set(0, STAGE_TOP + 0.125, sz * 4.22);
    adFaceOut.rotation.x = sz * -0.26;
    adFaceOut.rotation.y = sz > 0 ? 0 : Math.PI;
    scene.add(adBacking, adFaceIn, adFaceOut);
  }

  // Holographic pitch + Recessed Beveled Pitch Frame + Center Kickoff Hologram + 3D Goals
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
        float cSpot = 1.0 - smoothstep(0.02, 0.02 + fwP * 1.4, length(vec2(p.x * 1.55, p.y)));
        float dL = min(abs(abs(p.x + 0.82) - 0.16), abs(abs(p.y) - 0.48));
        float bl = (abs(p.x + 0.82) < 0.16 + fwP && abs(p.y) < 0.48 + fwP) ? (1.0 - smoothstep(0.005, 0.005 + fwP * 1.5, dL)) : 0.0;
        float dR = min(abs(abs(p.x - 0.82) - 0.16), abs(abs(p.y) - 0.48));
        float br = (abs(p.x - 0.82) < 0.16 + fwP && abs(p.y) < 0.48 + fwP) ? (1.0 - smoothstep(0.005, 0.005 + fwP * 1.5, dR)) : 0.0;
        float gL = min(abs(abs(p.x + 0.90) - 0.08), abs(abs(p.y) - 0.24));
        float bL6 = (abs(p.x + 0.90) < 0.08 + fwP && abs(p.y) < 0.24 + fwP) ? (1.0 - smoothstep(0.004, 0.004 + fwP * 1.4, gL)) : 0.0;
        float gR = min(abs(abs(p.x - 0.90) - 0.08), abs(abs(p.y) - 0.24));
        float bR6 = (abs(p.x - 0.90) < 0.08 + fwP && abs(p.y) < 0.24 + fwP) ? (1.0 - smoothstep(0.004, 0.004 + fwP * 1.4, gR)) : 0.0;
        float arcL = (p.x > -0.66) ? (1.0 - smoothstep(0.005, 0.005 + fwP * 1.5, abs(length(vec2((p.x + 0.74) * 1.55, p.y)) - 0.22))) : 0.0;
        float arcR = (p.x < 0.66) ? (1.0 - smoothstep(0.005, 0.005 + fwP * 1.5, abs(length(vec2((p.x - 0.74) * 1.55, p.y)) - 0.22))) : 0.0;
        float penSpots = (1.0 - smoothstep(0.016, 0.016 + fwP, length(vec2((p.x + 0.76) * 1.55, p.y))))
                       + (1.0 - smoothstep(0.016, 0.016 + fwP, length(vec2((p.x - 0.76) * 1.55, p.y))));
        float lines = clamp(border + mid + cc + cSpot + bl + br + bL6 + bR6 + arcL + arcR + penSpots, 0.0, 1.0);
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

  // Subtle rotating center kickoff hologram rings above center spot
  const pitchHoloRing = new THREE.Group();
  pitchHoloRing.name = 'pitchHoloRing';
  pitchHoloRing.position.set(0, STAGE_TOP + 0.06, 0);
  const phGeo1 = new THREE.TorusGeometry(1.06, 0.016, 6, 32, Math.PI * 0.36);
  const phGeo2 = new THREE.TorusGeometry(0.72, 0.012, 6, 24, Math.PI * 0.42);
  disposables.push(phGeo1, phGeo2);
  for (let k = 0; k < 4; k++) {
    const seg1 = new THREE.Mesh(phGeo1, k % 2 === 0 ? amberLed : emeraldLed);
    seg1.rotation.x = Math.PI / 2;
    seg1.rotation.z = (k / 4) * Math.PI * 2;
    pitchHoloRing.add(seg1);
  }
  for (let k = 0; k < 3; k++) {
    const seg2 = new THREE.Mesh(phGeo2, blueLed);
    seg2.rotation.x = Math.PI / 2;
    seg2.rotation.z = (k / 3) * Math.PI * 2;
    pitchHoloRing.add(seg2);
  }
  scene.add(pitchHoloRing);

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
  if (effectiveQuality === 'ECO') {
    // Pause background MP4 decode on Mobile / <=8GB RAM / Integrated GPU to save ~180MB media & VRAM!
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

  // Overhead circular steel concert box-truss ring + cross-bracing + 6 wash fixtures + radial spans
  const trussRing = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.16, 10, 72), gunmetal);
  trussRing.rotation.x = Math.PI / 2;
  trussRing.position.y = 20.6;
  const trussRingUpper = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.12, 8, 72), gunmetal);
  trussRingUpper.rotation.x = Math.PI / 2;
  trussRingUpper.position.y = 21.3;
  scene.add(trussRing, trussRingUpper);

  const trussPostGeo = rbox(0.11, 0.72, 0.11, 0.02, 1);
  const trussDiagGeo = rbox(0.08, 1.48, 0.08, 0.02, 1);
  const trussCableGeo = new THREE.CylinderGeometry(0.032, 0.032, 9.9, 8);
  const trussSpanGeo = rbox(0.32, 0.42, 18.5, 0.04, 1);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const tx = Math.cos(a) * 9.6;
    const tz = Math.sin(a) * 9.6;
    const post = new THREE.Mesh(trussPostGeo, gunmetal);
    post.position.set(tx, 20.95, tz);
    post.lookAt(0, 20.95, 0);
    const diag = new THREE.Mesh(trussDiagGeo, mats.blackMetal);
    const aMid = ((k + 0.5) / 24) * Math.PI * 2;
    diag.position.set(Math.cos(aMid) * 9.6, 20.95, Math.sin(aMid) * 9.6);
    diag.lookAt(0, 20.95, 0);
    diag.rotation.z = k % 2 === 0 ? 1.08 : -1.08;
    scene.add(post, diag);

    if (k % 3 === 0) {
      const cable = new THREE.Mesh(trussCableGeo, mats.blackMetal);
      cable.position.set(tx, 26.25, tz);
      scene.add(cable);
    }
  }
  for (const spanAng of [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75]) {
    const span = new THREE.Mesh(trussSpanGeo, gunmetal);
    span.position.set(Math.cos(spanAng) * 18.8, 21.05, Math.sin(spanAng) * 18.8);
    span.lookAt(0, 21.05, 0);
    scene.add(span);
  }
  for (const [wAng, wMat] of [
    [Math.PI * 0.25, blueLed],
    [Math.PI * 0.75, amberLed],
    [-Math.PI * 0.25, blueLed],
    [-Math.PI * 0.75, amberLed],
    [Math.PI * 0.5, emeraldLed],
    [-Math.PI * 0.5, amberLed],
  ] as const) {
    const wf = new THREE.Group();
    wf.position.set(Math.cos(wAng) * 9.6, 20.32, Math.sin(wAng) * 9.6);
    wf.lookAt(0, 6.5, 0);
    const housing = new THREE.Mesh(rbox(0.42, 0.36, 0.52, 0.04, 1), mats.blackMetal);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14), wMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.z = 0.27;
    wf.add(housing, lens);
    scene.add(wf);
  }

  // Duel stations on stage + Live Animated 3D Pro Duelists
  const stageDuelists: ArticulatedEsportsPlayer[] = [];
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

    const duelist = buildArticulatedEsportsPlayer(mats, {
      accentHex: ledHex,
      ledHex,
      withShadow: false,
    });
    poseEsportsPlayerSeated(duelist, 0.15, 0);
    st.group.add(duelist.root);
    stageDuelists.push(duelist);
    disposables.push(duelist);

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

    // Refined crisp GLSL volumetric beam (no background green haze wash-out!)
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
          float vFade = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
          float rim = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.25);
          float dither = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
          float alpha = max(0.0, vFade * rim * 0.036 + dither);
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    disposables.push(beamMat);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 2.55, 18.6, 36, 1, true), beamMat);
    beam.position.set(x, 10.4, 0);
    scene.add(beam);

    // Subtle additive floor spotlight pool beneath each duel pod
    const poolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(ledHex) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; varying vec2 vUv;
        void main(){
          float d = length(vUv - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.18, d) * 0.22;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });
    disposables.push(poolMat);
    const floorPool = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), poolMat);
    floorPool.rotation.x = -Math.PI / 2;
    floorPool.position.set(x, STAGE_TOP + 0.015, 0);
    scene.add(floorPool);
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
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 14, 8), mats.blackMetal);
    cable.position.set(cx, 8.5, cz);
    jumbo.add(cable);
    // Rigging diagonal truss spider arms above Jumbotron roof
    const arm = new THREE.Mesh(rbox(0.18, 0.18, 6.2, 0.03), gunmetal);
    arm.position.set(cx * 0.5, 3.65, cz * 0.5);
    arm.lookAt(0, 4.35, 0);
    jumbo.add(arm);
  }
  const chassis = new THREE.Mesh(rbox(11, 6.2, 11, 0.45, 4), mats.blackMetal);
  jumbo.add(chassis);
  // Armored gunmetal top gantry cap + crisp thin perimeter LED edge rails (replaces flat yellow slab!)
  const roofCap = new THREE.Mesh(rbox(10.85, 0.28, 10.85, 0.08, 2), gunmetal);
  roofCap.position.y = 3.16;
  const roofHub = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.45, 16), mats.blackMetal);
  roofHub.position.y = 3.45;
  jumbo.add(roofCap, roofHub);
  for (const [rx, rz, w, d] of [
    [0, 5.56, 11.2, 0.14],
    [0, -5.56, 11.2, 0.14],
    [5.56, 0, 0.14, 11.2],
    [-5.56, 0, 0.14, 11.2],
  ] as const) {
    const topRailBar = new THREE.Mesh(rbox(w, 0.12, d, 0.03, 1), amberLed);
    topRailBar.position.set(rx, 3.16, rz);
    const botRailBar = new THREE.Mesh(rbox(w, 0.12, d, 0.03, 1), emeraldLed);
    botRailBar.position.set(rx, -3.14, rz);
    jumbo.add(topRailBar, botRailBar);
  }
  const underHalo = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.08, 8, 64), emeraldLed);
  underHalo.rotation.x = Math.PI / 2;
  underHalo.position.y = -3.25;
  jumbo.add(underHalo);

  // 8-Sided Chamfered Gondola Corner Fin Towers + Upper 360° Broadcast Crown Halo
  const finCornerGeo = rbox(0.76, 6.38, 0.42, 0.06, 1);
  const finCornerLedGeo = rbox(0.09, 6.05, 0.09, 0.02, 1);
  disposables.push(finCornerGeo, finCornerLedGeo);
  for (const [cx, cz] of [
    [-5.32, -5.32],
    [5.32, -5.32],
    [-5.32, 5.32],
    [5.32, 5.32],
  ] as const) {
    const fin = new THREE.Mesh(finCornerGeo, gunmetal);
    fin.position.set(cx, 0, cz);
    fin.lookAt(0, 0, 0);
    const finGlow = new THREE.Mesh(finCornerLedGeo, cx * cz > 0 ? amberLed : blueLed);
    finGlow.position.set(cx * 1.04, 0, cz * 1.04);
    finGlow.lookAt(0, 0, 0);
    jumbo.add(fin, finGlow);
  }
  const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.14, 10, 72), gunmetal);
  crownHalo.rotation.x = Math.PI / 2;
  crownHalo.position.y = 4.08;
  const crownHaloLed = new THREE.Mesh(new THREE.TorusGeometry(6.22, 0.045, 6, 72), amberLed);
  crownHaloLed.rotation.x = Math.PI / 2;
  crownHaloLed.position.y = 4.08;
  jumbo.add(crownHalo, crownHaloLed);
  const crownStrutGeo = rbox(0.14, 0.16, 4.1, 0.03, 1);
  disposables.push(crownStrutGeo);
  for (let k = 0; k < 8; k++) {
    const ca = (k / 8) * Math.PI * 2;
    const cs = new THREE.Mesh(crownStrutGeo, mats.blackMetal);
    cs.position.set(Math.cos(ca) * 4.1, 3.82, Math.sin(ca) * 4.1);
    cs.lookAt(0, 3.48, 0);
    jumbo.add(cs);
  }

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
  const bezelGeo = rbox(10.35, 5.75, 0.08, 0.04, 1);
  disposables.push(bezelGeo);
  for (const [fx, fz, ry, m] of faces) {
    const bz = new THREE.Mesh(bezelGeo, gunmetal);
    bz.position.set(fx * 0.992, 0, fz * 0.992);
    bz.rotation.y = ry;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(10.1, 5.5), m);
    s.position.set(fx, 0, fz);
    s.rotation.y = ry;
    jumbo.add(bz, s);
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

  // Curved Dark-Obsidian Architectural Museum Apse Backdrop + Gold Ribs + Museum Glass Wings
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

  // Vertical gold architectural ribs + rotating holographic floor dais ring
  for (const ribAng of [Math.PI - 0.34, Math.PI, Math.PI + 0.34]) {
    const rib = new THREE.Mesh(rbox(0.08, 6.1, 0.08, 0.02), mats.gold);
    rib.position.set(Math.sin(ribAng) * 3.04, 3.45, -0.2 + Math.cos(ribAng) * 3.04);
    shrine.add(rib);
  }

  const shrineFloorHalo = new THREE.Group();
  shrineFloorHalo.name = 'shrineFloorHalo';
  shrineFloorHalo.position.y = 0.55;
  const segGeo = new THREE.TorusGeometry(2.15, 0.025, 6, 18, Math.PI * 0.28);
  disposables.push(segGeo);
  for (let k = 0; k < 4; k++) {
    const seg = new THREE.Mesh(segGeo, k % 2 === 0 ? daisGoldLed : shrineBlueLed);
    seg.rotation.x = Math.PI / 2;
    seg.rotation.z = (k / 4) * Math.PI * 2;
    shrineFloorHalo.add(seg);
  }
  shrine.add(shrineFloorHalo);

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
    // Shadow-free 3-Point Jewelry Spotlights in both ULTRA and ECO modes on desktop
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

  // Twin 19-inch AI Auto-VAR GPU Server Racks + Floor Cable Conduits
  for (const sx of [-1, 1]) {
    const rack = buildServerRack(mats, emeraldLed, blueLed);
    rack.scale.setScalar(1.25);
    rack.position.set(sx * 2.55, 0.44, -1.15);
    rack.rotation.y = sx * -0.45;
    varBay.add(rack);

    const floorCable = new THREE.Mesh(rbox(0.14, 0.04, 1.35, 0.01, 1), gunmetal);
    floorCable.position.set(sx * 1.9, 0.46, -0.7);
    floorCable.rotation.y = sx * -0.55;
    const cableGlow = new THREE.Mesh(rbox(0.035, 0.05, 1.28, 0.005, 1), blueLed);
    cableGlow.position.set(sx * 1.9, 0.465, -0.7);
    cableGlow.rotation.y = sx * -0.55;
    varBay.add(floorCable, cableGlow);
  }

  // Holographic AI OCR Scan Ring rotating over Replay Switcher
  const varHoloRing = new THREE.Group();
  varHoloRing.name = 'varHoloRing';
  varHoloRing.position.set(0, 0.44 + 1.35, 0.22);
  const holoLoop1 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 6, 36), emeraldLed);
  holoLoop1.rotation.x = Math.PI / 2;
  const holoLoop2 = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.009, 6, 32), blueLed);
  holoLoop2.rotation.set(Math.PI / 3, 0.3, 0);
  varHoloRing.add(holoLoop1, holoLoop2);
  varBay.add(varHoloRing);

  // Overhead Cyan Halo Canopy Arch physically anchored on Armored Broadcast Gantry Columns + Header Sign
  const varCanopy = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.08, 12, 96), gunmetal);
  varCanopy.rotation.x = Math.PI / 2;
  varCanopy.position.set(0, 5.15, -0.35);
  const varCanopyGlow = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.028, 8, 96), blueLed);
  varCanopyGlow.rotation.x = Math.PI / 2;
  varCanopyGlow.position.set(0, 5.09, -0.35);
  varBay.add(varCanopy, varCanopyGlow);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(rbox(0.24, 4.82, 0.3, 0.04), gunmetal);
    post.position.set(sx * 2.42, 2.8, -0.35);
    const postLed = new THREE.Mesh(rbox(0.036, 4.45, 0.036, 0.01), blueLed);
    postLed.position.set(sx * 2.28, 2.8, -0.22);
    const gusset = new THREE.Mesh(rbox(0.45, 0.14, 0.22, 0.02), mats.blackMetal);
    gusset.position.set(sx * 2.22, 4.92, -0.35);
    gusset.rotation.z = sx * -0.48;
    varBay.add(post, postLed, gusset);
  }

  // Overhead "AI AUTO-VAR • GEMINI VISION OCR" LED Marquee Sign suspended cleanly beneath canopy ring
  const varSignCanvas = document.createElement('canvas');
  varSignCanvas.width = 512;
  varSignCanvas.height = 96;
  const vsCtx = varSignCanvas.getContext('2d')!;
  vsCtx.fillStyle = '#060c18';
  vsCtx.fillRect(0, 0, 512, 96);
  vsCtx.strokeStyle = '#38BDF8';
  vsCtx.lineWidth = 4;
  vsCtx.strokeRect(4, 4, 504, 88);
  vsCtx.fillStyle = '#00F59B';
  vsCtx.font = '900 28px system-ui, sans-serif';
  vsCtx.textAlign = 'center';
  vsCtx.textBaseline = 'middle';
  vsCtx.fillText('AI AUTO-VAR • GEMINI OCR', 256, 48);
  const varSignTex = new THREE.CanvasTexture(varSignCanvas);
  varSignTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(varSignTex);
  const varSignMat = new THREE.MeshBasicMaterial({ map: varSignTex, toneMapped: false });
  disposables.push(varSignMat);
  const varSignMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.48), varSignMat);
  varSignMesh.position.set(0, 4.66, 2.12);
  varBay.add(varSignMesh);
  for (const bx of [-0.95, 0.95]) {
    const bracket = new THREE.Mesh(rbox(0.05, 0.36, 0.05, 0.01, 1), gunmetal);
    bracket.position.set(bx, 4.94, 2.08);
    varBay.add(bracket);
  }

  // Referee chair angled in 3/4 view toward the triple VAR screens + Seated 3D AI-VAR Referee!
  const refChair = buildGamingChair(mats, mats.leatherBlue);
  refChair.scale.setScalar(1.45);
  refChair.position.set(1.25, 0.44, 1.15);
  refChair.rotation.y = -2.35;
  varBay.add(refChair);

  const refereeAnchor = new THREE.Group();
  refereeAnchor.position.set(1.25, 0.44, 1.15);
  refereeAnchor.rotation.y = -2.27;
  refereeAnchor.scale.setScalar(1.45);
  const refereePlayer = buildArticulatedEsportsPlayer(mats, {
    accentHex: '#38BDF8',
    ledHex: '#38BDF8',
    withShadow: false,
  });
  // Compensate local -0.32 offset of chair vs anchor positioned directly at chair origin
  refereePlayer.root.position.set(0, 0, 0.32);
  poseEsportsPlayerSeated(refereePlayer, 0, 0);
  refereeAnchor.add(refereePlayer.root);
  varBay.add(refereeAnchor);
  disposables.push(refereePlayer);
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
      ang: number;
      radius: number;
      elev: number;
      scale: number;
      px: number;
      pz: number;
      matrix: THREE.Matrix4;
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
        ang,
        radius: bt.radius,
        elev: bt.elev,
        scale: bt.scale,
        px,
        pz,
        matrix: xformHelper.matrix.clone(),
        // Close over-the-shoulder Pro Cockpit framing: Curved OLED Monitor + PS5 Pro + DualSense crystal clear
        // while keeping right-hand booking card & central 1v1 stadium sightline completely unobstructed!
        pos: new THREE.Vector3(
          px + outward.x * (0.9 * S) + rightCam.x * (0.58 * S),
          bt.elev + 1.56 * S,
          pz + outward.z * (0.9 * S) + rightCam.z * (0.58 * S)
        ),
        look: new THREE.Vector3(
          px - outward.x * (0.64 * S) - rightCam.x * (0.14 * S),
          bt.elev + 1.24 * S,
          pz - outward.z * (0.64 * S) - rightCam.z * (0.14 * S)
        ),
        // Portrait iPhone framing: peeks cleanly past chair shoulder so Curved OLED Monitor + PS5 Pro + DualSense sit dead-center above the Bottom Sheet!
        mobilePos: new THREE.Vector3(
          px + outward.x * (0.98 * S) + rightCam.x * (0.5 * S),
          bt.elev + 1.58 * S,
          pz + outward.z * (0.98 * S) + rightCam.z * (0.5 * S)
        ),
        mobileLook: new THREE.Vector3(
          px - outward.x * (0.64 * S),
          bt.elev + 0.96 * S,
          pz - outward.z * (0.64 * S)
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
      bloomEnabled,
      castShadows: bloomEnabled,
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
    markActive();
    opts.orbitOffset.current = { yaw: 0, pitch: 0 };
    opts.onSelectPod(
      slot,
      [meta.pos.x, meta.pos.y, meta.pos.z],
      [meta.look.x, meta.look.y, meta.look.z]
    );
  });

  // ---------------------------------------------------------------- Articulated 3D Player Walk-In & Sit-Down Controller
  const walkInGroup = new THREE.Group();
  walkInGroup.name = 'walkInPlayers';
  scene.add(walkInGroup);

  interface WalkWaypoint {
    pos: THREE.Vector3;
    isStair: boolean;
    scale: number;
  }
  interface ActiveWalkJob {
    slot: number;
    tier: number;
    nickname: string;
    followCamera: boolean;
    pts: WalkWaypoint[];
    cumDist: number[];
    totalDist: number;
    walkDur: number;
    sitDur: number;
    elapsed: number;
    sitStartWorld: THREE.Vector3;
    sitEndWorld: THREE.Vector3;
    seatedYaw: number;
    podScale: number;
    beaconPos: THREE.Vector3;
    accentHex: string;
  }
  interface WalkerActor {
    player: ArticulatedEsportsPlayer;
    badgeSprite: THREE.Sprite;
    badgeCanvas: HTMLCanvasElement;
    badgeCtx: CanvasRenderingContext2D;
    badgeTex: THREE.CanvasTexture;
    beaconRing: THREE.Mesh;
    beaconMat: THREE.MeshBasicMaterial;
    job: ActiveWalkJob | null;
    curYaw: number;
    hasYaw: boolean;
  }

  const walkInPool: WalkerActor[] = [];
  const walkingSlots = new Set<number>();
  let cameraFollowSlot: number | null = null;
  const beaconGeo = new THREE.TorusGeometry(1.16, 0.042, 8, 48);
  disposables.push(beaconGeo);

  for (let w = 0; w < 3; w++) {
    const player = buildArticulatedEsportsPlayer(mats, {
      accentHex: '#F5C451',
      ledHex: '#F5C451',
      withShadow: true,
    });
    player.root.visible = false;

    const bc = document.createElement('canvas');
    bc.width = 320;
    bc.height = 76;
    const bctx = bc.getContext('2d')!;
    const btex = new THREE.CanvasTexture(bc);
    btex.colorSpace = THREE.SRGBColorSpace;
    const bmat = new THREE.SpriteMaterial({ map: btex, transparent: true, depthWrite: false });
    const badgeSprite = new THREE.Sprite(bmat);
    badgeSprite.scale.set(1.65, 0.4, 1);
    badgeSprite.position.set(0, 1.98, 0);
    player.root.add(badgeSprite);

    const beaconMat = new THREE.MeshBasicMaterial({
      color: '#F5C451',
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });
    const beaconRing = new THREE.Mesh(beaconGeo, beaconMat);
    beaconRing.rotation.x = Math.PI / 2;
    beaconRing.visible = false;

    walkInGroup.add(player.root, beaconRing);
    disposables.push(player, btex, bmat, beaconMat);

    walkInPool.push({
      player,
      badgeSprite,
      badgeCanvas: bc,
      badgeCtx: bctx,
      badgeTex: btex,
      beaconRing,
      beaconMat,
      job: null,
      curYaw: 0,
      hasYaw: false,
    });
  }

  const drawWalkerTag = (actor: WalkerActor, slot: number, nickname: string, hex: string) => {
    const c = actor.badgeCtx;
    c.clearRect(0, 0, 320, 76);
    c.fillStyle = 'rgba(5, 9, 18, 0.92)';
    c.beginPath();
    c.roundRect(10, 10, 300, 56, 22);
    c.fill();
    c.strokeStyle = hex;
    c.lineWidth = 4;
    c.stroke();
    c.fillStyle = hex;
    c.font = '900 24px system-ui, -apple-system, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const numStr = slot < 100 ? String(slot).padStart(2, '0') : String(slot);
    c.fillText(`#${numStr} ${nickname.slice(0, 11)}`, 160, 39);
    actor.badgeTex.needsUpdate = true;
  };

  const triggerWalkIn = (slot: number, wOpts?: WalkInTriggerOpts) => {
    const meta = podMeta.get(slot);
    if (!meta) return;
    markActive();

    const part = opts.getParticipantBySlot().get(slot);
    const rawNick = wOpts?.nickname || part?.nickname || 'Гравець';
    const nickname = rawNick.replace(/^BRS_/i, '');
    const isClub = wOpts?.isClub ?? (part?.badge === 'BROTHERS_CLUB' || /^BRS_/i.test(rawNick));
    const accentHex = isClub ? '#F5C451' : '#00F59B';
    const followCamera = Boolean(wOpts?.followCamera);

    // Cancel any existing job on the same slot or grab a free walker (recycle oldest if busy)
    let actor = walkInPool.find((a) => a.job?.slot === slot) ?? walkInPool.find((a) => !a.job);
    if (!actor) {
      actor = walkInPool.reduce((oldest, cur) =>
        (cur.job?.elapsed ?? 0) > (oldest.job?.elapsed ?? 0) ? cur : oldest
      );
    }
    if (actor.job) {
      walkingSlots.delete(actor.job.slot);
      if (cameraFollowSlot === actor.job.slot) cameraFollowSlot = null;
    }

    // Center grand stairway (-0.5π) cuts through all 4 tiers cleanly; Tier 1 wings also allow side stairways
    const stairChoices = meta.tier === 1 ? [-Math.PI * 0.865, -Math.PI * 0.5, -Math.PI * 0.135] : [-Math.PI * 0.5];
    let stairAng = stairChoices[0];
    let bestDiff = Infinity;
    for (const sa of stairChoices) {
      const d = Math.abs(meta.ang - sa);
      if (d < bestDiff) {
        bestDiff = d;
        stairAng = sa;
      }
    }

    const polar = (a: number, r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const podWorld = (lx: number, ly: number, lz: number) => new THREE.Vector3(lx, ly, lz).applyMatrix4(meta.matrix);

    const pts: WalkWaypoint[] = [
      { pos: polar(stairAng, 17.6, 0), isStair: false, scale: 1.0 },
      { pos: polar(stairAng, 19.65, 0), isStair: false, scale: 1.0 },
      { pos: polar(stairAng, 21.45, 1.26), isStair: true, scale: 0.93 },
    ];
    if (meta.tier >= 2) {
      pts.push({ pos: polar(stairAng, 25.15, 1.26), isStair: false, scale: 0.94 });
      pts.push({ pos: polar(stairAng, 26.95, 3.36), isStair: true, scale: 0.97 });
    }
    if (meta.tier >= 3) {
      pts.push({ pos: polar(stairAng, 31.65, 3.36), isStair: false, scale: 0.98 });
      pts.push({ pos: polar(stairAng, 33.55, 5.76), isStair: true, scale: 1.0 });
    }
    if (meta.tier >= 4) {
      pts.push({ pos: polar(stairAng, 38.65, 5.76), isStair: false, scale: 1.02 });
      pts.push({ pos: polar(stairAng, 40.75, 8.46), isStair: true, scale: 1.04 });
    }

    const walkR = [22.35, 28.05, 34.75, 41.95][meta.tier - 1] ?? 22.35;
    const stairLanding = polar(stairAng, walkR, meta.elev);
    pts.push({ pos: stairLanding, isStair: false, scale: meta.scale });

    const candPlus = podWorld(0.86, 0, 1.08);
    const candMinus = podWorld(-0.86, 0, 1.08);
    const sideSign = candPlus.distanceToSquared(stairLanding) < candMinus.distanceToSquared(stairLanding) ? 1 : -1;
    const entryWorld = podWorld(sideSign * 0.86, 0, 1.08);
    const entryAng = Math.atan2(entryWorld.z, entryWorld.x);

    const angDelta = entryAng - stairAng;
    const arcSteps = Math.max(2, Math.ceil(Math.abs(angDelta) / 0.045));
    for (let s = 1; s <= arcSteps; s++) {
      const a = THREE.MathUtils.lerp(stairAng, entryAng, s / arcSteps);
      pts.push({ pos: polar(a, walkR, meta.elev), isStair: false, scale: meta.scale });
    }

    pts.push({ pos: podWorld(sideSign * 0.88, 0, 0.92), isStair: false, scale: meta.scale });
    pts.push({ pos: podWorld(sideSign * 0.88, 0, -0.18), isStair: false, scale: meta.scale });
    pts.push({ pos: podWorld(sideSign * 0.42, 0.15, -0.22), isStair: true, scale: meta.scale });
    const sitStartWorld = podWorld(0, 0.15, -0.18);
    pts.push({ pos: sitStartWorld, isStair: false, scale: meta.scale });

    const cumDist: number[] = [0];
    let totalDist = 0;
    for (let i = 1; i < pts.length; i++) {
      totalDist += pts[i].pos.distanceTo(pts[i - 1].pos);
      cumDist.push(totalDist);
    }

    const walkDur = THREE.MathUtils.clamp(totalDist / 5.4, 2.4, 4.1);
    const sitDur = 0.95;

    actor.player.accentMat.color.set(accentHex);
    actor.player.ledMat.color.set(accentHex).multiplyScalar(bloomEnabled ? 1.85 : 1.05);
    actor.beaconMat.color.set(accentHex);
    drawWalkerTag(actor, slot, nickname, accentHex);

    actor.player.root.position.copy(pts[0].pos);
    actor.player.root.scale.setScalar(pts[0].scale);
    actor.player.root.visible = true;
    const initDir = pts[1].pos.clone().sub(pts[0].pos);
    actor.curYaw = Math.atan2(initDir.x, initDir.z);
    actor.hasYaw = true;
    actor.player.root.rotation.y = actor.curYaw;

    actor.beaconRing.position.set(meta.px, meta.elev + 0.17 * meta.scale, meta.pz);
    actor.beaconRing.scale.setScalar(meta.scale);
    actor.beaconRing.visible = true;

    actor.job = {
      slot,
      tier: meta.tier,
      nickname,
      followCamera,
      pts,
      cumDist,
      totalDist,
      walkDur,
      sitDur,
      elapsed: 0,
      sitStartWorld,
      sitEndWorld: podWorld(0, 0.15, -0.31),
      seatedYaw: Math.atan2(-meta.px, -meta.pz),
      podScale: meta.scale,
      beaconPos: actor.beaconRing.position.clone(),
      accentHex,
    };

    walkingSlots.add(slot);
    if (followCamera) {
      cameraFollowSlot = slot;
      opts.orbitOffset.current = { yaw: 0, pitch: 0 };
      opts.onWalkInStatus?.({ slot, nickname, tier: meta.tier });
    }
  };

  opts.onRegisterTriggerWalkIn?.(triggerWalkIn);

  // Dust motes in the light
  const dustCount = effectiveQuality === 'ECO' ? 220 : 420;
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
    walkInGroup,
    shrine,
    jumbo,
    pitchHoloRing,
    livePitchBall,
    dust,
    varHoloRing,
    refereePlayer.root,
    ...stageDuelists.map((d) => d.root),
    ...tacticalPucks.map((p) => p.grp),
  ]);
  batchStaticMeshes(scene, dynamicRoots, disposables);
  renderer.shadowMap.needsUpdate = true;

  // ---------------------------------------------------------------- Zero-Reflow Interaction + Adaptive 60/30 FPS Frame Pacer
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let dragging = false;
  let moved = false;
  let prevX = 0;
  let prevY = 0;
  let hoverSlot: number | null = null;
  let hoverLandmark: LandmarkPreset | null = null;
  let lastRaycastMs = 0;
  let lastActiveMs = performance.now();
  let inViewport = true;
  const dom = renderer.domElement;
  let cachedRect = dom.getBoundingClientRect();

  const markActive = () => {
    lastActiveMs = performance.now();
  };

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
  const activeTouches = new Map<number, { x: number; y: number }>();
  let prevPinchDist: number | null = null;
  let pinchUsed = false;

  const getPinchDist = () => {
    const pts = Array.from(activeTouches.values());
    if (pts.length < 2) return null;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };

  const onDown = (e: PointerEvent) => {
    markActive();
    refreshRect();
    if (e.pointerType === 'touch') {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouches.size >= 2) {
        prevPinchDist = getPinchDist();
        pinchUsed = true;
        dragging = false;
        return;
      }
      pinchUsed = false;
    }
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    prevX = e.clientX;
    prevY = e.clientY;
    dom.style.cursor = 'grabbing';
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' && activeTouches.has(e.pointerId)) {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouches.size === 2) {
        const dist = getPinchDist();
        if (dist !== null && prevPinchDist !== null && opts.zoomOffset) {
          const delta = dist - prevPinchDist;
          opts.zoomOffset.current = THREE.MathUtils.clamp(
            opts.zoomOffset.current - delta * 0.08,
            -12,
            14
          );
        }
        prevPinchDist = dist;
        return;
      }
    }

    if (dragging) {
      markActive();
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) {
        moved = true;
        if (cameraFollowSlot !== null) {
          cameraFollowSlot = null;
          opts.onWalkInStatus?.(null);
        }
      }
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
    if (picked.slot !== null || picked.landmark !== null) markActive();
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
    if (e.pointerType === 'touch') {
      activeTouches.delete(e.pointerId);
      if (activeTouches.size < 2) {
        prevPinchDist = null;
      }
      if (pinchUsed) {
        if (activeTouches.size === 0) pinchUsed = false;
        dragging = false;
        return;
      }
    }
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
        if (cameraFollowSlot !== null) {
          cameraFollowSlot = null;
          opts.onWalkInStatus?.(null);
        }
        const meta = podMeta.get(picked.slot);
        if (meta) {
          opts.orbitOffset.current = { yaw: 0, pitch: 0 };
          opts.onSelectPod(picked.slot, [meta.pos.x, meta.pos.y, meta.pos.z], [meta.look.x, meta.look.y, meta.look.z]);
        }
      } else if (picked.landmark) {
        if (cameraFollowSlot !== null) {
          cameraFollowSlot = null;
          opts.onWalkInStatus?.(null);
        }
        opts.orbitOffset.current = { yaw: 0, pitch: 0 };
        opts.onSelectLandmark?.(picked.landmark);
      }
    }
  };
  const onCancel = (e?: PointerEvent) => {
    if (e?.pointerId !== undefined) activeTouches.delete(e.pointerId);
    if (activeTouches.size < 2) prevPinchDist = null;
    dragging = false;
    dom.style.cursor = 'grab';
  };
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('wheel', markActive, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onCancel, { passive: true });
  window.addEventListener('scroll', refreshRect, { passive: true });

  const syncVideoPlayback = () => {
    if (!opts.videoEl) return;
    if (effectiveQuality === 'ECO' || !inViewport || document.hidden) {
      opts.videoEl.pause();
    } else {
      opts.videoEl.play().catch(() => { });
    }
  };

  const io = new IntersectionObserver(
    (entries) => {
      inViewport = entries[0]?.isIntersecting ?? true;
      refreshRect();
      syncVideoPlayback();
    },
    { threshold: 0.02 }
  );
  io.observe(container);
  document.addEventListener('visibilitychange', syncVideoPlayback);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  const onContextRestored = () => {
    renderer.shadowMap.needsUpdate = true;
  };
  dom.addEventListener('webglcontextlost', onContextLost);
  dom.addEventListener('webglcontextrestored', onContextRestored);

  const onResize = () => {
    if (disposed) return;
    markActive();
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || 720;
    const nextDpr = computeCappedPixelRatio(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(nextDpr);
    renderer.setSize(w, h);
    if (composer && bloom) {
      composer.setPixelRatio(nextDpr);
      composer.setSize(w, h);
      bloom.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
    refreshRect();
  };
  window.addEventListener('resize', onResize);

  // ---------------------------------------------------------------- Zero-GC dt-Damped Render Loop + Adaptive Pacer & DRS
  const timer = new THREE.Timer();
  let raf = 0;
  let lastHudRedraw = 0;
  let lastDataSig = '';
  let lastRenderMs = 0;
  let wasCamMoving = true;
  let lastGoalSig = '';
  let fpsWindowStart = 0;
  let fpsWindowFrames = 0;
  let lastReportedFps = 60;
  const upAxis = new THREE.Vector3(0, 1, 0);
  const offVec = new THREE.Vector3();
  const desiredVec = new THREE.Vector3();
  const effectiveLook = new THREE.Vector3();
  const walkPosTmp = new THREE.Vector3();
  const walkTanTmp = new THREE.Vector3();

  scene.onAfterRender = (r) => {
    (window as unknown as Record<string, unknown>).__bunkerPerf = {
      calls: r.info.render.calls,
      triangles: r.info.render.triangles,
      geometries: r.info.memory.geometries,
      fps: lastReportedFps,
      drsScale: Number(drsScale.toFixed(2)),
      quality: effectiveQuality,
    };
  };

  const animate = (ts?: number) => {
    if (disposed) return;
    raf = requestAnimationFrame(animate);

    // Auto-pause GPU work when user scrolls down past the 3D hero or switches browser tab
    if (!inViewport || document.hidden) return;

    const nowMs = ts ?? performance.now();
    const liveGoal = opts.getCameraGoal();
    const curSel = opts.getSelectedSlot();
    const curGoalSig = `${liveGoal.pos.x.toFixed(2)}:${liveGoal.pos.y.toFixed(2)}:${liveGoal.pos.z.toFixed(2)}:${curSel ?? ''}`;
    if (curGoalSig !== lastGoalSig) {
      lastGoalSig = curGoalSig;
      markActive();
    }

    const isInteractive = dragging || wasCamMoving || walkingSlots.size > 0 || nowMs - lastActiveMs < 3500;
    const minFrameIntervalMs = isInteractive ? 15.6 : 32.5; // 60 FPS active cap / 30 FPS eco-idle!
    if (lastRenderMs > 0 && nowMs - lastRenderMs < minFrameIntervalMs) {
      return;
    }
    lastRenderMs = nowMs;

    timer.update(ts);
    const dt = Math.max(0, Math.min(timer.getDelta(), 0.05));
    const t = Math.max(0, timer.getElapsed());

    // Dynamic Resolution Scaling (DRS) + Post-processing safety guard during active 60 FPS windows
    if (t > 2.5 && isInteractive) {
      if (fpsWindowStart === 0) fpsWindowStart = t;
      fpsWindowFrames++;
      if (t - fpsWindowStart >= 2.0) {
        const avgFps = fpsWindowFrames / (t - fpsWindowStart);
        lastReportedFps = Math.round(avgFps);
        if (avgFps < 34 && composer) {
          composer.dispose();
          rt?.dispose();
          composer = null;
          bloom = null;
          rt = null;
          drsScale = Math.min(drsScale, 0.85);
          onResize();
        } else if (avgFps < 45 && drsScale > 0.72) {
          drsScale = Math.max(0.72, drsScale - 0.14);
          onResize();
        }
        fpsWindowStart = t;
        fpsWindowFrames = 0;
      }
    } else {
      fpsWindowStart = 0;
      fpsWindowFrames = 0;
    }

    pitchUniforms.uTime.value = t;
    pitchHoloRing.rotation.y = -t * 0.36;
    tkTex.offset.x = (t * 0.045) % 1;
    dust.rotation.y = t * 0.015;
    if (trophyCrown) {
      trophyCrown.rotation.y = t * 0.52;
    }
    shrineFloorHalo.rotation.y = -t * 0.42;
    varHoloRing.rotation.y = t * 1.15;

    // Lifelike seated esports animations for Stage Duelists & Auto-VAR Referee
    poseEsportsPlayerSeated(stageDuelists[0], 0.15, t);
    poseEsportsPlayerSeated(stageDuelists[1], 0.15, t * 0.92 + 1.7);
    poseEsportsPlayerSeated(refereePlayer, 0, t * 0.78 + 0.9);

    // Articulated Walk-Out & Sit-Down Animation Loop
    let followActor: WalkerActor | null = null;
    let followTargetMeta: {
      pos: THREE.Vector3;
      look: THREE.Vector3;
      tier: number;
    } | null = null;

    for (const actor of walkInPool) {
      const job = actor.job;
      if (!job) continue;

      job.elapsed += dt;
      if (job.elapsed < job.walkDur) {
        const u = job.elapsed / job.walkDur;
        // Smooth ease-in / ease-out near portal and chair
        const sU = u < 0.08 ? (u / 0.08) * 0.06 : u > 0.92 ? 1 - ((1 - u) / 0.08) * 0.06 : 0.06 + ((u - 0.08) / 0.84) * 0.88;
        const targetDist = sU * job.totalDist;

        let segIdx = 0;
        while (segIdx < job.cumDist.length - 2 && job.cumDist[segIdx + 1] < targetDist) {
          segIdx++;
        }
        const d0 = job.cumDist[segIdx];
        const d1 = Math.max(d0 + 0.001, job.cumDist[segIdx + 1]);
        const segT = THREE.MathUtils.clamp((targetDist - d0) / (d1 - d0), 0, 1);

        const wpA = job.pts[segIdx];
        const wpB = job.pts[segIdx + 1];
        walkPosTmp.lerpVectors(wpA.pos, wpB.pos, segT);
        actor.player.root.position.copy(walkPosTmp);
        actor.player.root.scale.setScalar(THREE.MathUtils.lerp(wpA.scale, wpB.scale, segT));

        walkTanTmp.subVectors(wpB.pos, wpA.pos);
        const horizLen = Math.hypot(walkTanTmp.x, walkTanTmp.z);
        if (horizLen > 0.005) {
          const desiredYaw = Math.atan2(walkTanTmp.x, walkTanTmp.z);
          let dy = desiredYaw - actor.curYaw;
          if (dy > Math.PI) dy -= Math.PI * 2;
          if (dy < -Math.PI) dy += Math.PI * 2;
          actor.curYaw += dy * (1 - Math.exp(-12 * dt));
          actor.player.root.rotation.y = actor.curYaw;
        }

        const strideAmp = THREE.MathUtils.clamp(Math.min(u * 10, (1 - u) * 10, 1), 0.2, 1);
        poseEsportsPlayerWalk(actor.player, targetDist * 2.55, strideAmp, wpB.isStair ? 1 : 0, 0);

        const bPulse = 1 + 0.08 * Math.sin(t * 6.5);
        actor.beaconRing.scale.setScalar(job.podScale * bPulse);
        actor.beaconMat.opacity = 0.55 + 0.35 * Math.sin(t * 6.5);

        if (cameraFollowSlot === job.slot && job.followCamera) {
          followActor = actor;
        }
      } else if (job.elapsed < job.walkDur + job.sitDur) {
        const su = (job.elapsed - job.walkDur) / job.sitDur;
        const sitBlend = su * su * (3 - 2 * su);

        walkPosTmp.lerpVectors(job.sitStartWorld, job.sitEndWorld, sitBlend);
        actor.player.root.position.copy(walkPosTmp);
        actor.player.root.scale.setScalar(job.podScale);

        let dy = job.seatedYaw - actor.curYaw;
        if (dy > Math.PI) dy -= Math.PI * 2;
        if (dy < -Math.PI) dy += Math.PI * 2;
        actor.curYaw += dy * (1 - Math.exp(-10 * dt));
        actor.player.root.rotation.y = actor.curYaw;

        poseEsportsPlayerWalk(actor.player, 0, 0, 0, sitBlend);
        actor.beaconMat.opacity = 0.75 * (1 - sitBlend);

        if (cameraFollowSlot === job.slot && job.followCamera) {
          followActor = actor;
        }
      } else {
        // Complete walk-in & seamlessly hand off to zero-cost instanced seated gamer!
        const doneSlot = job.slot;
        const wasFollow = cameraFollowSlot === doneSlot && job.followCamera;
        walkingSlots.delete(doneSlot);
        actor.player.root.visible = false;
        actor.beaconRing.visible = false;
        actor.job = null;

        if (wasFollow) {
          cameraFollowSlot = null;
          opts.onWalkInStatus?.(null);
          const m = podMeta.get(doneSlot);
          if (m) {
            followTargetMeta = m;
            opts.orbitOffset.current = { yaw: 0, pitch: 0 };
            opts.onSelectPod(doneSlot, [m.pos.x, m.pos.y, m.pos.z], [m.look.x, m.look.y, m.look.z]);
          }
        }
      }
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
    podFleet.setHoverAndPulse(
      hoverSlot,
      selSlot,
      pulse,
      (slot) => parts.get(slot),
      (slot) => walkingSlots.has(slot)
    );

    // Responsive portrait aspect adaptation + 3rd-person Broadcast Follow Camera for live player walk-in!
    const portraitK = camera.aspect < 1.08 ? THREE.MathUtils.clamp((1.08 - camera.aspect) / 0.38, 0, 1) : 0;
    const goal = followTargetMeta
      ? { pos: followTargetMeta.pos, look: followTargetMeta.look, fov: 46 }
      : opts.getCameraGoal();
    effectiveLook.copy(goal.look);
    const { yaw, pitch: pitchOff } = opts.orbitOffset.current;

    const selMeta = selSlot !== null && !followActor ? podMeta.get(selSlot) ?? null : null;
    if (followActor && followActor.job) {
      const wp = followActor.player.root.position;
      const wRad = Math.max(0.1, Math.hypot(wp.x, wp.z));
      const nx = wp.x / wRad;
      const nz = wp.z / wRad;
      const latX = -nz;
      const latZ = nx;
      const camR = Math.max(12.2, wRad - 7.4);
      effectiveLook.set(wp.x, wp.y + 1.28, wp.z);
      desiredVec.set(nx * camR + latX * 2.8, wp.y + 3.4, nz * camR + latZ * 2.8);
      offVec.copy(desiredVec).sub(effectiveLook);
    } else if (selMeta) {
      const safeYaw = THREE.MathUtils.clamp(yaw, -1.15, 1.15);
      const basePos = portraitK > 0 ? goal.pos.clone().lerp(selMeta.mobilePos, portraitK) : goal.pos;
      if (portraitK > 0) effectiveLook.lerp(selMeta.mobileLook, portraitK);
      offVec.copy(basePos).sub(effectiveLook).applyAxisAngle(upAxis, safeYaw);
    } else if (portraitK > 0) {
      if (goal.pos.z > 40) {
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
    if (selMeta) {
      desiredVec.y = THREE.MathUtils.clamp(
        desiredVec.y + pitchOff * 0.18,
        selMeta.elev + 0.92 * selMeta.scale,
        selMeta.elev + 2.65 * selMeta.scale
      );
    } else {
      desiredVec.y = THREE.MathUtils.clamp(desiredVec.y + pitchOff, 2.4, 28.5);
    }
    const hd = Math.hypot(desiredVec.x, desiredVec.z);
    if (hd > 51.5) {
      const s = 51.5 / hd;
      desiredVec.x *= s;
      desiredVec.z *= s;
    }

    const damp = 1 - Math.exp(-9.5 * dt);
    const lookDamp = 1 - Math.exp(-10.5 * dt);
    if (selMeta) {
      camera.position.lerp(desiredVec, damp);
    } else {
      const curR = Math.hypot(camera.position.x, camera.position.z);
      const curA = Math.atan2(camera.position.z, camera.position.x);
      const goalR = Math.hypot(desiredVec.x, desiredVec.z);
      const goalA = Math.atan2(desiredVec.z, desiredVec.x);
      let dA = goalA - curA;
      if (dA > Math.PI) dA -= Math.PI * 2;
      if (dA < -Math.PI) dA += Math.PI * 2;

      const nA = curA + dA * damp;
      const nR = Math.max(12, THREE.MathUtils.lerp(curR, goalR, damp));
      camera.position.set(
        Math.cos(nA) * nR,
        THREE.MathUtils.lerp(camera.position.y, desiredVec.y, damp),
        Math.sin(nA) * nR
      );
    }
    currentLook.lerp(effectiveLook, lookDamp);
    camera.lookAt(currentLook);
    wasCamMoving =
      camera.position.distanceToSquared(desiredVec) > 0.0025 ||
      currentLook.distanceToSquared(effectiveLook) > 0.0025;
    const zoomDelta = opts.zoomOffset ? opts.zoomOffset.current : 0;
    const targetFov = THREE.MathUtils.clamp(
      goal.fov + portraitK * (selSlot !== null ? 16 : 22) + zoomDelta,
      28,
      82
    );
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
    document.removeEventListener('visibilitychange', syncVideoPlayback);
    dom.removeEventListener('webglcontextlost', onContextLost);
    dom.removeEventListener('webglcontextrestored', onContextRestored);
    dom.removeEventListener('pointerdown', onDown);
    dom.removeEventListener('wheel', markActive);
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
