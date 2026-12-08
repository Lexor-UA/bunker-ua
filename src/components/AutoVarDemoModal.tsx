'use client';

import React, { useState } from 'react';
import {
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BUNKER_MEDIA } from '@/lib/visual-assets';
import { ModalDialog } from './ModalDialog';

interface AutoVarDemoModalProps {
  open: boolean;
  onClose: () => void;
}

interface PresetScenario {
  id: string;
  label: string;
  badge: string;
  imageUrl: string;
  p1: string;
  p2: string;
  goals1: number;
  goals2: number;
  pen1?: number | null;
  pen2?: number | null;
  xg1: number;
  xg2: number;
  shots1: number;
  shots2: number;
  poss1: number;
  poss2: number;
  pass1: number;
  pass2: number;
  confidence: number;
  sha256: string;
  verdictTitle: string;
  verdictDesc: string;
}

const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'regular',
    label: 'Штатна перемога 1v1',
    badge: 'VERIFIED • 99.4%',
    imageUrl: BUNKER_MEDIA.screenFcMatch,
    p1: 'BRS_Nederfox',
    p2: 'BRS_Hasfer23',
    goals1: 8,
    goals2: 5,
    xg1: 6.4,
    xg2: 4.3,
    shots1: 14,
    shots2: 11,
    poss1: 56,
    poss2: 44,
    pass1: 91,
    pass2: 88,
    confidence: 0.994,
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    verdictTitle: 'Підсумок автоматично підтверджено',
    verdictDesc:
      'Gemini Vision OCR розпізнав фінальний рахунок 8:5 та повну телеметрію xG без розбіжностей. SHA-256 хеш унікальний у базі турніру.',
  },
  {
    id: 'penalties',
    label: 'Серія пенальті Плей-офф',
    badge: 'PENALTIES • 98.7%',
    imageUrl: BUNKER_MEDIA.autoVarConsole,
    p1: 'BRS_YoungChamp18',
    p2: 'Grizzy',
    goals1: 6,
    goals2: 6,
    pen1: 5,
    pen2: 4,
    xg1: 5.1,
    xg2: 4.9,
    shots1: 13,
    shots2: 12,
    poss1: 52,
    poss2: 48,
    pass1: 89,
    pass2: 87,
    confidence: 0.987,
    sha256: '8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4',
    verdictTitle: 'Зафіксовано перемогу по пенальті (5:4)',
    verdictDesc:
      'Система автоматично зчитала нічию 6:6 у додатковий час та фінальну серію післяматчевих пенальті 5:4 на користь BRS_YoungChamp18.',
  },
  {
    id: 'disconnect',
    label: "Дисконект на 68'",
    badge: 'AI ARBITER • 22 ХВ',
    imageUrl: BUNKER_MEDIA.autoVar,
    p1: 'Elaizer',
    p2: 'BRS_Lunnek1',
    goals1: 3,
    goals2: 2,
    xg1: 2.9,
    xg2: 2.1,
    shots1: 9,
    shots2: 7,
    poss1: 54,
    poss2: 46,
    pass1: 90,
    pass2: 86,
    confidence: 0.962,
    sha256: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
    verdictTitle: 'AI-Арбітр: Догравання 22 хв з рахунком 3:2',
    verdictDesc:
      'Розпізнано розрив зв’язку на 68:14 ігрового часу. Згідно з регламентом Cyber Vault OS 2.0 гравці дограють 22 хв у новому лобі зі збереженням рахунку 3:2.',
  },
];

