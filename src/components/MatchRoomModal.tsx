'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MessageSquare,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Tv,
  Zap,
} from 'lucide-react';
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents';
import type { ScannedMatchTelemetry } from '@/lib/gemini-ai';
import type {
  AiArbiterVerdict,
  HeadToHeadSummary,
  Match,
  MatchMessage,
  User,
} from '@/lib/types';
import { AutoVarDemoModal } from './AutoVarDemoModal';
import { ClubCrest } from './ClubCrest';
import { ModalDialog } from './ModalDialog';

interface MatchRoomModalProps {
  match: Match | null;
  currentUser: User | null;
  onClose: () => void;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не вдалося прочитати зображення'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Некоректний файл зображення'));
      img.onload = () => {
        const maxWidth = 1280;
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function MatchRoomModal({
  match,
  currentUser,
  onClose,
}: MatchRoomModalProps) {
  const router = useRouter();
  const [liveMatch, setLiveMatch] = useState<Match | null>(match);
  const [messages, setMessages] = useState<MatchMessage[]>([]);
  const [h2h, setH2h] = useState<HeadToHeadSummary | null>(null);
  const [chatText, setChatText] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [countdownText, setCountdownText] = useState<string | null>(null);

  const [score1, setScore1] = useState<string>('0');
  const [score2, setScore2] = useState<string>('0');
  const [pen1, setPen1] = useState<string>('');
  const [pen2, setPen2] = useState<string>('');
  const [gameNumber, setGameNumber] = useState<number>(1);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [scannedTelemetry, setScannedTelemetry] =
    useState<ScannedMatchTelemetry | null>(null);
  const [scanningAi, setScanningAi] = useState(false);
  const [aiVerdict, setAiVerdict] = useState<AiArbiterVerdict | null>(null);
  const [verdictBusy, setVerdictBusy] = useState(false);

  const [adminNote, setAdminNote] = useState<string>('');
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [demoVarOpen, setDemoVarOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const activeMatch = liveMatch ?? match;

  const fetchRoomDetails = useCallback(async (matchId: string) => {
    try {
      const res = await fetch(`/api/matches/${matchId}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.match) setLiveMatch(data.match);
      if (Array.isArray(data.messages)) setMessages(data.messages);
      if (data.h2h) setH2h(data.h2h);
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    setLiveMatch(match);
    if (!match) {
      setMessages([]);
      setH2h(null);
      return;
    }
    setScore1(match.score1 !== null ? String(match.score1) : '0');
    setScore2(match.score2 !== null ? String(match.score2) : '0');
    setPen1(match.penalties1 !== null ? String(match.penalties1) : '');
    setPen2(match.penalties2 !== null ? String(match.penalties2) : '');
    const nextGame = Math.min(
      match.seriesFormat === 'BO5' ? 5 : match.seriesFormat === 'BO3' ? 3 : 1,
      (match.games?.length ?? 0) + 1
    );
    setGameNumber(nextGame);
    setProofUrl(match.proofImageUrl);
    setScannedTelemetry(null);
    setAiVerdict(match.aiArbiterVerdict ?? null);
    setAdminNote(match.adminNote || '');
    setDisputeReason('');
    setShowDisputeForm(false);
    setError(null);
    void fetchRoomDetails(match.id);
  }, [match, fetchRoomDetails]);

  useRealtimeEvents(
    (payload) => {
      if (match && (!payload.matchId || payload.matchId === match.id)) {
        void fetchRoomDetails(match.id);
      }
    },
    ['match:update', 'bracket:update']
  );

  useEffect(() => {
    if (activeMatch?.status !== 'PENDING_CONFIRM' || !activeMatch.autoConfirmAt) {
      setCountdownText(null);
      return;
    }
    const updateTimer = () => {
      const diffMs = new Date(activeMatch.autoConfirmAt!).getTime() - Date.now();
      if (diffMs <= 0) {
        setCountdownText('00:00');
        return;
      }
      const totalSec = Math.floor(diffMs / 1000);
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      setCountdownText(`${mins}:${secs}`);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [activeMatch?.status, activeMatch?.autoConfirmAt]);

  if (!activeMatch) return null;

  const p1 = activeMatch.player1;
  const p2 = activeMatch.player2;
  const isAdmin =
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'REFEREE';
  const isParticipant =
    Boolean(currentUser) &&
    (currentUser?.id === activeMatch.player1Id || currentUser?.id === activeMatch.player2Id);
  const canEdit = Boolean(p1 && p2) && (isAdmin || isParticipant);

  const isPlayoffDraw =
    activeMatch.stage === 'PLAYOFF' &&
    activeMatch.seriesFormat === 'BO1' &&
    score1 !== '' &&
    score2 !== '' &&
    Number(score1) === Number(score2);

  const canOpponentConfirm =
    activeMatch.status === 'PENDING_CONFIRM' &&
    ((isParticipant && currentUser?.id !== activeMatch.submittedById) || isAdmin);

  const isP1 = Boolean(currentUser && currentUser.id === activeMatch.player1Id);
  const isP2 = Boolean(currentUser && currentUser.id === activeMatch.player2Id);
  const myCheckedInAt = isP1
    ? activeMatch.p1CheckedInAt
    : isP2
      ? activeMatch.p2CheckedInAt
      : null;
  const opponent = isP1 ? p2 : isP2 ? p1 : null;

  const maxGamesInSeries =
    activeMatch.seriesFormat === 'BO5' ? 5 : activeMatch.seriesFormat === 'BO3' ? 3 : 1;

  function formatCheckInTime(iso?: string | null): string | null {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleTimeString('uk-UA', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'Підтверджено';
    }
  }

  async function handleCopy(text: string, label?: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(label || text);
      setTimeout(() => setCopiedText(null), 2000);
    } catch {
      // ignore
    }
  }

  async function handleAiScanFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !match) return;
    setError(null);
    setScanningAi(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const res = await fetch('/api/ai/scan-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: dataUrl,
          matchId: match.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка AI Auto-VAR сканування');
        return;
      }
      setProofUrl(data.proofImageUrl);
      const scan = data.scan as ScannedMatchTelemetry;
      setScannedTelemetry(scan);
      setScore1(String(scan.score1));
      setScore2(String(scan.score2));
      if (scan.penalties1 !== null && scan.penalties2 !== null) {
        setPen1(String(scan.penalties1));
        setPen2(String(scan.penalties2));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Помилка завантаження скріншоту'
      );
    } finally {
      setScanningAi(false);
    }
  }

  async function handleRequestAiVerdict() {
    if (!match) return;
    setVerdictBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/var-verdict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchId: match.id,
          additionalContext: disputeReason || adminNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка виклику AI-Арбітра');
        return;
      }
      setAiVerdict(data.verdict);
      router.refresh();
    } finally {
      setVerdictBusy(false);
    }
  }

  async function handleCheckIn() {
    if (!activeMatch) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/matches/${activeMatch.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'check_in' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка Check-in');
        return;
      }
      if (data.match) setLiveMatch(data.match);
      if (Array.isArray(data.messages)) setMessages(data.messages);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSendChat(textOverride?: string, isQuickPing = false) {
    if (!activeMatch) return;
    const text = (textOverride ?? chatText).trim();
    if (!text) return;
    setChatBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${activeMatch.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send_message', text, isQuickPing }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Не вдалося надіслати повідомлення');
        return;
      }
      if (Array.isArray(data.messages)) setMessages(data.messages);
      if (!textOverride) setChatText('');
    } finally {
      setChatBusy(false);
    }
  }

  async function handleTechnicalWin(winnerSlot: 1 | 2) {
    if (!match) return;
    const winnerName = winnerSlot === 1 ? p1?.nickname : p2?.nickname;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/matches/${match.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'technical_win',
          winnerSlot,
          reason:
            adminNote.trim() ||
            `Технічна перемога (ТП 3:0) на користь ${winnerName} за неявку суперника`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка присудження ТП 3:0');
        return;
      }
      router.refresh();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitScore(e: React.FormEvent) {
    e.preventDefault();
    if (!match) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/matches/${match.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_score',
          score1: Number(score1),
          score2: Number(score2),
          penalties1: isPlayoffDraw ? Number(pen1) : null,
          penalties2: isPlayoffDraw ? Number(pen2) : null,
          gameNumber,
          proofImageUrl: proofUrl,
          adminNote: isAdmin ? adminNote : null,
          instantConfirm: isAdmin,
          telemetry: scannedTelemetry
            ? {
                p1Xg: scannedTelemetry.p1Xg,
                p2Xg: scannedTelemetry.p2Xg,
                p1Shots: scannedTelemetry.p1Shots,
                p2Shots: scannedTelemetry.p2Shots,
                p1Possession: scannedTelemetry.p1Possession,
                p2Possession: scannedTelemetry.p2Possession,
                p1PassAcc: scannedTelemetry.p1PassAcc,
                p2PassAcc: scannedTelemetry.p2PassAcc,
                p1RedCards: scannedTelemetry.p1RedCards,
                p2RedCards: scannedTelemetry.p2RedCards,
                aiConfidence: scannedTelemetry.confidence,
                aiVerificationStatus: scannedTelemetry.verificationStatus,
                aiSummaryJson: JSON.stringify(scannedTelemetry),
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка збереження результату');
        return;
      }
      if (data.match) setLiveMatch(data.match);
      if (Array.isArray(data.messages)) setMessages(data.messages);
      router.refresh();

      const seriesStillActive =
        data.match &&
        (data.match.seriesFormat === 'BO3' || data.match.seriesFormat === 'BO5') &&
        data.match.status === 'SCHEDULED';
      if (seriesStillActive) {
        setGameNumber(Math.min(maxGamesInSeries, gameNumber + 1));
        setScore1('0');
        setScore2('0');
        setPen1('');
        setPen2('');
        setScannedTelemetry(null);
      } else {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    if (!match) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/matches/${match.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm_score' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка підтвердження');
        return;
      }
      router.refresh();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function handleDispute(e: React.FormEvent) {
    e.preventDefault();
    if (!match) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/matches/${match.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dispute',
          reason: disputeReason,
          disputeImageUrl: proofUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка подачі протесту');
        return;
      }
      router.refresh();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const stageLabel =
    activeMatch.stage === 'SWISS'
      ? `Ліга Чемпіонів Swiss • Тур ${activeMatch.roundNumber}`
      : activeMatch.stage === 'GROUP'
        ? `Група ${activeMatch.groupName} • Тур ${activeMatch.roundNumber}`
        : activeMatch.playoffRound === 'FINAL'
          ? `ГРАНД-ФІНАЛ (${activeMatch.seriesFormat})`
          : activeMatch.playoffRound === 'THIRD'
            ? 'Матч за 3-тє місце'
            : activeMatch.playoffRound === 'SF'
              ? `1/2 фіналу • Матч #${activeMatch.matchOrder}`
              : activeMatch.playoffRound === 'QF'
                ? `1/4 фіналу • Матч #${activeMatch.matchOrder}`
                : `1/8 фіналу • Матч #${activeMatch.matchOrder}`;

  const obsOverlayUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/overlay/match/${activeMatch.id}`
      : `/overlay/match/${activeMatch.id}`;

  return (
    <ModalDialog
      open={Boolean(match)}
      onClose={onClose}
      title={`AI Auto-VAR Кімната • ${stageLabel}`}
      subtitle="Тайм 6 хв • Швидкість Normal • Tactical Defending • AI OCR та OBS-оверлей"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Top Status + OBS Overlay Copy Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-full bg-white/[0.05] border border-white/[0.12]">
          <div className="flex items-center gap-2 text-xs font-bold">
            {activeMatch.status === 'COMPLETED' && (
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Офіційно завершено
              </span>
            )}
            {activeMatch.status === 'PENDING_CONFIRM' && (
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <AlertTriangle className="w-4 h-4" />
                <span>
                  Очікує підтвердження{' '}
                  {countdownText ? `(автозалік через ${countdownText})` : '(автозалік 30 хв)'}
                </span>
              </span>
            )}
            {activeMatch.status === 'DISPUTED' && (
              <span className="inline-flex items-center gap-1.5 text-[#FF7A5C]">
                <ShieldAlert className="w-4 h-4" />
                Спір VAR — аналіз AI-Арбітра
              </span>
            )}
            {activeMatch.status === 'SCHEDULED' && (
              <span className="text-slate-300">Матч відкритий до гри 1v1</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {copiedText && (
              <span className="text-[0.68rem] font-mono text-emerald-300">
                ✓ {copiedText}
              </span>
            )}
            <button
              type="button"
              onClick={() => handleCopy(obsOverlayUrl, 'OBS посилання скопійовано')}
              className="px-2.5 py-1 rounded-full bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/35 text-[0.66rem] font-extrabold text-purple-200 inline-flex items-center gap-1 transition-colors"
              title="Скопіювати прозорий Browser Source оверлей 1920x1080 для OBS / TikTok Live"
            >
              <Tv className="w-3 h-3" />
              <span>OBS Стрім Оверлей</span>
            </button>
          </div>
        </div>

        {/* Face-off Scoreboard */}
        <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-center p-5 rounded-[24px] bg-[#090D1A]/85 border border-white/[0.14]">
          <div className="sm:col-span-4 flex flex-col items-center sm:items-start text-center sm:text-left gap-2">
            <div className="flex items-center gap-2.5">
              <ClubCrest
                club={p1?.club}
                nickname={p1?.nickname}
                seedBadge={p1?.playoffSeedLabel}
                badge={p1?.badge}
                size="lg"
              />
              <div>
                {p1 ? (
                  <Link
                    href={`/players/${encodeURIComponent(p1.nickname)}`}
                    onClick={onClose}
                    className="font-display font-extrabold text-sm text-white hover:text-amber-300 transition-colors"
                  >
                    {p1.nickname}
                  </Link>
                ) : (
                  <div className="font-display font-extrabold text-sm text-slate-400">
                    Очікується
                  </div>
                )}
                <div className="text-[0.68rem] font-mono text-slate-400">
                  {p1 ? `ELO ${p1.eloRating} • ${p1.platform}` : 'TBA'}
                </div>
              </div>
            </div>
            {p1 && (
              <button
                type="button"
                onClick={() => handleCopy(p1.eaId, `EA ID: ${p1.eaId}`)}
                className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[0.68rem] font-mono text-slate-200 border border-white/10 inline-flex items-center gap-1"
              >
                <span>EA: {p1.eaId}</span>
                <Copy className="w-3 h-3 text-slate-400" />
              </button>
            )}
          </div>

          <div className="sm:col-span-3 flex flex-col items-center justify-center py-1">
            <div className="px-4 py-1.5 rounded-full bg-white/[0.08] border border-white/15 font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
              {activeMatch.score1 !== null ? activeMatch.score1 : '—'}{' '}
              <span className="text-slate-400">:</span>{' '}
              {activeMatch.score2 !== null ? activeMatch.score2 : '—'}
            </div>
            {activeMatch.penalties1 !== null && activeMatch.penalties2 !== null && (
              <span className="mt-1.5 px-2.5 py-0.5 rounded-full text-[0.65rem] font-mono font-extrabold bg-amber-400/20 text-amber-200 border border-amber-400/40">
                Пенальті: {activeMatch.penalties1} : {activeMatch.penalties2}
              </span>
            )}
            {activeMatch.aiVerificationStatus === 'VERIFIED' && (
              <span className="mt-1.5 px-2.5 py-0.5 rounded-full text-[0.62rem] font-mono font-bold bg-emerald-400/15 text-emerald-300 border border-emerald-400/30 inline-flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" />
                <span>
                  AI VAR {Math.round((activeMatch.aiConfidence ?? 0.98) * 100)}%
                </span>
              </span>
            )}
          </div>

          <div className="sm:col-span-4 flex flex-col items-center sm:items-end text-center sm:text-right gap-2">
            <div className="flex items-center gap-2.5 sm:flex-row-reverse">
              <ClubCrest
                club={p2?.club}
                nickname={p2?.nickname}
                seedBadge={p2?.playoffSeedLabel}
                badge={p2?.badge}
                size="lg"
              />
              <div>
                {p2 ? (
                  <Link
                    href={`/players/${encodeURIComponent(p2.nickname)}`}
                    onClick={onClose}
                    className="font-display font-extrabold text-sm text-white hover:text-amber-300 transition-colors"
                  >
                    {p2.nickname}
                  </Link>
                ) : (
                  <div className="font-display font-extrabold text-sm text-slate-400">
                    Очікується
                  </div>
                )}
                <div className="text-[0.68rem] font-mono text-slate-400">
                  {p2 ? `ELO ${p2.eloRating} • ${p2.platform}` : 'TBA'}
                </div>
              </div>
            </div>
            {p2 && (
              <button
                type="button"
                onClick={() => handleCopy(p2.eaId, `EA ID: ${p2.eaId}`)}
                className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[0.68rem] font-mono text-slate-200 border border-white/10 inline-flex items-center gap-1"
              >
                <span>EA: {p2.eaId}</span>
                <Copy className="w-3 h-3 text-slate-400" />
              </button>
            )}
          </div>
        </div>

        {/* Head-to-Head & ELO Probability Strip */}
        {p1 && p2 && h2h && (
          <div className="px-4 py-2.5 rounded-2xl bg-[#070B16] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-slate-300">
              Очні дуелі H2H:{' '}
              <strong className="text-white">
                {h2h.p1Wins}В – {h2h.draws}Н – {h2h.p2Wins}П
              </strong>{' '}
              <span className="text-slate-400">
                (м’ячі {h2h.p1Goals}:{h2h.p2Goals})
              </span>
            </span>
            <span className="text-amber-300 font-bold">
              Прогноз ELO: {h2h.p1WinProbPct}% vs {h2h.p2WinProbPct}%
            </span>
          </div>
        )}

        {/* Recorded Series Games & Full AI Telemetry Comparison */}
        {activeMatch.games && activeMatch.games.length > 0 && (
          <div className="p-4 rounded-2xl bg-[#070B16] border border-white/10 space-y-3">
            <div className="text-[0.68rem] font-extrabold uppercase tracking-wider text-slate-400">
              Телеметрія зіграних ігор серії ({activeMatch.seriesFormat})
            </div>
            <div className="space-y-2.5">
              {activeMatch.games.map((g) => (
                <div
                  key={g.id}
                  className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08] space-y-2 text-xs font-mono"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">
                      Гра #{g.gameNumber}:{' '}
                      <strong className="text-white">
                        {g.p1Goals}:{g.p2Goals}
                      </strong>
                      {g.p1Penalties !== null && g.p2Penalties !== null && (
                        <span className="text-amber-300 ml-1.5">
                          ({g.p1Penalties}:{g.p2Penalties} пен.)
                        </span>
                      )}
                    </span>
                    {g.aiConfidence !== null && (
                      <span className="text-emerald-300 text-[0.65rem]">
                        AI OCR {Math.round(g.aiConfidence * 100)}%
                      </span>
                    )}
                  </div>

                  {g.p1Xg !== null && g.p2Xg !== null && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-white/[0.06] text-[0.68rem]">
                      <div className="text-slate-300">
                        xG:{' '}
                        <strong className="text-emerald-300">
                          {g.p1Xg.toFixed(1)} – {g.p2Xg.toFixed(1)}
                        </strong>
                      </div>
                      {g.p1Shots !== null && g.p2Shots !== null && (
                        <div className="text-slate-300">
                          Удари:{' '}
                          <strong className="text-white">
                            {g.p1Shots} – {g.p2Shots}
                          </strong>
                        </div>
                      )}
                      {g.p1Possession !== null && g.p2Possession !== null && (
                        <div className="text-slate-300">
                          Волод.:{' '}
                          <strong className="text-sky-300">
                            {g.p1Possession}% / {g.p2Possession}%
                          </strong>
                        </div>
                      )}
                      {g.p1PassAcc !== null && g.p2PassAcc !== null && (
                        <div className="text-slate-300">
                          Паси:{' '}
                          <strong className="text-amber-300">
                            {g.p1PassAcc}% / {g.p2PassAcc}%
                          </strong>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Check-In & Telegram Direct Coordination (Only for Unfinished Matches!) */}
        {p1 && p2 && activeMatch.status !== 'COMPLETED' && (
          <div className="p-4 rounded-[22px] bg-[#090D1A]/80 border border-white/15 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-white inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span>Онлайн Check-In та прямий виклик у Telegram</span>
              </span>
              <span className="text-[0.68rem] text-slate-400">
                {p1.nickname}: {formatCheckInTime(activeMatch.p1CheckedInAt) || '⏳'} •{' '}
                {p2.nickname}: {formatCheckInTime(activeMatch.p2CheckedInAt) || '⏳'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isParticipant && !myCheckedInAt && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckIn}
                  className="px-4 py-2 rounded-full bg-emerald-400 text-[#050811] hover:brightness-110 text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Я біля консолі (Check-In)</span>
                </button>
              )}

              {currentUser && opponent && (
                <a
                  href={`https://t.me/${opponent.telegram.replace(/^@/, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-full bg-sky-400/15 hover:bg-sky-400/25 border border-sky-400/35 text-xs font-extrabold text-sky-300 inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Telegram {opponent.telegram}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}

              {!canEdit && (
                <button
                  type="button"
                  onClick={() => setDemoVarOpen(true)}
                  className="px-4 py-2 rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-xs font-extrabold text-amber-200 inline-flex items-center gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Спробувати демо AI Auto-VAR</span>
                </button>
              )}
            </div>

            {/* Match Room Quick Coordination Chat */}
            {(canEdit || messages.length > 0) && (
              <div className="pt-2.5 border-t border-white/10 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-sky-300" />
                  <span>Чат кімнати матчу (лог для арбітра VAR)</span>
                </div>

                {messages.length > 0 && (
                  <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className="px-3 py-1.5 rounded-xl bg-black/45 border border-white/10 text-xs flex items-baseline justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span
                            className="font-extrabold mr-1.5"
                            style={{ color: msg.senderAvatarColor }}
                          >
                            {msg.senderNickname}:
                          </span>
                          <span className="text-slate-200 break-words">
                            {msg.body}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {new Date(msg.createdAt).toLocaleTimeString('uk-UA', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {canEdit && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        '👋 Я біля консолі, готовий грати',
                        '📩 Кинув інвайт у EA Social',
                        '⏳ Заходжу в лобі за 2 хвилини',
                      ].map((ping) => (
                        <button
                          key={ping}
                          type="button"
                          disabled={chatBusy}
                          onClick={() => handleSendChat(ping, true)}
                          className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-[10px] font-bold text-slate-200 transition"
                        >
                          {ping}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSendChat();
                          }
                        }}
                        placeholder="Написати супернику або арбітру..."
                        className="flex-1 px-3 py-1.5 rounded-full bg-[#070B14] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="button"
                        disabled={chatBusy || !chatText.trim()}
                        onClick={() => handleSendChat()}
                        className="px-3.5 py-1.5 rounded-full bg-sky-400 text-[#041019] text-xs font-extrabold disabled:opacity-45"
                      >
                        Надіслати
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* AI Arbiter Verdict Card (Gemini 4 Argon) */}
        {(activeMatch.status === 'DISPUTED' || aiVerdict) && (
          <div className="p-4 rounded-[22px] bg-gradient-to-br from-[#191326] to-[#0B1020] border border-amber-400/40 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-amber-300 inline-flex items-center gap-1.5">
                <Bot className="w-4 h-4" />
                <span>Вердикт Головного AI-Арбітра VAR (Gemini 4)</span>
              </span>
              <button
                type="button"
                disabled={verdictBusy}
                onClick={handleRequestAiVerdict}
                className="px-3 py-1 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-[0.68rem] font-extrabold text-amber-200"
              >
                {verdictBusy
                  ? 'Аналіз регламенту...'
                  : aiVerdict
                    ? 'Оновити аналіз AI'
                    : '🤖 Згенерувати вердикт AI'}
              </button>
            </div>
            {activeMatch.disputeReason && (
              <div className="text-xs text-rose-200/90">
                <strong>Скарга гравця:</strong> «{activeMatch.disputeReason}»
              </div>
            )}
            {aiVerdict && (
              <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1 text-xs">
                <div className="font-extrabold text-white">
                  ⚖️ {aiVerdict.officialVerdictUk}
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {aiVerdict.reasoningUk}
                </p>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* 1-Click Confirm Banner for Opponent or Referee */}
        {(canOpponentConfirm || (isAdmin && activeMatch.status === 'DISPUTED')) && (
          <div className="p-4 rounded-[22px] bg-emerald-400/15 border border-emerald-400/35 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-slate-100">
              Підтвердити поданий рахунок{' '}
              <strong className="font-mono text-sm text-white">
                {activeMatch.score1} : {activeMatch.score2}
              </strong>
              ?
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirm}
              className="px-5 py-2.5 rounded-full text-xs font-extrabold bg-emerald-400 text-[#050811] hover:brightness-110 shrink-0"
            >
              ✅ Підтвердити {activeMatch.score1}:{activeMatch.score2}
            </button>
          </div>
        )}

        {/* AI Auto-VAR Photo Scanner + Score Form */}
        {canEdit && (activeMatch.status !== 'COMPLETED' || isAdmin) && (
          <form
            onSubmit={handleSubmitScore}
            className="space-y-4 pt-3 border-t border-white/[0.08]"
          >
            {/* AI Vision Dropzone */}
            <label className="block p-4 rounded-[22px] border border-dashed border-emerald-400/45 bg-emerald-400/[0.06] hover:bg-emerald-400/[0.12] transition-colors cursor-pointer text-center space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-emerald-300">
                <Camera className="w-4 h-4" />
                <span>
                  {scanningAi
                    ? 'Gemini 3.8 Flash сканує табло, xG та володіння...'
                    : '📸 Скинути фото ТБ / скріншот у AI Auto-VAR (автозаповнення рахунку і xG)'}
                </span>
              </div>
              <div className="text-[0.68rem] text-slate-400">
                Анти-чіт перевірка SHA-256 + автоматичне зчитування статистики матчу
              </div>
              <input
                type="file"
                accept="image/*"
                disabled={scanningAi}
                onChange={handleAiScanFile}
                className="hidden"
              />
            </label>

            {scannedTelemetry && (
              <div className="p-3.5 rounded-2xl bg-emerald-400/10 border border-emerald-400/30 space-y-2 text-xs">
                <div className="flex items-center justify-between font-bold text-emerald-200">
                  <span>
                    ✨ Розпізнано ({Math.round(scannedTelemetry.confidence * 100)}%
                    достовірність)
                  </span>
                  <span className="font-mono text-[0.68rem]">
                    xG: {scannedTelemetry.p1Xg ?? '—'} vs{' '}
                    {scannedTelemetry.p2Xg ?? '—'} • Удари:{' '}
                    {scannedTelemetry.p1Shots ?? '—'}/
                    {scannedTelemetry.p2Shots ?? '—'}
                  </span>
                </div>
                <div className="text-[0.7rem] text-slate-300">
                  {scannedTelemetry.summaryUk}
                </div>
              </div>
            )}

            {proofUrl && (
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-black/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={proofUrl}
                  alt="Фото-доказ матчу"
                  className="w-full max-h-48 object-contain"
                />
              </div>
            )}

            {maxGamesInSeries > 1 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-300">
                  Номер гри у серії ({activeMatch.seriesFormat}):
                </span>
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: maxGamesInSeries }, (_, i) => i + 1).map(
                    (gn) => (
                      <button
                        key={gn}
                        type="button"
                        onClick={() => setGameNumber(gn)}
                        className={`px-3 py-1 rounded-full text-xs font-mono font-extrabold border ${
                          gameNumber === gn
                            ? 'bg-amber-400 text-[#050811] border-amber-300'
                            : 'bg-white/[0.05] text-slate-300 border-white/10'
                        }`}
                      >
                        Гра #{gn}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="match-score-1"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Голи {p1?.nickname}
                </label>
                <input
                  id="match-score-1"
                  type="number"
                  min={0}
                  max={30}
                  required
                  value={score1}
                  onChange={(e) => setScore1(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#080B14] border border-white/15 font-mono text-lg font-extrabold text-center text-white focus:outline-none focus:border-amber-300 tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="match-score-2"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Голи {p2?.nickname}
                </label>
                <input
                  id="match-score-2"
                  type="number"
                  min={0}
                  max={30}
                  required
                  value={score2}
                  onChange={(e) => setScore2(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#080B14] border border-white/15 font-mono text-lg font-extrabold text-center text-white focus:outline-none focus:border-amber-300 tabular-nums"
                />
              </div>
            </div>

            {isPlayoffDraw && (
              <div className="p-3.5 rounded-2xl bg-amber-400/10 border border-amber-400/30 grid grid-cols-2 gap-3">
                <input
                  aria-label={`Пенальті ${p1?.nickname}`}
                  type="number"
                  min={0}
                  max={25}
                  required
                  placeholder={`Пенальті ${p1?.nickname}`}
                  value={pen1}
                  onChange={(e) => setPen1(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#080B14] border border-amber-400/40 font-mono text-sm text-center text-white"
                />
                <input
                  aria-label={`Пенальті ${p2?.nickname}`}
                  type="number"
                  min={0}
                  max={25}
                  required
                  placeholder={`Пенальті ${p2?.nickname}`}
                  value={pen2}
                  onChange={(e) => setPen2(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#080B14] border border-amber-400/40 font-mono text-sm text-center text-white"
                />
              </div>
            )}

            {isAdmin && p1 && p2 && (
              <div className="p-3.5 rounded-2xl bg-amber-400/10 border border-amber-400/30 space-y-2">
                <div className="text-xs font-extrabold text-gold flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5" />
                  <span>Швидке рішення Арбітра (ТП 3:0):</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTechnicalWin(1)}
                    className="py-2 px-3 rounded-full bg-white/[0.08] hover:bg-amber-400 hover:text-[#050811] text-xs font-extrabold text-white transition-all truncate"
                  >
                    <Zap className="w-3 h-3 inline mr-1" /> ТП 3:0 → {p1.nickname}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTechnicalWin(2)}
                    className="py-2 px-3 rounded-full bg-white/[0.08] hover:bg-amber-400 hover:text-[#050811] text-xs font-extrabold text-white transition-all truncate"
                  >
                    <Zap className="w-3 h-3 inline mr-1" /> ТП 3:0 → {p2.nickname}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="submit"
                disabled={busy || scanningAi}
                className="flex-1 py-3 px-6 rounded-full text-xs font-extrabold bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#05070E] hover:brightness-110 transition-all shadow-lg"
              >
                {busy
                  ? 'Збереження...'
                  : isAdmin
                    ? 'Затвердити офіційний рахунок'
                    : 'Відправити результат матчу'}
              </button>

              {!isAdmin && activeMatch.status !== 'DISPUTED' && (
                <button
                  type="button"
                  onClick={() => setShowDisputeForm((v) => !v)}
                  className="px-4 py-3 rounded-full text-xs font-bold bg-[#FF5C39]/15 hover:bg-[#FF5C39]/25 text-[#FF7A5C] border border-[#FF5C39]/35"
                >
                  Спір VAR
                </button>
              )}
            </div>
          </form>
        )}

        {showDisputeForm && (
          <form
            onSubmit={handleDispute}
            className="p-4 rounded-2xl bg-[#FF5C39]/10 border border-[#FF5C39]/35 space-y-3"
          >
            <label
              htmlFor="dispute-reason-txt"
              className="block text-xs font-extrabold text-[#FF7A5C]"
            >
              Опишіть обставини (наприклад: розрив на 62 хв за рахунку 2:1)
            </label>
            <textarea
              id="dispute-reason-txt"
              rows={3}
              required
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Деталі для AI-Арбітра Gemini 4 та Головного Судді..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#080B14] border border-white/15 text-xs text-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-full text-xs font-extrabold bg-[#FF5C39] text-white"
            >
              Передати у VAR-Арбітраж
            </button>
          </form>
        )}
      </div>
      <AutoVarDemoModal
        open={demoVarOpen}
        onClose={() => setDemoVarOpen(false)}
      />
    </ModalDialog>
  );
}
