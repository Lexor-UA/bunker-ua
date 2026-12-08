'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as THREE from 'three';
import {
  createBunkerScene,
  type BunkerQualityMode,
  type WalkInTriggerOpts,
} from './bunker3d/createBunkerScene';
import {
  ArrowRight,
  Bot,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Film,
  Gamepad2,
  Gauge,
  LayoutGrid,
  Minus,
  Orbit,
  Play,
  Plus,
  Radio,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents';
import { BUNKER_MEDIA, getEloDivision, getTournamentKeyArt } from '@/lib/visual-assets';
import type {
  JarState,
  Match,
  OpenChallenge,
  Participant,
  PlatformType,
  ReadyPlayerEntry,
  Tournament,
  User,
} from '@/lib/types';
import { AutoVarDemoModal } from './AutoVarDemoModal';
import { CapsuleGridPickerModal } from './CapsuleGridPickerModal';
import { LiveChallengeBoard } from './LiveChallengeBoard';
import { MatchRoomModal } from './MatchRoomModal';
import { PlayerAvatar } from './PlayerAvatar';
import { UaFlag } from './UaFlag';

type CameraPresetId =
  | 'VAULT_MACRO'
  | 'DUEL_STAGE'
  | 'CYBER_PODS'
  | 'ZSU_VIP'
  | 'AUTOVAR_BAY'
  | 'POD_POV';

interface CameraPreset {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  label: string;
}

function formatPodNumber(slot: number): string {
  return slot >= 100 ? String(slot) : String(slot).padStart(2, '0');
}

function getPodTierNumber(slot: number): 1 | 2 | 3 | 4 {
  if (slot <= 24) return 1;
  if (slot <= 52) return 2;
  if (slot <= 88) return 3;
  return 4;
}

const POD_TIER_CAMERAS: Record<0 | 1 | 2 | 3 | 4, { pos: [number, number, number]; look: [number, number, number]; fov: number; label: string }> = {
  0: { pos: [0.2, 13.8, -12.2], look: [0, 6.2, -35.0], fov: 56, label: 'Усі 128 місць' },
  1: { pos: [0.2, 5.8, -12.5], look: [0, 2.1, -24.3], fov: 56, label: 'Ярус 1 (#01–24)' },
  2: { pos: [0.2, 8.6, -14.0], look: [0, 4.2, -30.2], fov: 56, label: 'Ярус 2 (#25–52)' },
  3: { pos: [0.2, 11.8, -16.0], look: [0, 6.6, -36.9], fov: 58, label: 'Ярус 3 (#53–88)' },
  4: { pos: [0.2, 15.2, -18.5], look: [0, 9.4, -44.2], fov: 58, label: 'Ярус 4 (#89–128)' },
};

const CAMERA_PRESETS: Record<Exclude<CameraPresetId, 'POD_POV'>, CameraPreset> = {
  VAULT_MACRO: {
    pos: [0, 22.8, 47.5],
    look: [0, 5.2, -5],
    fov: 48,
    label: 'Зал Бункера',
  },
  DUEL_STAGE: {
    pos: [0, 7.8, 24.0],
    look: [0, 2.7, 0],
    fov: 45,
    label: 'Дуель 1v1',
  },
  CYBER_PODS: {
    pos: [0.2, 13.8, -12.2],
    look: [0, 6.2, -35.0],
    fov: 56,
    label: 'Капсули #01–128',
  },
  ZSU_VIP: {
    pos: [-16.6, 5.2, 14.4],
    look: [-24.5, 4.1, 4.5],
    fov: 40,
    label: 'Штаб & Трофей ЗСУ',
  },
  AUTOVAR_BAY: {
    pos: [13.5, 6.8, 18.5],
    look: [24, 3.8, 4],
    fov: 42,
    label: 'AI Auto-VAR',
  },
};

interface BunkerVault3DProps {
  tournaments: Tournament[];
  liveTournament: Tournament | null;
  openTournament: Tournament | null;
  openParticipants: Participant[];
  featuredMatch: (Match & { tournamentSlug: string; tournamentTitle: string }) | null;
  tickerMatches: Array<Match & { tournamentSlug: string; tournamentTitle: string }>;
  topPlayers: User[];
  currentUser: User | null;
  activeUserMatch: (Match & { tournamentSlug: string; tournamentTitle: string }) | null;
  initialJar: JarState;
  initialReadyPlayers: ReadyPlayerEntry[];
  initialChallenges?: OpenChallenge[];
}

export function BunkerVault3D({
  tournaments,
  openTournament,
  openParticipants,
  featuredMatch,
  tickerMatches,
  topPlayers,
  currentUser,
  activeUserMatch,
  initialJar,
  initialReadyPlayers,
  initialChallenges = [],
}: BunkerVault3DProps) {
  const router = useRouter();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoTextureElRef = useRef<HTMLVideoElement | null>(null);

  const [viewMode, setViewMode] = useState<'3D' | 'MEDIA'>('3D');
  const [qualityMode, setQualityMode] = useState<BunkerQualityMode>('AUTO');
  const [resolvedQuality, setResolvedQuality] = useState<'ULTRA' | 'ECO'>('ECO');
  const [qualityLoaded, setQualityLoaded] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('VAULT_MACRO');
  const [podTierFocus, setPodTierFocus] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [hoveredLandmark, setHoveredLandmark] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [customPodCam, setCustomPodCam] = useState<{
    pos: [number, number, number];
    look: [number, number, number];
  } | null>(null);

  // Orbit & Zoom offsets stored in refs so preset buttons & pod clicks always reset camera angle cleanly!
  const orbitOffsetRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
  const zoomOffsetRef = useRef<number>(0);

  const [participants, setParticipants] = useState<Participant[]>(openParticipants);
  const [jar, setJar] = useState<JarState>(initialJar);
  const [readyPlayers, setReadyPlayers] = useState<ReadyPlayerEntry[]>(initialReadyPlayers);
  const [isReadyNow, setIsReadyNow] = useState<boolean>(Boolean(currentUser?.isReadyNow));
  const [modalMatch, setModalMatch] = useState<Match | null>(null);
  const [autoVarDemoOpen, setAutoVarDemoOpen] = useState(false);
  const [capsuleGridOpen, setCapsuleGridOpen] = useState(false);
  const focusPodRef = useRef<((slot: number) => void) | null>(null);
  const triggerWalkInRef = useRef<((slot: number, opts?: WalkInTriggerOpts) => void) | null>(null);
  const knownOccupiedSlotsRef = useRef<Set<number> | null>(null);
  const [walkInBanner, setWalkInBanner] = useState<{ slot: number; nickname: string; tier: number } | null>(null);

  // Express 15-sec slot claim state for unauthenticated visitors
  const [fastEaId, setFastEaId] = useState('');
  const [fastPlatform, setFastPlatform] = useState<PlatformType>('PS5');
  const [fastTelegram, setFastTelegram] = useState('');
  const [fastPassword, setFastPassword] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingMsg, setBookingMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [readyBusy, setReadyBusy] = useState(false);

  const maxSlots = openTournament?.maxPlayers ?? 128;

  const participantBySlot = useMemo(() => {
    const map = new Map<number, Participant>();
    participants.forEach((p, idx) => {
      const slot = p.slotNumber || idx + 1;
      map.set(slot, p);
    });
    return map;
  }, [participants]);

  const myBookedParticipant = useMemo(() => {
    if (!currentUser) return null;
    return participants.find((p) => p.userId === currentUser.id) ?? null;
  }, [currentUser, participants]);

  // Live SSE sync for Jar, Ready Radar & Pod bookings
  const refreshLiveState = useCallback(async () => {
    try {
      const reqs: Promise<Response>[] = [
        fetch('/api/charity/jar', { cache: 'no-store' }),
        fetch('/api/matchmaking/ready', { cache: 'no-store' }),
      ];
      if (openTournament) {
        reqs.push(fetch(`/api/tournaments/${openTournament.id}/actions`, { cache: 'no-store' }));
      }
      const [jRes, rRes, tRes] = await Promise.all(reqs);
      if (jRes?.ok) {
        const jData = await jRes.json();
        if (jData.jar) setJar(jData.jar);
      }
      if (rRes?.ok) {
        const rData = await rRes.json();
        if (rData.readyPlayers) setReadyPlayers(rData.readyPlayers);
      }
      if (tRes?.ok) {
        const tData = await tRes.json();
        if (tData.participants) setParticipants(tData.participants);
      }
    } catch {
      // ignore transient offline
    }
  }, [openTournament]);

  useRealtimeEvents(() => {
    void refreshLiveState();
  });

  const targetCamRef = useRef<{
    pos: THREE.Vector3;
    look: THREE.Vector3;
    fov: number;
  }>({
    pos: new THREE.Vector3(...CAMERA_PRESETS.VAULT_MACRO.pos),
    look: new THREE.Vector3(...CAMERA_PRESETS.VAULT_MACRO.look),
    fov: CAMERA_PRESETS.VAULT_MACRO.fov,
  });

  useEffect(() => {
    orbitOffsetRef.current = { yaw: 0, pitch: 0 };
    zoomOffsetRef.current = 0;
    if (cameraPreset === 'POD_POV' && customPodCam) {
      targetCamRef.current = {
        pos: new THREE.Vector3(...customPodCam.pos),
        look: new THREE.Vector3(...customPodCam.look),
        fov: 46,
      };
      return;
    }
    const key = cameraPreset === 'POD_POV' ? 'CYBER_PODS' : cameraPreset;
    if (key === 'CYBER_PODS') {
      const tc = POD_TIER_CAMERAS[podTierFocus];
      targetCamRef.current = {
        pos: new THREE.Vector3(...tc.pos),
        look: new THREE.Vector3(...tc.look),
        fov: tc.fov,
      };
      return;
    }
    const p = CAMERA_PRESETS[key];
    targetCamRef.current = {
      pos: new THREE.Vector3(...p.pos),
      look: new THREE.Vector3(...p.look),
      fov: p.fov,
    };
  }, [cameraPreset, customPodCam, podTierFocus]);

  useEffect(() => {
    setIsReadyNow(Boolean(currentUser?.isReadyNow));
  }, [currentUser?.isReadyNow]);

  useEffect(() => {
    const onReadyChanged = (ev: Event) => {
      const custom = ev as CustomEvent<{ isReady?: boolean }>;
      if (typeof custom.detail?.isReady === 'boolean') {
        setIsReadyNow(custom.detail.isReady);
      }
      void refreshLiveState();
    };
    window.addEventListener('bunker:ready-changed', onReadyChanged);
    return () => window.removeEventListener('bunker:ready-changed', onReadyChanged);
  }, [refreshLiveState]);

  // Laptop / PC Keyboard shortcuts for 3D camera presets (1-5) and Escape
  useEffect(() => {
    if (viewMode !== '3D') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const map: Record<string, Exclude<CameraPresetId, 'POD_POV'>> = {
        '1': 'VAULT_MACRO',
        '2': 'DUEL_STAGE',
        '3': 'CYBER_PODS',
        '4': 'ZSU_VIP',
        '5': 'AUTOVAR_BAY',
      };
      const target = map[e.key];
      if (target) {
        orbitOffsetRef.current = { yaw: 0, pitch: 0 };
        zoomOffsetRef.current = 0;
        setSelectedSlot(null);
        setHoveredLandmark(null);
        setHoveredSlot(null);
        if (target === 'CYBER_PODS') setPodTierFocus(0);
        setCameraPreset(target);
      } else if (e.key === 'Escape' && selectedSlot) {
        orbitOffsetRef.current = { yaw: 0, pitch: 0 };
        zoomOffsetRef.current = 0;
        setSelectedSlot(null);
        setCameraPreset('CYBER_PODS');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, selectedSlot]);

  const participantBySlotRef = useRef(participantBySlot);
  participantBySlotRef.current = participantBySlot;

  const selectedSlotRef = useRef<number | null>(selectedSlot);
  selectedSlotRef.current = selectedSlot;

  const jarRef = useRef(jar);
  jarRef.current = jar;

  const featuredMatchRef = useRef(featuredMatch);
  featuredMatchRef.current = featuredMatch;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('bunker_3d_quality');
      if (saved === 'AUTO' || saved === 'ULTRA' || saved === 'ECO') {
        setQualityMode(saved);
      }
    } catch {
      // ignore storage access errors
    }
    setQualityLoaded(true);
  }, []);

  const cycleQualityMode = useCallback(() => {
    setQualityMode((prev) => {
      const next: BunkerQualityMode =
        prev === 'AUTO' ? 'ULTRA' : prev === 'ULTRA' ? 'ECO' : 'AUTO';
      try {
        window.localStorage.setItem('bunker_3d_quality', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // ==========================================================================
  // THREE.JS SCULPTED PHOTOREALISTIC BUNKER 1v1 ENGINE (PBR + SHADOWS + BLOOM)
  // ==========================================================================
  useEffect(() => {
    if (viewMode !== '3D' || !qualityLoaded) return;
    const container = mountRef.current;
    if (!container) return;

    return createBunkerScene({
      container,
      videoEl: videoTextureElRef.current,
      maxSlots,
      qualityMode,
      onResolvedQuality: setResolvedQuality,
      initialCamera: {
        pos: targetCamRef.current.pos.clone(),
        look: targetCamRef.current.look.clone(),
        fov: targetCamRef.current.fov,
      },
      getParticipantBySlot: () => participantBySlotRef.current,
      getJar: () => jarRef.current,
      getFeaturedMatch: () => featuredMatchRef.current,
      getCameraGoal: () => targetCamRef.current,
      getSelectedSlot: () => selectedSlotRef.current,
      orbitOffset: orbitOffsetRef,
      zoomOffset: zoomOffsetRef,
      onHoverSlot: setHoveredSlot,
      onHoverLandmark: setHoveredLandmark,
      onRegisterFocusPod: (fn) => {
        focusPodRef.current = fn;
      },
      onRegisterTriggerWalkIn: (fn) => {
        triggerWalkInRef.current = fn;
      },
      onWalkInStatus: setWalkInBanner,
      onSelectPod: (slot, pos, look) => {
        setHoveredSlot(null);
        setHoveredLandmark(null);
        setSelectedSlot(slot);
        setCustomPodCam({ pos, look });
        setCameraPreset('POD_POV');
        setBookingMsg(null);
      },
      onSelectLandmark: (preset) => {
        setHoveredSlot(null);
        setHoveredLandmark(null);
        setSelectedSlot(null);
        setCameraPreset(preset);
      },
    });
  }, [viewMode, maxSlots, qualityMode, qualityLoaded]);

  // Ambient living-arena walk-out on initial load + automatic walk-in on remote SSE pod bookings!
  useEffect(() => {
    if (viewMode !== '3D') return;
    if (knownOccupiedSlotsRef.current === null) {
      const initSet = new Set<number>();
      participants.forEach((p, idx) => {
        initSet.add(p.slotNumber || idx + 1);
      });
      knownOccupiedSlotsRef.current = initSet;
      const candidate =
        participants.find((p) => (p.slotNumber || 0) <= 52) ?? participants[participants.length - 1];
      if (candidate) {
        const slot = candidate.slotNumber || 1;
        const timer = window.setTimeout(() => {
          triggerWalkInRef.current?.(slot, {
            nickname: candidate.nickname,
            isClub: candidate.badge === 'BROTHERS_CLUB',
            followCamera: false,
          });
        }, 850);
        return () => window.clearTimeout(timer);
      }
      return;
    }

    const prevSet = knownOccupiedSlotsRef.current;
    const newlyBooked: Array<{ slot: number; p: Participant }> = [];
    participants.forEach((p, idx) => {
      const s = p.slotNumber || idx + 1;
      if (!prevSet.has(s)) {
        prevSet.add(s);
        newlyBooked.push({ slot: s, p });
      }
    });
    if (newlyBooked.length > 0 && newlyBooked.length <= 4) {
      newlyBooked.slice(0, 2).forEach(({ slot, p }) => {
        triggerWalkInRef.current?.(slot, {
          nickname: p.nickname,
          isClub: p.badge === 'BROTHERS_CLUB',
          followCamera: false,
        });
      });
    }
  }, [participants, viewMode]);

  // ==========================================================================
  // INTERACTIVE ACTIONS (BOOK POD, FAST REGISTER, READY RADAR)
  // ==========================================================================
  async function handleClaimPod(slotNum: number) {
    if (!openTournament) return;
    setBookingBusy(true);
    setBookingMsg(null);
    try {
      const res = await fetch(`/api/tournaments/${openTournament.id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'register', slotNumber: slotNum }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingMsg({ type: 'err', text: data.error || 'Помилка бронювання капсули' });
        return;
      }
      knownOccupiedSlotsRef.current?.add(slotNum);
      setBookingMsg({
        type: 'ok',
        text: `Кібер-капсулу #${formatPodNumber(slotNum)} закріплено за ${data.participant.nickname}!`,
      });
      await refreshLiveState();
      router.refresh();
      setSelectedSlot(null);
      triggerWalkInRef.current?.(slotNum, {
        nickname: data.participant?.nickname || currentUser?.nickname,
        isClub:
          data.participant?.badge === 'BROTHERS_CLUB' ||
          currentUser?.badge === 'BROTHERS_CLUB',
        followCamera: true,
      });
    } finally {
      setBookingBusy(false);
    }
  }

  async function handleFastRegisterAndClaim(e: React.FormEvent, slotNum: number) {
    e.preventDefault();
    if (!openTournament) return;
    setBookingBusy(true);
    setBookingMsg(null);
    try {
      const authRes = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fast_register',
          eaId: fastEaId,
          nickname: fastEaId,
          platform: fastPlatform,
          telegram: fastTelegram,
          password: fastPassword,
        }),
      });
      const authData = await authRes.json();
      if (!authRes.ok) {
        setBookingMsg({ type: 'err', text: authData.error || 'Помилка швидкої реєстрації' });
        return;
      }

      const bookRes = await fetch(`/api/tournaments/${openTournament.id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'register', slotNumber: slotNum }),
      });
      const bookData = await bookRes.json();
      if (!bookRes.ok) {
        setBookingMsg({ type: 'err', text: bookData.error || 'Помилка бронювання слоту' });
        return;
      }

      knownOccupiedSlotsRef.current?.add(slotNum);
      setBookingMsg({
        type: 'ok',
        text: `Вітаємо в Бункері! Капсулу #${formatPodNumber(slotNum)} заброньовано!`,
      });
      await refreshLiveState();
      router.refresh();
      setSelectedSlot(null);
      triggerWalkInRef.current?.(slotNum, {
        nickname: bookData.participant?.nickname || fastEaId,
        isClub: /^BRS_/i.test(fastEaId),
        followCamera: true,
      });
    } finally {
      setBookingBusy(false);
    }
  }

  async function handleToggleReady() {
    if (!currentUser) {
      const radarEl = document.getElementById('console-radar');
      if (radarEl) {
        radarEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.dispatchEvent(new CustomEvent('bunker:open-auth', { detail: { tab: 'register' } }));
      }
      return;
    }
    setReadyBusy(true);
    try {
      const res = await fetch('/api/matchmaking/ready', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isReadyNow ? 'clear' : 'ready',
          durationMinutes: 60,
          note: 'Біля консолі • Готовий до матчу в Бункері!',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        const nextReady = Boolean(data.isReadyNow);
        setIsReadyNow(nextReady);
        if (data.readyPlayers) setReadyPlayers(data.readyPlayers);
        window.dispatchEvent(
          new CustomEvent('bunker:ready-changed', {
            detail: { isReady: nextReady },
          })
        );
      }
    } finally {
      setReadyBusy(false);
    }
  }

  const selectedOccupant = selectedSlot ? participantBySlot.get(selectedSlot) ?? null : null;
  const hoveredOccupant = hoveredSlot ? participantBySlot.get(hoveredSlot) ?? null : null;
  const openPodsLeft = Math.max(0, maxSlots - participants.length);

  return (
    <div className="space-y-8 sm:space-y-12 pb-14">
      {/* Hidden HTML5 Video feeding Desktop Three.js Jumbotron VideoTexture (lazy preload so mobile saves 2.4MB & 0 H.264 CPU decode!) */}
      <video
        ref={videoTextureElRef}
        src={BUNKER_MEDIA.heroVideo}
        muted
        loop
        playsInline
        preload="none"
        hidden
        className="hidden"
      />

      {/* =====================================================================
          1. SPATIAL 3D CYBER-BUNKER STAGE (OR FULL VIDEO SHOWCASE HERO)
      ===================================================================== */}
      <section className="!mt-0 relative mx-auto max-w-[1720px] px-2.5 sm:px-6 pt-1.5 md:pt-16 pb-9 md:pb-0">
        <div className="relative h-[calc(100dvh-140px)] md:h-[calc(100dvh-94px)] min-h-[440px] sm:min-h-[500px] max-h-[880px] w-full overflow-hidden rounded-[26px] sm:rounded-[34px] border border-amber-400/25 bg-[#070B13] shadow-[0_30px_90px_rgba(0,0,0,0.85)]">
          {viewMode === '3D' ? (
            <div key="bunker-stage-3d" ref={mountRef} className="h-full w-full select-none" />
          ) : (
            /* Rich Full-Bleed Looping Video Showcase Mode */
            <div key="bunker-stage-media" className="relative h-full w-full overflow-hidden">
              <video
                src={BUNKER_MEDIA.heroVideo}
                poster={BUNKER_MEDIA.heroPoster}
                autoPlay
                loop
                muted
                playsInline
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#04060B] via-[#04060B]/35 to-transparent" />

              <div className="absolute inset-x-3 bottom-14 sm:inset-x-6 sm:bottom-24 md:inset-x-12 md:bottom-28 grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-6 items-end">
                <div className="lg:col-span-7 space-y-1.5 sm:space-y-4">
                  <span className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-amber-400/45 bg-[#050811]/90 px-2.5 sm:px-4 py-1 sm:py-1.5 text-[10px] sm:text-xs font-extrabold text-amber-300">
                    <Film className="h-3.5 w-3.5 shrink-0" />
                    <span>BUNKER 1v1 • ПІДЗЕМНА КІБЕР-АРЕНА УКРАЇНИ</span>
                  </span>
                  <h1 className="font-display text-xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.08] drop-shadow-2xl">
                    Онлайн-дуелі <span className="text-amber-300">1 на 1</span> у стилі закритого Кібер-Бункера
                  </h1>
                  <p className="hidden sm:block max-w-2xl text-sm sm:text-base text-slate-200 leading-relaxed">
                    Швейцарська система Ліги Чемпіонів та серії BO3, фото-сканер результатів{' '}
                    <strong className="text-emerald-300">Gemini Vision Auto-VAR</strong>, живий радар суперників біля консолі та 100% підтримка ЗСУ.
                  </p>
                </div>

                {featuredMatch && (
                  <div className="lg:col-span-5 rounded-[20px] sm:rounded-[28px] border border-white/20 bg-[#070B16]/95 p-3 sm:p-5 md:backdrop-blur-2xl shadow-2xl space-y-2 sm:space-y-3.5">
                    <div className="flex items-center justify-between text-[11px] sm:text-xs">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-[#FF7A5C]">
                        <Radio className="h-3.5 w-3.5 animate-pulse" />
                        <span>ГОЛОВНА ДУЕЛЬ БУНКЕРА</span>
                      </span>
                      <span className="font-mono text-[10px] sm:text-[11px] text-slate-300">
                        {featuredMatch.playoffRound || `Тур ${featuredMatch.roundNumber}`} • {featuredMatch.seriesFormat}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar
                          nickname={featuredMatch.player1?.nickname || 'P1'}
                          badge={featuredMatch.player1?.badge}
                          eloRating={featuredMatch.player1?.eloRating}
                          isReadyNow={featuredMatch.player1?.isReadyNow}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
                            {featuredMatch.player1?.nickname}
                          </div>
                          <div className="font-mono text-[10px] sm:text-[11px] text-amber-300">
                            ELO {featuredMatch.player1?.eloRating}
                          </div>
                        </div>
                      </div>

                      <div className="px-2.5 py-1 rounded-xl bg-white/10 font-mono text-xs sm:text-base font-black text-white shrink-0">
                        VS
                      </div>

                      <div className="flex items-center gap-2 min-w-0 text-right">
                        <div className="min-w-0">
                          <div className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
                            {featuredMatch.player2?.nickname}
                          </div>
                          <div className="font-mono text-[10px] sm:text-[11px] text-emerald-300">
                            ELO {featuredMatch.player2?.eloRating}
                          </div>
                        </div>
                        <PlayerAvatar
                          nickname={featuredMatch.player2?.nickname || 'P2'}
                          badge={featuredMatch.player2?.badge}
                          eloRating={featuredMatch.player2?.eloRating}
                          isReadyNow={featuredMatch.player2?.isReadyNow}
                          size="sm"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setModalMatch(featuredMatch)}
                      className="w-full rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] py-2 sm:py-2.5 text-xs font-black text-[#050811] transition hover:brightness-110"
                    >
                      Відкрити Кімнату Матчу & AI Auto-VAR →
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TOP SPATIAL HUD BAR (Single compact horizontal row on mobile; valid /95 dark glass + zero mobile backdrop-blur!) */}
          <div className="pointer-events-none absolute inset-x-2.5 sm:inset-x-4 top-2.5 sm:top-4 z-20 flex items-center justify-between gap-1.5 sm:gap-3">
            {/* Left: Mode Switcher (crest hidden on mobile to prevent double-logo overlap with Navbar) */}
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-[#050811]/95 md:bg-[#050811]/85 p-1 sm:p-1.5 sm:pr-3 md:backdrop-blur-2xl shadow-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={BUNKER_MEDIA.crestPng}
                alt="BUNKER FC 1v1"
                className="hidden sm:block h-9 w-9 object-contain"
              />
              <div className="hidden md:block pr-2">
                <div className="font-display text-xs font-black tracking-tight text-white leading-none">
                  BUNKER <span className="text-amber-300">1v1</span>
                </div>
                <div className="text-[10px] font-mono text-emerald-300">
                  CYBER VAULT OS 2.0
                </div>
              </div>

              <div className="flex rounded-full bg-white/[0.07] p-0.5 border border-white/10">
                <button
                  type="button"
                  onClick={() => setViewMode('3D')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-[11px] font-extrabold transition flex items-center gap-1 sm:gap-1.5 ${
                    viewMode === '3D'
                      ? 'bg-amber-400 text-[#050811]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <Orbit className="h-3.5 w-3.5 shrink-0" />
                  <span className="sm:hidden">3D</span>
                  <span className="hidden sm:inline">3D Бункер</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('MEDIA')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-[11px] font-extrabold transition flex items-center gap-1 sm:gap-1.5 ${
                    viewMode === 'MEDIA'
                      ? 'bg-amber-400 text-[#050811]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <Film className="h-3.5 w-3.5 shrink-0" />
                  <span className="sm:hidden">Відео</span>
                  <span className="hidden sm:inline">Відео-Вітрина</span>
                </button>
              </div>
            </div>

            {/* Right: 3D Graphics RAM Mode + Live Ready Toggle + Live Monobank ZSU Pill */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
              {viewMode === '3D' && (
                <button
                  type="button"
                  onClick={cycleQualityMode}
                  title="Режим 3D-графіки: Авто адаптується під ОЗП та GPU, Еко економить оперативну пам’ять, Ультра вмикає повне сяйво Bloom"
                  className={`rounded-full px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-extrabold md:backdrop-blur-2xl border transition flex items-center gap-1 sm:gap-1.5 shadow-xl ${
                    qualityMode === 'ULTRA'
                      ? 'bg-amber-400/20 text-amber-200 border-amber-400/45 hover:bg-amber-400/30'
                      : qualityMode === 'ECO'
                        ? 'bg-emerald-400/20 text-emerald-200 border-emerald-400/45 hover:bg-emerald-400/30'
                        : 'bg-[#050811]/95 md:bg-[#050811]/85 text-sky-200 border-sky-400/35 hover:border-sky-300'
                  }`}
                >
                  <Gauge className="h-3.5 w-3.5 shrink-0" />
                  <span className="sr-only sm:not-sr-only">
                    {qualityMode === 'AUTO'
                      ? `Графіка: Авто (${resolvedQuality === 'ECO' ? 'Еко RAM' : 'Ультра'})`
                      : qualityMode === 'ULTRA'
                        ? 'Графіка: Ультра'
                        : 'Графіка: Еко RAM'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={readyBusy}
                onClick={handleToggleReady}
                className={`rounded-full px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-extrabold md:backdrop-blur-2xl border transition flex items-center gap-1.5 sm:gap-2 ${
                  isReadyNow
                    ? 'bg-emerald-400 text-[#04100B] border-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.45)]'
                    : 'bg-[#050811]/95 md:bg-[#050811]/85 text-white border-white/15 hover:border-emerald-400/50'
                }`}
              >
                <span
                  className={`h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full shrink-0 ${
                    isReadyNow ? 'bg-[#04100B]' : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                <span className="sm:hidden">{isReadyNow ? 'Готовий' : `Онлайн (${readyPlayers.length})`}</span>
                <span className="hidden sm:inline">
                  {isReadyNow
                    ? 'Я біля консолі ЗАРАЗ'
                    : `На консолі (${readyPlayers.length})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('bunker:open-jar'))}
                className="rounded-full border border-amber-400/40 bg-[#050811]/95 md:bg-[#050811]/90 px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-extrabold text-white md:backdrop-blur-2xl transition hover:border-amber-300 flex items-center gap-1.5 sm:gap-2 shadow-xl"
              >
                <UaFlag className="h-3 w-4 shrink-0" />
                <span className="hidden md:inline text-slate-300">Банка ЗСУ:</span>
                <span className="font-mono text-amber-300 whitespace-nowrap">
                  {jar.balanceUah.toLocaleString('uk-UA')} ₴
                </span>
              </button>
            </div>
          </div>

          {/* LIVE 3D WALK-IN BROADCAST TOAST */}
          {viewMode === '3D' && walkInBanner && (
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-16 sm:top-20 z-20 max-w-[92vw] rounded-full border border-amber-400/55 bg-[#060913]/95 px-4 py-1.5 text-[11px] sm:text-xs font-extrabold text-amber-200 shadow-2xl md:backdrop-blur-xl flex items-center gap-2 truncate">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
              <span className="truncate">
                {walkInBanner.nickname} виходить у зал → Капсула #{formatPodNumber(walkInBanner.slot)} (Ярус {walkInBanner.tier})
              </span>
            </div>
          )}

          {/* CONTEXTUAL FLOATING CARD FOR ZSU TROPHY SHRINE OR AI AUTO-VAR BAY */}
          {viewMode === '3D' && !selectedSlot && cameraPreset === 'ZSU_VIP' && (
            <div className="pointer-events-auto absolute inset-x-2.5 bottom-14 sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-20 z-20 sm:w-80 overflow-hidden rounded-2xl sm:rounded-3xl border border-amber-400/40 bg-[#060913]/95 md:bg-[#060913]/90 p-3 sm:p-4 md:backdrop-blur-2xl shadow-2xl space-y-1.5 sm:space-y-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">
                🎖️ Броньована Вітрина • Project Ukraine
              </div>
              <div className="text-xs sm:text-sm font-black text-white">
                Пам’ятна нагорода від воїнів ЗСУ
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 leading-snug sm:leading-relaxed">
                Зібрано <strong className="text-emerald-300">{jar.balanceUah.toLocaleString('uk-UA')} ₴</strong>. Кожен донат оновлює 360° табло Бункера та відкриває шеврон «Меценат ЗСУ».
              </p>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('bunker:open-jar'))}
                className="w-full rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] py-2 sm:py-2.5 text-xs font-black text-[#050811]"
              >
                Поповнити Банку / QR-код →
              </button>
            </div>
          )}

          {viewMode === '3D' && !selectedSlot && cameraPreset === 'AUTOVAR_BAY' && (
            <div className="pointer-events-auto absolute inset-x-2.5 bottom-14 sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-20 z-20 sm:w-80 overflow-hidden rounded-2xl sm:rounded-3xl border border-emerald-400/40 bg-[#060913]/95 md:bg-[#060913]/90 p-3 sm:p-4 md:backdrop-blur-2xl shadow-2xl space-y-1.5 sm:space-y-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300">
                🤖 Термінал Арбітражу • Gemini Vision OCR
              </div>
              <div className="text-xs sm:text-sm font-black text-white">
                Пульт AI Auto-VAR Бункера
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 leading-snug sm:leading-relaxed">
                Скиньте фото фінального свистка — ШІ автоматично зчитає голи, пенальті, xG та володіння м’ячем.
              </p>
              <button
                type="button"
                onClick={() =>
                  currentUser && activeUserMatch
                    ? setModalMatch(activeUserMatch)
                    : setAutoVarDemoOpen(true)
                }
                className="w-full rounded-full bg-emerald-400 py-2 sm:py-2.5 text-xs font-black text-[#04100B] hover:brightness-110 transition"
              >
                {currentUser && activeUserMatch
                  ? 'Відкрити сканер матчу →'
                  : 'Випробувати AI Auto-VAR (Демо) →'}
              </button>
            </div>
          )}

          {/* HOVER TOOLTIP OVER 3D CYBER-POD */}
          {viewMode === '3D' && hoveredSlot && !selectedSlot && (
            <div className="pointer-events-none hidden sm:block absolute left-6 top-20 z-20 rounded-2xl border border-amber-400/40 bg-[#060913]/95 p-3.5 backdrop-blur-xl shadow-2xl max-w-xs">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                Бойова Кібер-Капсула #{formatPodNumber(hoveredSlot)} • Ярус {getPodTierNumber(hoveredSlot)}
              </div>
              {hoveredOccupant ? (
                <div className="mt-2 flex items-center gap-2.5">
                  <PlayerAvatar
                    nickname={hoveredOccupant.nickname}
                    badge={hoveredOccupant.badge}
                    eloRating={hoveredOccupant.eloRating}
                    isReadyNow={hoveredOccupant.isReadyNow}
                    size="sm"
                  />
                  <div>
                    <div className="text-xs font-extrabold text-white">
                      {hoveredOccupant.nickname}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      ELO {hoveredOccupant.eloRating} • {hoveredOccupant.platform}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-1 text-xs font-bold text-emerald-300">
                  ⚡ Вільна капсула ({openPodsLeft} із {maxSlots} вільно) — натисніть, щоб сісти за монітор!
                </div>
              )}
            </div>
          )}

          {viewMode === '3D' && hoveredLandmark && !hoveredSlot && !selectedSlot && (
            <div className="pointer-events-none hidden sm:block absolute left-6 top-20 z-20 rounded-2xl border border-amber-400/40 bg-[#060913]/95 px-4 py-2.5 backdrop-blur-xl shadow-2xl max-w-sm">
              <div className="text-xs font-extrabold text-amber-300">
                {hoveredLandmark}
              </div>
            </div>
          )}

          {/* SELECTED 1ST-PERSON CYBER-POD POV DRAWER (Compact Bottom Sheet on mobile so 3D monitor & DualSense shine above!) */}
          {viewMode === '3D' && selectedSlot && (
            <div className="absolute inset-x-2.5 bottom-12 sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-20 z-30 sm:w-[calc(100%-2rem)] sm:max-w-sm max-h-[48%] sm:max-h-none overflow-y-auto no-scrollbar rounded-[22px] sm:rounded-[28px] border border-amber-400/40 bg-[#060913]/95 md:bg-[#060913]/90 shadow-[0_28px_80px_rgba(0,0,0,0.92)] md:backdrop-blur-2xl">
              {/* Desktop Cover Photo Header */}
              <div className="hidden sm:block relative h-32 w-full overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={BUNKER_MEDIA.podPov}
                  alt="Кібер-капсула Бункера 1v1"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-[#060913]/45 to-transparent" />
                <button
                  type="button"
                  onClick={() => {
                    orbitOffsetRef.current = { yaw: 0, pitch: 0 };
                    setSelectedSlot(null);
                    setCameraPreset('CYBER_PODS');
                  }}
                  className="absolute right-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-bold text-white border border-white/15 hover:bg-white/15"
                >
                  ✕ Назад у зал
                </button>
                <div className="absolute bottom-2.5 left-4">
                  <span className="rounded-full bg-amber-400 px-2.5 py-0.5 font-mono text-[10px] font-black text-black">
                    КАПСУЛА #{formatPodNumber(selectedSlot)} • ЯРУС {getPodTierNumber(selectedSlot)} • POV ГРАВЦЯ
                  </span>
                </div>
              </div>

              {/* Compact Mobile Top Bar */}
              <div className="flex sm:hidden items-center justify-between gap-2 px-3 pt-2.5 pb-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-black text-black">
                    #{formatPodNumber(selectedSlot)} • ЯРУС {getPodTierNumber(selectedSlot)}
                  </span>
                  {!selectedOccupant && (
                    <span className="text-[11px] font-bold text-slate-300 truncate">
                      Вільно {openPodsLeft} із {maxSlots}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    orbitOffsetRef.current = { yaw: 0, pitch: 0 };
                    setSelectedSlot(null);
                    setCameraPreset('CYBER_PODS');
                  }}
                  className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white border border-white/15"
                >
                  ✕ Назад
                </button>
              </div>

              <div className="p-3 sm:p-5 space-y-2 sm:space-y-3.5">
                {selectedOccupant ? (
                  <>
                    <div className="flex items-center gap-3">
                      <PlayerAvatar
                        nickname={selectedOccupant.nickname}
                        badge={selectedOccupant.badge}
                        eloRating={selectedOccupant.eloRating}
                        isReadyNow={selectedOccupant.isReadyNow}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <div className="font-display text-base sm:text-lg font-black text-white truncate">
                          {selectedOccupant.nickname}
                        </div>
                        <div className="text-xs text-slate-300">
                          {selectedOccupant.city} • {selectedOccupant.platform} • ELO{' '}
                          <strong className="text-amber-300">{selectedOccupant.eloRating}</strong>
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Link
                        href={`/players/${encodeURIComponent(selectedOccupant.nickname)}`}
                        className="block w-full rounded-full bg-white/10 hover:bg-white/15 border border-white/15 py-2 sm:py-2.5 text-center text-xs font-extrabold text-white transition"
                      >
                        Відкрити Паспорт Гравця →
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          const slot = selectedSlot;
                          const nick = selectedOccupant.nickname;
                          const isClub = selectedOccupant.badge === 'BROTHERS_CLUB';
                          orbitOffsetRef.current = { yaw: 0, pitch: 0 };
                          setSelectedSlot(null);
                          triggerWalkInRef.current?.(slot, {
                            nickname: nick,
                            isClub,
                            followCamera: true,
                          });
                        }}
                        className="w-full rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 py-2 text-xs font-extrabold text-amber-200 transition inline-flex items-center justify-center gap-1.5"
                      >
                        <Play className="h-3.5 w-3.5 shrink-0" />
                        <span>Показати вихід гравця на місце</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="hidden sm:block">
                      <h3 className="font-display text-base sm:text-lg font-black text-white">
                        Вільна бойова капсула #{formatPodNumber(selectedSlot)}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5">
                        {openTournament?.title || 'Благодійний Турнір #2 • Swiss ЛЧ'} (вільно {openPodsLeft} із {maxSlots})
                      </p>
                    </div>

                    {bookingMsg && (
                      <div
                        className={`rounded-xl p-2 text-xs font-bold ${
                          bookingMsg.type === 'ok'
                            ? 'bg-emerald-400/15 text-emerald-200 border border-emerald-400/35'
                            : 'bg-rose-500/15 text-rose-200 border border-rose-500/35'
                        }`}
                      >
                        {bookingMsg.text}
                      </div>
                    )}

                    {currentUser ? (
                      myBookedParticipant ? (
                        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-2.5 sm:p-3 text-xs text-emerald-200">
                          Ви вже зайняли капсулу{' '}
                          <strong>#{formatPodNumber(myBookedParticipant.slotNumber)}</strong> у цьому турнірі!
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={bookingBusy}
                          onClick={() => handleClaimPod(selectedSlot)}
                          className="w-full rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] py-2.5 sm:py-3 text-xs font-black text-[#050811] shadow-[0_10px_25px_rgba(245,196,81,0.35)] transition hover:brightness-110"
                        >
                          {bookingBusy
                            ? 'Закріплення капсули...'
                            : `⚡ Зайняти Капсулу #${formatPodNumber(selectedSlot)} (${currentUser.nickname})`}
                        </button>
                      )
                    ) : (
                      <form
                        onSubmit={(e) => handleFastRegisterAndClaim(e, selectedSlot)}
                        className="space-y-1.5 sm:space-y-2"
                      >
                        <div className="text-[11px] font-bold text-amber-300">
                          Швидка бронь Капсули #{formatPodNumber(selectedSlot)} за 15 сек:
                        </div>
                        <input
                          type="text"
                          required
                          value={fastEaId}
                          onChange={(e) => setFastEaId(e.target.value)}
                          placeholder="Ваш EA ID / ігровий нікнейм"
                          className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 sm:py-2 text-xs text-white"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['PS5', 'PC', 'XBOX'] as const).map((pl) => (
                            <button
                              key={pl}
                              type="button"
                              onClick={() => setFastPlatform(pl)}
                              className={`rounded-lg py-1 sm:py-1.5 text-[11px] font-extrabold border ${
                                fastPlatform === pl
                                  ? 'bg-amber-400 text-black border-amber-300'
                                  : 'bg-white/5 text-slate-300 border-white/10'
                              }`}
                            >
                              {pl}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                          <input
                            type="text"
                            required
                            value={fastTelegram}
                            onChange={(e) => setFastTelegram(e.target.value)}
                            placeholder="@telegram"
                            className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 sm:py-2 text-xs text-white"
                          />
                          <input
                            type="password"
                            required
                            minLength={5}
                            value={fastPassword}
                            onChange={(e) => setFastPassword(e.target.value)}
                            placeholder="Пароль (5+ симв.)"
                            className="w-full rounded-xl border border-white/15 bg-black/60 px-3 py-1.5 sm:py-2 text-xs text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={bookingBusy}
                          className="w-full rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] py-2 sm:py-2.5 text-xs font-black text-[#050811]"
                        >
                          {bookingBusy
                            ? 'Створення профілю...'
                            : `Забронювати Капсулу #${formatPodNumber(selectedSlot)}`}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            window.dispatchEvent(
                              new CustomEvent('bunker:open-auth', { detail: { tab: 'login' } })
                            )
                          }
                          className="w-full py-1.5 text-[11px] font-bold text-slate-300 hover:text-amber-300 transition-colors text-center"
                        >
                          Вже маю БУНКЕР ID — Увійти
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* BOTTOM ASCENTA-STYLE OBSIDIAN DYNAMIC ISLAND (Hidden when Video Showcase mode is active!) */}
          {viewMode === '3D' && (
            <div className="pointer-events-none absolute inset-x-2 sm:inset-x-3 bottom-2.5 sm:bottom-4 z-20 flex flex-col items-center gap-1.5 sm:gap-2">
              {!selectedSlot && cameraPreset === 'CYBER_PODS' ? (
                <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-full border border-sky-400/30 bg-[#050811]/95 md:bg-[#050811]/90 p-1 shadow-xl md:backdrop-blur-xl">
                  <button
                    type="button"
                    aria-label="Огляд лівого крила"
                    onClick={() => {
                      orbitOffsetRef.current = {
                        ...orbitOffsetRef.current,
                        yaw: orbitOffsetRef.current.yaw - 0.42,
                      };
                    }}
                    className="shrink-0 w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 text-slate-200 flex items-center justify-center"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  {(
                    [
                      { idx: 0, short: 'Усі 128' },
                      { idx: 1, short: 'Ярус 1' },
                      { idx: 2, short: 'Ярус 2' },
                      { idx: 3, short: 'Ярус 3' },
                      { idx: 4, short: 'Ярус 4' },
                    ] as const
                  ).map(({ idx, short }) => {
                    const activeTier = podTierFocus === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          orbitOffsetRef.current = { yaw: 0, pitch: 0 };
                          setPodTierFocus(idx);
                        }}
                        className={`shrink-0 rounded-full px-2.5 sm:px-3 py-1 text-[10px] sm:text-[11px] font-extrabold transition ${
                          activeTier
                            ? 'bg-sky-400 text-[#041019] shadow'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="sm:hidden">{short}</span>
                        <span className="hidden sm:inline">{POD_TIER_CAMERAS[idx].label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-label="Огляд правого крила"
                    onClick={() => {
                      orbitOffsetRef.current = {
                        ...orbitOffsetRef.current,
                        yaw: orbitOffsetRef.current.yaw + 0.42,
                      };
                    }}
                    className="shrink-0 w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 text-slate-200 flex items-center justify-center"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCapsuleGridOpen(true)}
                    className="shrink-0 rounded-full px-2.5 sm:px-3 py-1 bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-[10px] sm:text-[11px] font-extrabold text-amber-200 inline-flex items-center gap-1"
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span>Список #001–128</span>
                  </button>
                </div>
              ) : (
                !selectedSlot &&
                cameraPreset !== 'ZSU_VIP' &&
                cameraPreset !== 'AUTOVAR_BAY' && (
                  <div className="text-[10px] sm:text-[11px] font-medium text-slate-200 bg-[#050811]/90 px-3 py-1 rounded-full border border-white/15 md:backdrop-blur-md">
                    <span className="sm:hidden">Свайп убік — огляд 360° • Тап на капсулу — бронь</span>
                    <span className="hidden sm:inline">
                      Обертайте студію мишкою / пальцем на 360° або клікніть на будь-яку зі 128 Кібер-Капсул (#01–#128)
                    </span>
                  </div>
                )
              )}

              <div className="pointer-events-auto flex max-w-full items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar rounded-full border border-amber-400/30 bg-[#050811]/95 md:bg-[#050811]/90 p-1 sm:p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.9)] md:backdrop-blur-2xl">
                {(
                  [
                    { id: 'VAULT_MACRO', label: 'Зал Бункера', shortLabel: 'Зал', icon: Compass },
                    { id: 'DUEL_STAGE', label: 'Дуель 1v1', shortLabel: '1v1', icon: Swords },
                    {
                      id: 'CYBER_PODS',
                      label: `Капсули (${openPodsLeft} вільно)`,
                      shortLabel: `Капсули`,
                      icon: Gamepad2,
                    },
                    { id: 'ZSU_VIP', label: 'Трофей ЗСУ', shortLabel: 'Трофей', icon: Trophy },
                    { id: 'AUTOVAR_BAY', label: 'AI Auto-VAR', shortLabel: 'VAR', icon: Camera },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = cameraPreset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        orbitOffsetRef.current = { yaw: 0, pitch: 0 };
                        zoomOffsetRef.current = 0;
                        setHoveredLandmark(null);
                        setHoveredSlot(null);
                        setViewMode('3D');
                        setSelectedSlot(null);
                        if (item.id === 'CYBER_PODS' && cameraPreset !== 'CYBER_PODS') {
                          setPodTierFocus(0);
                        }
                        setCameraPreset(item.id);
                      }}
                      className={`shrink-0 rounded-full px-2 sm:px-3.5 py-1.5 sm:py-2 text-[10.5px] sm:text-xs font-extrabold transition flex items-center gap-1 sm:gap-1.5 ${
                        active
                          ? 'bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#050811] shadow-md'
                          : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="sm:hidden">{item.shortLabel}</span>
                      <span className="hidden sm:inline">{item.label}</span>
                    </button>
                  );
                })}
                {myBookedParticipant && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('3D');
                      setTimeout(() => focusPodRef.current?.(myBookedParticipant.slotNumber), 30);
                    }}
                    title="Перелетіти 3D-камерою до моєї капсули"
                    className="shrink-0 rounded-full px-2.5 sm:px-3 py-1.5 sm:py-2 text-[10.5px] sm:text-xs font-extrabold bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/40 text-emerald-200 inline-flex items-center gap-1 transition"
                  >
                    <Crosshair className="h-3.5 w-3.5 shrink-0" />
                    <span>#{formatPodNumber(myBookedParticipant.slotNumber)}</span>
                  </button>
                )}
                <div className="hidden sm:flex items-center gap-0.5 pl-1 border-l border-white/10">
                  <button
                    type="button"
                    aria-label="Наблизити 3D-камеру"
                    onClick={() => {
                      zoomOffsetRef.current = Math.max(-12, zoomOffsetRef.current - 4);
                    }}
                    className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 text-slate-200 flex items-center justify-center"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Віддалити 3D-камеру"
                    onClick={() => {
                      zoomOffsetRef.current = Math.min(14, zoomOffsetRef.current + 4);
                    }}
                    className="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 text-slate-200 flex items-center justify-center"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          2. RICH VISUAL BENTO SHOWCASE (PHOTOS + VIDEOS + LIVE DATA)
      ===================================================================== */}
      <section className="mx-auto max-w-[1600px] px-4 sm:px-8 lg:px-12 space-y-10">
        {/* A. LIVE TOURNAMENT CINEMA CARDS WITH FULL-BLEED 4K BUNKER KEY-ART */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {tournaments.slice(0, 3).map((t) => {
            const artUrl = getTournamentKeyArt(t);
            const isLive = t.status === 'PLAYOFF' || t.status === 'GROUP_STAGE';
            const count = t.participantCount ?? 0;
            const completedM = t.completedMatchCount ?? 0;
            const totalM = Math.max(1, t.totalMatchCount ?? 1);
            const progressPct = isLive
              ? Math.min(100, Math.round((completedM / totalM) * 100))
              : Math.min(100, Math.round((count / t.maxPlayers) * 100));

            return (
              <Link
                key={t.id}
                href={`/tournaments/${t.slug}`}
                className="group relative flex flex-col justify-end overflow-hidden rounded-[30px] border border-white/15 bg-[#070A12] min-h-[340px] p-6 shadow-2xl transition-all duration-300 hover:-translate-y-1.5 hover:border-amber-400/60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={artUrl}
                  alt={t.title}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#04060C] via-[#04060C]/80 to-black/20" />

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    t.cupType === 'ANNUAL' || t.status === 'REGISTRATION'
                      ? BUNKER_MEDIA.trophyGoldPng
                      : BUNKER_MEDIA.trophyEmeraldPng
                  }
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute right-4 top-4 h-20 w-20 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)] transition-transform duration-500 group-hover:scale-110"
                />

                <div className="relative z-10 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {isLive ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C39] px-3 py-1 text-[11px] font-black text-white shadow-lg">
                        <Radio className="h-3 w-3 animate-pulse" />
                        <span>ПЛЕЙ-ОФФ LIVE</span>
                      </span>
                    ) : t.cupType === 'ANNUAL' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-amber-400/50 px-3 py-1 text-[11px] font-black text-amber-200">
                        <Trophy className="h-3 w-3 text-amber-300" />
                        <span>ВІДБІР ЗА РЕЙТИНГОМ ТОП-16</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black text-[#050811]">
                        <Sparkles className="h-3 w-3" />
                        <span>ВІДКРИТО КАПСУЛИ</span>
                      </span>
                    )}
                    <span className="rounded-full border border-white/20 bg-black/60 px-2.5 py-1 font-mono text-[10px] font-bold text-slate-200 backdrop-blur-md">
                      {t.format === 'UCL_SWISS' ? 'SWISS ЛЧ' : 'ГРУПИ 2 КОЛА'} • {t.finalSeriesFormat}
                    </span>
                  </div>

                  <h2 className="font-display text-xl sm:text-2xl font-black text-white leading-tight group-hover:text-amber-300 transition-colors">
                    {t.title}
                  </h2>
                  <p className="text-xs text-slate-300 line-clamp-2">
                    {t.subtitle}
                  </p>

                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-slate-300">
                        {isLive
                          ? 'Зіграно матчів'
                          : t.cupType === 'ANNUAL'
                            ? 'Квота чемпіонів і ТОП-16'
                            : 'Зайнято кібер-капсул'}
                      </span>
                      <span className="font-extrabold text-white">
                        {isLive
                          ? `${completedM} / ${t.totalMatchCount ?? 0} (${progressPct}%)`
                          : `${count} / ${t.maxPlayers}`}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-300"
                        style={{
                          width: `${progressPct === 0 ? 0 : Math.max(4, progressPct)}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between text-xs font-extrabold text-amber-300">
                    <span>
                      {isLive
                        ? 'Дивитись сітку та матчі'
                        : t.cupType === 'ANNUAL'
                          ? 'Умови кваліфікації ТОП-16'
                          : 'Обрати капсулу та грати'}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* B. CINEMATIC FEATURE SHOWCASE: AI AUTO-VAR VIDEO + ZSU TROPHY VAULT + CONSOLE RADAR */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 relative overflow-hidden rounded-[30px] border border-emerald-400/30 bg-[#070B14] min-h-[330px] p-6 flex flex-col justify-between shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={BUNKER_MEDIA.autoVar}
              alt="AI Auto-VAR Scanner"
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-65"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050811] via-[#050811]/75 to-black/30" />

            <div className="relative z-10 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-400/15 px-3 py-1 text-[11px] font-extrabold text-emerald-300 backdrop-blur-md">
                <Bot className="h-3.5 w-3.5" />
                <span>GEMINI VISION OCR • AUTO-VAR</span>
              </span>
              <span className="font-mono text-[11px] font-bold text-amber-300">
                SHA-256 ANTI-CHEAT
              </span>
            </div>

            <div className="relative z-10 space-y-3 mt-24">
              <h3 className="font-display text-2xl font-black text-white">
                AI Auto-VAR: сфотографуй екран ТБ — рахунок та xG внесуться самі
              </h3>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Ніякого ручного вводу: комп’ютерний зір зчитує голи, пенальті,{' '}
                <strong className="text-emerald-300">Expected Goals (xG)</strong>, удари та володіння, а у спірних дисконектах виносить офіційний вердикт за регламентом БУНКЕР UA.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setAutoVarDemoOpen(true)}
                  className="rounded-full bg-emerald-400 px-5 py-2.5 text-xs font-black text-[#04100B] transition hover:brightness-110 inline-flex items-center gap-1.5"
                >
                  <Camera className="h-4 w-4" />
                  <span>Випробувати AI Auto-VAR</span>
                </button>
                <Link
                  href="/tma"
                  className="rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-extrabold text-white backdrop-blur-md hover:bg-white/15"
                >
                  Мобільний Пульт
                </Link>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 relative overflow-hidden rounded-[30px] border border-amber-400/35 bg-[#070B14] min-h-[330px] p-6 flex flex-col justify-between shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={BUNKER_MEDIA.zsuTrophy}
              alt="Нагорода від воїнів ЗСУ"
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-75"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050811] via-[#050811]/70 to-black/25" />

            <div className="relative z-10 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-black/65 px-3 py-1 text-[11px] font-extrabold text-amber-300 backdrop-blur-md">
                <UaFlag className="h-3 w-4" />
                <span>PROJECT UKRAINE • 100% ЗСУ</span>
              </span>
              <span className="font-mono text-sm font-black text-emerald-400">
                {jar.balanceUah.toLocaleString('uk-UA')} ₴
              </span>
            </div>

            <div className="relative z-10 space-y-3 mt-24">
              <h3 className="font-display text-2xl font-black text-white">
                Пам’ятний трофей від воїнів ЗСУ 🎖️
              </h3>
              <p className="text-xs text-slate-200 leading-relaxed">
                Кожен донат підсвічується на 360° LED-стрічці Бункера та відкриває шеврон{' '}
                <strong className="text-amber-300">МЕЦЕНАТ ЗСУ</strong> у вашому паспорті гравця.
              </p>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('bunker:open-jar'))}
                className="w-full rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] py-3 text-xs font-black text-[#050811] shadow-lg transition hover:brightness-110"
              >
                Відкрити Живу Банку &amp; QR-код →
              </button>
            </div>
          </div>

          <div className="lg:col-span-3 rounded-[30px] border border-white/15 bg-[#080C18] p-6 flex flex-col justify-between gap-4 shadow-2xl">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                  <Swords className="h-4 w-4" />
                  <span>Live Табло Матчів</span>
                </span>
                <span className="rounded-full bg-[#FF5C39]/20 border border-[#FF5C39]/35 px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-[#FF7A5C]">
                  {tickerMatches.length} МАТЧІВ
                </span>
              </div>

              <div className="space-y-2">
                {tickerMatches.slice(0, 4).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModalMatch(m)}
                    className="w-full rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-amber-400/40 px-3 py-2.5 flex items-center justify-between gap-2 text-left transition"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {m.playoffRound || `Тур ${m.roundNumber}`} • {m.seriesFormat}
                      </div>
                      <div className="text-xs font-extrabold text-white truncate">
                        {m.player1?.nickname || 'TBA'} vs {m.player2?.nickname || 'TBA'}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-black shrink-0 ${
                        m.status === 'COMPLETED'
                          ? 'bg-emerald-400/15 text-emerald-300'
                          : m.status === 'DISPUTED'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-400/20 text-amber-300'
                      }`}
                    >
                      {m.score1 !== null && m.score2 !== null
                        ? `${m.score1}:${m.score2}`
                        : 'LIVE'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <a
              href="#console-radar"
              className="w-full rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 py-2.5 text-center text-xs font-extrabold text-white transition"
            >
              До радару «Біля консолі ({readyPlayers.length})» ↓
            </a>
          </div>
        </div>

        {/* C. LIVE 1V1 CONSOLE RADAR & OPEN CHALLENGES BOARD */}
        <LiveChallengeBoard
          id="console-radar"
          initialReadyPlayers={readyPlayers}
          initialChallenges={initialChallenges}
          currentUser={currentUser}
        />

        {/* D. TOP-4 ELITE CONTENDERS GALLERY WITH STUDIO PORTRAITS & AI TELEMETRY */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-amber-300 font-bold">
                BUNKER ELITE • СЕЗОН 2026/27
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-white">
                Лідери Кібер-Бункера та AI-телеметрія
              </h2>
            </div>
            <Link
              href="/leaderboard"
              className="rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2 text-xs font-extrabold text-white inline-flex items-center gap-1.5 transition"
            >
              <span>Весь рейтинг України</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {topPlayers.slice(0, 4).map((p, idx) => {
              const div = getEloDivision(p.eloRating);
              return (
                <Link
                  key={p.id}
                  href={`/players/${encodeURIComponent(p.nickname)}`}
                  className="group relative overflow-hidden rounded-[26px] border border-white/15 bg-[#080C17] p-5 transition-all hover:-translate-y-1 hover:border-amber-400/50 shadow-xl space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-amber-400/15 border border-amber-400/35 px-2.5 py-0.5 font-mono text-[11px] font-black text-amber-300">
                      #{idx + 1} UA • {div.short}
                    </span>
                    <span className="font-mono text-xs font-black text-emerald-400">
                      ELO {p.eloRating}
                    </span>
                  </div>

                  <div className="flex items-center gap-3.5">
                    <PlayerAvatar
                      id={p.id}
                      nickname={p.nickname}
                      avatarUrl={p.avatarUrl}
                      badge={p.badge}
                      eloRating={p.eloRating}
                      isReadyNow={p.isReadyNow}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="font-display text-lg font-black text-white truncate group-hover:text-amber-300 transition-colors">
                        {p.nickname}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {p.city} • {p.platform}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center font-mono">
                    <div className="rounded-xl bg-black/45 py-1.5">
                      <div className="text-xs font-black text-white">{p.seasonPoints}</div>
                      <div className="text-[10px] text-slate-400">PTS</div>
                    </div>
                    <div className="rounded-xl bg-black/45 py-1.5">
                      <div className="text-xs font-black text-emerald-300">{p.avgXg.toFixed(1)}</div>
                      <div className="text-[10px] text-slate-400">xG/матч</div>
                    </div>
                    <div className="rounded-xl bg-black/45 py-1.5">
                      <div className="text-xs font-black text-sky-300">{p.avgPossession}%</div>
                      <div className="text-[10px] text-slate-400">Волод.</div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <MatchRoomModal
        match={modalMatch}
        currentUser={currentUser}
        onClose={() => setModalMatch(null)}
      />

      <AutoVarDemoModal
        open={autoVarDemoOpen}
        onClose={() => setAutoVarDemoOpen(false)}
      />

      <CapsuleGridPickerModal
        open={capsuleGridOpen}
        onClose={() => setCapsuleGridOpen(false)}
        maxSlots={maxSlots}
        participants={participants}
        selectedSlot={selectedSlot}
        onSelectSlot={(slot) => {
          setViewMode('3D');
          setTimeout(() => focusPodRef.current?.(slot), 50);
        }}
      />
    </div>
  );
}