async function compressDemoPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не вдалося прочитати фото'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Некоректний файл зображення'));
      img.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AutoVarDemoModal({ open, onClose }: AutoVarDemoModalProps) {
  const [selectedId, setSelectedId] = useState<string>('regular');
  const [scanning, setScanning] = useState(false);
  const [customPreview, setCustomPreview] = useState<string | null>(null);
  const [customError, setCustomError] = useState<string | null>(null);
  const [customResult, setCustomResult] = useState<{
    goals1: number;
    goals2: number;
    pen1: number | null;
    pen2: number | null;
    xg1: number;
    xg2: number;
    shots1: number;
    shots2: number;
    poss1: number;
    poss2: number;
    pass1: number;
    pass2: number;
    confidence: number;
    sha256: string;
    verdictTitle: string;
    verdictDesc: string;
  } | null>(null);

  const activePreset =
    PRESET_SCENARIOS.find((s) => s.id === selectedId) ?? PRESET_SCENARIOS[0];

  function selectPreset(id: string) {
    setSelectedId(id);
    setCustomPreview(null);
    setCustomResult(null);
    setCustomError(null);
    setScanning(true);
    setTimeout(() => setScanning(false), 450);
  }

  async function handleUploadCustom(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomError(null);
    setScanning(true);
    try {
      const dataUrl = await compressDemoPhoto(file);
      setCustomPreview(dataUrl);
      const res = await fetch('/api/ai/scan-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: dataUrl,
          demoMode: true,
          p1Nickname: 'Гравець 1',
          p2Nickname: 'Гравець 2',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCustomError(data.error || 'Не вдалося розпізнати скріншот');
        return;
      }
      const s = data.scan || {};
      setCustomResult({
        goals1: Number(s.score1 ?? s.p1Goals ?? 0),
        goals2: Number(s.score2 ?? s.p2Goals ?? 0),
        pen1: s.penalties1 ?? s.p1Penalties ?? null,
        pen2: s.penalties2 ?? s.p2Penalties ?? null,
        xg1: Number(s.p1Xg ?? 0),
        xg2: Number(s.p2Xg ?? 0),
        shots1: Number(s.p1Shots ?? 0),
        shots2: Number(s.p2Shots ?? 0),
        poss1: Number(s.p1Possession ?? 50),
        poss2: Number(s.p2Possession ?? 50),
        pass1: Number(s.p1PassAcc ?? 85),
        pass2: Number(s.p2PassAcc ?? 85),
        confidence: Number(s.confidence ?? 0.95),
        sha256: String(data.sha256 || ''),
        verdictTitle:
          s.summaryUk || s.notes || 'Телеметрія успішно витягнута Gemini Vision OCR',
        verdictDesc:
          'Анти-чіт SHA-256 згенеровано в реальному часі. У турнірному матчі дані одразу заповнюють форму рахунку й оновлюють xG/ELO.',
      });
    } catch (err) {
      setCustomError(
        err instanceof Error ? err.message : 'Помилка завантаження файлу'
      );
    } finally {
      setScanning(false);
    }
  }

  const telemetry = customResult
    ? {
        p1: 'Гравець 1 (Фото)',
        p2: 'Гравець 2 (Фото)',
        ...customResult,
      }
    : activePreset;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="AI Auto-VAR • Жива пісочниця Gemini Vision"
      subtitle="Протестуйте автоматичне зчитування рахунку, xG, пенальті та перевірку дублікатів SHA-256 на реальному скріншоті EA SPORTS FC"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Scenario Picker + Upload Trigger */}
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_SCENARIOS.map((sc) => {
            const isActive = !customResult && selectedId === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => selectPreset(sc.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-all border ${
                  isActive
                    ? 'bg-gradient-to-r from-[#FDE68A] to-[#F5C451] text-[#05070E] border-amber-300 shadow-sm'
                    : 'bg-white/[0.05] text-slate-200 border-white/10 hover:border-white/25'
                }`}
              >
                {sc.label}
              </button>
            );
          })}

          <label className="ml-auto px-3.5 py-1.5 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/40 text-xs font-extrabold text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors">
            <Upload className="w-3.5 h-3.5" />
            <span>Завантажити своє фото</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleUploadCustom}
              className="hidden"
            />
          </label>
        </div>

        {customError && (
          <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{customError}</span>
          </div>
        )}

        {/* Main Split Inspection View */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* Left: Match Photo Preview */}
          <div className="md:col-span-5 relative rounded-2xl overflow-hidden border border-white/15 bg-black min-h-[210px] flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={customPreview || activePreset.imageUrl}
              alt={telemetry.p1}
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                scanning ? 'opacity-45' : 'opacity-95'
              }`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

            {scanning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 backdrop-blur-sm">
                <Bot className="w-8 h-8 text-emerald-400 animate-bounce" />
                <span className="text-xs font-mono font-bold text-emerald-300 uppercase tracking-wider">
                  Gemini Vision OCR сканує кадр...
                </span>
              </div>
            )}

            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/80 border border-emerald-400/40 text-[10px] font-mono font-bold text-emerald-300 inline-flex items-center gap-1.5">
              <Camera className="w-3 h-3" />
              <span>{customResult ? 'CUSTOM UPLOAD' : activePreset.badge}</span>
            </div>

            <div className="absolute bottom-3 left-3 right-3 text-[11px] font-mono text-slate-300 truncate">
              SHA-256: <span className="text-white">{telemetry.sha256.slice(0, 22)}...</span>
            </div>
          </div>

          {/* Right: Live Telemetry Extraction */}
          <div className="md:col-span-7 rounded-2xl border border-emerald-400/25 bg-[#090D18] p-4 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-300">
                <Cpu className="w-4 h-4" />
                <span>Телеметрія AI Auto-VAR</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-[10px] font-mono font-bold text-emerald-300">
                Впевненість {Math.round(telemetry.confidence * 100)}%
              </span>
            </div>

            {/* Score Header */}
            <div className="grid grid-cols-3 items-center text-center bg-white/[0.04] rounded-2xl p-3 border border-white/10">
              <div className="text-xs sm:text-sm font-extrabold text-white truncate px-1">
                {telemetry.p1}
              </div>
              <div>
                <div className="font-mono text-2xl sm:text-3xl font-black text-white tabular-nums">
                  {telemetry.goals1} : {telemetry.goals2}
                </div>
                {telemetry.pen1 !== null &&
                  telemetry.pen1 !== undefined &&
                  telemetry.pen2 !== null &&
                  telemetry.pen2 !== undefined && (
                    <div className="text-[10px] font-mono font-bold text-amber-300 mt-0.5">
                      ({telemetry.pen1}:{telemetry.pen2} пен.)
                    </div>
                  )}
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-white truncate px-1">
                {telemetry.p2}
              </div>
            </div>

            {/* Detailed Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-[10px] font-mono text-slate-400 uppercase">xG</div>
                <div className="font-mono text-xs font-black text-emerald-300 mt-0.5">
                  {telemetry.xg1.toFixed(1)} vs {telemetry.xg2.toFixed(1)}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Удари</div>
                <div className="font-mono text-xs font-black text-white mt-0.5">
                  {telemetry.shots1} vs {telemetry.shots2}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Володіння</div>
                <div className="font-mono text-xs font-black text-sky-300 mt-0.5">
                  {telemetry.poss1}% / {telemetry.poss2}%
                </div>
              </div>
              <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Паси</div>
                <div className="font-mono text-xs font-black text-amber-300 mt-0.5">
                  {telemetry.pass1}% / {telemetry.pass2}%
                </div>
              </div>
            </div>

            {/* Official Verdict */}
            <div className="p-3 rounded-xl bg-emerald-400/10 border border-emerald-400/25 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{telemetry.verdictTitle}</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {telemetry.verdictDesc}
              </p>
            </div>
          </div>
        </div>

        {/* Footer note */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-slate-400">
          <div className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              Анти-чіт: повторне використання старого скріншоту блокується за
              SHA-256
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>30 хв таймер автопідтвердження без суперечок</span>
          </span>
        </div>
      </div>
    </ModalDialog>
  );
}
