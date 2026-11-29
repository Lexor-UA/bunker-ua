'use client';

import { useState } from 'react';
import { BUNKER_MEDIA } from '@/lib/visual-assets';
import { buildPersonalizedJarUrl } from '@/lib/monobank-client';
import type { JarState, User } from '@/lib/types';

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
  const [copiedCard, setCopiedCard] = useState(false);

  if (!isOpen) return null;

  const personalUrl = buildPersonalizedJarUrl(
    jar.jarUrl,
    currentUser?.nickname ?? null,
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

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xl"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-amber-400/30 bg-[#07090F]/95 shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Visual Hero Header with ZSU Trophy Photo */}
        <div className="relative h-48 w-full overflow-hidden">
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

          <div className="absolute bottom-4 left-6 right-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                🇺🇦 100% на Project Ukraine • ЗСУ
              </span>
              <h2 className="mt-1.5 text-2xl font-black tracking-tight text-white">
                Жива Банка Бункера
              </h2>
            </div>
            <div className="text-right">
              <div className="font-mono text-2xl font-black text-emerald-400">
                {jar.balanceUah.toLocaleString('uk-UA')} ₴
              </div>
              <div className="text-xs text-slate-300">
                із цілі {jar.goalUah.toLocaleString('uk-UA')} ₴ ({jar.progressPct}%)
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {/* Progress Bar */}
          <div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-white/10 p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-400 transition-all duration-700"
                style={{ width: `${Math.max(5, jar.progressPct)}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
              <span>Підтримали вже {jar.donorsCount} учасників арени</span>
              <span>
                Переможець турніру отримує пам’ятну нагороду від воїнів ЗСУ 🎖️
              </span>
            </div>
          </div>

          {/* Preset Amounts + QR */}
          <div className="grid gap-5 md:grid-cols-[1fr_180px]">
            <div className="space-y-4">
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
                  className="mt-2.5 w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 font-mono text-sm text-white outline-none focus:border-amber-400"
                />
              </div>

              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-3.5 text-xs text-slate-300">
                <div className="font-bold text-emerald-300">
                  Авто-бейдж «Меценат ЗСУ» у профілі та на 3D-трибуні
                </div>
                <p className="mt-1 text-slate-400">
                  Посилання автоматично підставляє коментар{' '}
                  <code className="rounded bg-black/60 px-1.5 py-0.5 text-amber-300">
                    BUNKER {currentUser?.nickname || 'ВашНік'}
                  </code>{' '}
                  — Monobank миттєво підсвітить ваш внесок на LED-табло Бункера!
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={personalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3 text-center text-sm font-black text-black shadow-[0_0_25px_rgba(245,196,81,0.35)] transition hover:brightness-110"
                >
                  Поповнити Банку Monobank ({amount} ₴) ↗
                </a>
                <button
                  type="button"
                  onClick={copyCard}
                  className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 font-mono text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                >
                  {copiedCard ? '✓ Картку скопійовано' : `💳 ${jar.cardFormatted}`}
                </button>
              </div>
            </div>

            {/* Scannable QR Box */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-center">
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
                Скануй смартфоном у додатку Monobank
              </span>
            </div>
          </div>

          {/* Live Recent Donors Feed */}
          {jar.recentDonations.length > 0 && (
            <div className="border-t border-white/10 pt-4">
              <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                Останні донати гравців Бункера
              </div>
              <div className="grid max-h-36 gap-2 overflow-y-auto sm:grid-cols-2">
                {jar.recentDonations.slice(0, 6).map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs"
                  >
                    <div className="truncate pr-2">
                      <span className="font-bold text-white">
                        {d.matchedNickname || d.commentText || 'Гравець Бункера'}
                      </span>
                      {d.commentText && d.matchedNickname && (
                        <span className="ml-1.5 text-[11px] text-slate-400">
                          • {d.commentText.replace(/^BUNKER\s+/i, '')}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono font-bold text-emerald-400">
                      +{d.amountUah} ₴
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
