'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { buildPersonalizedJarUrl } from '@/lib/monobank-client';
import type { JarState, User } from '@/lib/types';
import { BUNKER_MEDIA } from '@/lib/visual-assets';
import { UaFlag } from './UaFlag';

interface MonobankJarModalProps {
  isOpen: boolean;
  onClose: () => void;
  jar: JarState;
  currentUser: User | null;
}

export function MonobankJarModal({
  isOpen,
  onClose,
  jar,
  currentUser,
}: MonobankJarModalProps) {
  const [amount, setAmount] = useState<number>(100);
  const [guestNick, setGuestNick] = useState<string>('');
  const [copiedCard, setCopiedCard] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showMobileQr, setShowMobileQr] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const effectiveNick =
    currentUser?.nickname || (guestNick.trim() ? guestNick.trim() : null);

  const personalUrl = buildPersonalizedJarUrl(
    jar.jarUrl,
    effectiveNick,
    amount
  );

  const copyCard = () => {
    navigator.clipboard.writeText(jar.cardFormatted.replace(/\s+/g, ''));
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2000);
  };

  const qrImgUrl = `https://quickchart.io/qr?size=220&margin=1&dark=05070c&light=ffffff&text=${encodeURIComponent(
    personalUrl
  )}`;

  function formatCleanDonationNote(rawComment: string, nickname?: string | null) {
    let clean = rawComment.replace(/^BUNKER\s+/i, '').trim();
    if (nickname) {
      const escaped = nickname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      clean = clean.replace(new RegExp(`^${escaped}\\s*[•·-]*\\s*`, 'i'), '').trim();
    }
    return clean;
  }

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Жива Банка Бункера — ЗСУ"
      className="!mt-0 fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-xl"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-amber-400/30 bg-[#07090F]/95 shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Visual Hero Header with ZSU Trophy Photo */}
        <div className="relative h-44 sm:h-48 w-full overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BUNKER_MEDIA.zsuTrophy}
            alt="Пам’ятна нагорода від воїнів ЗСУ"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07090F] via-[#07090F]/55 to-black/30" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вікно банки ЗСУ"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/80 backdrop-blur-md transition hover:bg-white/15 hover:text-white"
          >
            ✕
          </button>

          <div className="absolute bottom-4 left-5 right-5 sm:left-6 sm:right-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <UaFlag className="w-3.5 h-2.5 shrink-0" />
                <span>100% на Project Ukraine • ЗСУ</span>
              </span>
              <h2 className="mt-1.5 text-xl sm:text-2xl font-black tracking-tight text-white">
                Жива Банка Бункера
              </h2>
            </div>
            <div className="text-right">
              <div className="font-mono text-xl sm:text-2xl font-black text-emerald-400">
                {jar.balanceUah.toLocaleString('uk-UA')} ₴
              </div>
              <div className="text-[11px] sm:text-xs text-slate-300">
                із цілі {jar.goalUah.toLocaleString('uk-UA')} ₴ ({jar.progressPct}%)
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 sm:space-y-5 p-4 sm:p-6">
          {/* Progress Bar */}
          <div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-white/10 p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-400 transition-all duration-700"
                style={{ width: `${Math.max(5, jar.progressPct)}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs text-slate-400">
              <span>Підтримали вже {jar.donorsCount} учасників арени</span>
              <span>
                Переможець отримує пам’ятний трофей від воїнів ЗСУ 🎖️
              </span>
            </div>
          </div>

          {/* Preset Amounts + Guest Nickname + QR */}
          <div className="grid gap-5 md:grid-cols-[1fr_180px]">
            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="jar-amount-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                >
                  Оберіть комфортний донат (від 10 ₴)
                </label>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {[50, 100, 200, 500].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(preset)}
                      className={`rounded-xl border py-2 font-mono text-sm font-bold transition ${
                        amount === preset
                          ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {preset} ₴
                    </button>
                  ))}
                </div>
                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    id="jar-amount-input"
                    name="jarAmount"
                    type="number"
                    min={10}
                    max={50000}
                    value={amount}
                    onChange={(e) =>
                      setAmount(Math.max(10, Number(e.target.value) || 10))
                    }
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 font-mono text-sm text-white outline-none focus:border-amber-400"
                  />
                  {!currentUser && (
                    <input
                      type="text"
                      value={guestNick}
                      onChange={(e) => setGuestNick(e.target.value)}
                      placeholder="Ваш нікнейм (для табло)"
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 text-xs text-white outline-none focus:border-amber-400"
                    />
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-3.5 text-xs text-slate-300">
                <div className="font-bold text-emerald-300">
                  Авто-бейдж «Меценат ЗСУ» у профілі та на 3D-трибуні
                </div>
                <p className="mt-1 text-slate-400">
                  Посилання автоматично підставляє коментар{' '}
                  <code className="rounded bg-black/60 px-1.5 py-0.5 text-amber-300">
                    BUNKER {effectiveNick || 'ВашНік'}
                  </code>{' '}
                  — Monobank миттєво підсвітить ваш внесок на LED-табло Бункера!
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <a
                  href={personalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3 text-center text-sm font-black text-black shadow-[0_0_25px_rgba(245,196,81,0.35)] transition hover:brightness-110 whitespace-nowrap"
                >
                  Поповнити ({amount} ₴) ↗
                </a>
                <button
                  type="button"
                  onClick={copyCard}
                  className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 font-mono text-xs font-semibold text-slate-200 transition hover:bg-white/10 whitespace-nowrap"
                >
                  {copiedCard ? '✓ Скопійовано' : `💳 ${jar.cardFormatted}`}
                </button>
              </div>
            </div>

            {/* Scannable QR Box (Collapsible on narrow phones, always open on md+) */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-center flex flex-col items-center justify-center">
              <button
                type="button"
                onClick={() => setShowMobileQr((v) => !v)}
                className="md:hidden w-full flex items-center justify-between text-xs font-bold text-slate-200 px-1"
              >
                <span>QR-код для додатку Monobank</span>
                {showMobileQr ? (
                  <ChevronUp className="w-4 h-4 text-amber-300" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-amber-300" />
                )}
              </button>

              <div
                className={`${
                  showMobileQr ? 'flex mt-3' : 'hidden md:flex'
                } flex-col items-center justify-center`}
              >
                <div className="overflow-hidden rounded-xl bg-white p-2 shadow-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrImgUrl}
                    alt="QR код Монобанки ЗСУ"
                    width={140}
                    height={140}
                    className="h-[140px] w-[140px]"
                  />
                </div>
                <span className="mt-2 text-[11px] font-medium text-slate-400">
                  Скануй смартфоном у Monobank
                </span>
              </div>
            </div>
          </div>

          {/* Live Recent Donors Feed */}
          {jar.recentDonations.length > 0 && (
            <div className="border-t border-white/10 pt-4">
              <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                Останні донати гравців Бункера
              </div>
              <div className="grid max-h-36 gap-2 overflow-y-auto sm:grid-cols-2">
                {jar.recentDonations.slice(0, 6).map((d) => {
                  const cleanNote = formatCleanDonationNote(
                    d.commentText,
                    d.matchedNickname
                  );
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs"
                    >
                      <div className="truncate pr-2">
                        <span className="font-bold text-white">
                          {d.matchedNickname || cleanNote || 'Гравець Бункера'}
                        </span>
                        {d.matchedNickname && cleanNote && (
                          <span className="ml-1.5 text-[11px] text-slate-400">
                            • {cleanNote}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono font-bold text-emerald-400">
                        +{d.amountUah} ₴
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
