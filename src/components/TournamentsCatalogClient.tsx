'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  Crown,
  ExternalLink,
  Film,
  Radio,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ZSU_CHARITY_FUND_NAME,
  ZSU_MONOBANK_JAR_URL,
} from '@/lib/constants';
import type { Tournament } from '@/lib/types';
import { BUNKER_MEDIA, getTournamentKeyArt } from '@/lib/visual-assets';
import { UaFlag } from './UaFlag';

interface TournamentsCatalogClientProps {
  tournaments: Tournament[];
  jarBalanceUah: number;
}

const MONTHS_UA: Record<string, string> = {
  '01': 'січня',
  '02': 'лютого',
  '03': 'березня',
  '04': 'квітня',
  '05': 'травня',
  '06': 'червня',
  '07': 'липня',
  '08': 'серпня',
  '09': 'вересня',
  '10': 'жовтня',
  '11': 'листопада',
  '12': 'грудня',
};

function formatDateUa(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [year, month, day] = parts;
  const m = MONTHS_UA[month] ?? month;
  return `${Number(day)} ${m} ${year}`;
}

export function TournamentsCatalogClient({
  tournaments,
  jarBalanceUah,
}: TournamentsCatalogClientProps) {
  const [filter, setFilter] = useState<'ALL' | 'LIVE' | 'OPEN' | 'ANNUAL'>(
    'ALL'
  );

  const filtered = tournaments.filter((t) => {
    if (filter === 'LIVE') {
      return t.status === 'PLAYOFF' || t.status === 'GROUP_STAGE';
    }
    if (filter === 'OPEN') {
      return t.status === 'REGISTRATION';
    }
    if (filter === 'ANNUAL') {
      return t.cupType === 'ANNUAL';
    }
    return true;
  });

  const monthlyCups = filtered.filter((t) => t.cupType === 'MONTHLY');
  const annualCups = filtered.filter((t) => t.cupType === 'ANNUAL');

  return (
    <div className="space-y-10 pb-12">
      {/* 1. CINEMATIC VIDEO BANNER + FILTER BAR */}
      <section className="relative overflow-hidden rounded-[34px] border border-amber-400/25 bg-[#060912] shadow-2xl">
        <div className="relative h-64 sm:h-72 w-full overflow-hidden">
          <video
            src={BUNKER_MEDIA.heroVideo}
            poster={BUNKER_MEDIA.heroPoster}
            autoPlay
            loop
            muted
            playsInline
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060912] via-[#060912]/65 to-black/30" />

          <div className="absolute inset-x-6 bottom-5 sm:inset-x-9 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/65 border border-amber-400/35 backdrop-blur-md text-xs font-bold text-amber-300">
                <UaFlag className="w-3.5 h-2.5" />
                <span>Кібер-Бункер 1v1 • {ZSU_CHARITY_FUND_NAME}</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl font-black text-white tracking-[-0.03em]">
                Турніри <span className="text-amber-300">BUNKER FC 1v1</span>
              </h1>

              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Швейцарська система ЛЧ та групові етапи у 2 кола, серії BO3 у Плей-офф,
                AI Auto-VAR та ексклюзивний трофей від воїнів ЗСУ.
              </p>
            </div>

            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('bunker:open-jar'))}
              className="px-6 py-3.5 rounded-full text-xs sm:text-sm font-black bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#040814] hover:brightness-110 transition-all shadow-[0_12px_28px_rgba(245,196,81,0.35)] inline-flex items-center gap-2 self-start lg:self-auto shrink-0"
            >
              <UaFlag className="w-3.5 h-2.5 shrink-0" />
              <span>Банка ЗСУ ({jarBalanceUah.toLocaleString('uk-UA')} ₴)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="px-6 sm:px-9 py-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-[#060912]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Усі турніри' },
                { id: 'LIVE', label: 'LIVE зараз' },
                { id: 'OPEN', label: 'Відкриті капсули' },
                { id: 'ANNUAL', label: 'Підсумковий Кубок Сезону' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                  filter === tab.id
                    ? 'bg-amber-400 text-[#040814]'
                    : 'bg-white/[0.05] text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Link
            href="/"
            className="text-xs font-extrabold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1.5"
          >
            <Film className="w-3.5 h-3.5" />
            <span>Обрати капсулу у 3D-Бункері →</span>
          </Link>
        </div>
      </section>

      {/* 2. PHOTOGRAPHIC KEY-ART TOURNAMENTS GRID */}
      {monthlyCups.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {monthlyCups.map((t) => {
            const count = t.participantCount ?? 0;
            const completedM = t.completedMatchCount ?? 0;
            const totalM = t.totalMatchCount ?? 0;
            const isLive =
              t.status === 'PLAYOFF' || t.status === 'GROUP_STAGE';
            const progressPct = isLive
              ? totalM > 0
                ? Math.min(100, Math.round((completedM / totalM) * 100))
                : 50
              : Math.min(100, Math.round((count / t.maxPlayers) * 100));
            const artSrc = getTournamentKeyArt(t);

            return (
              <Link
                key={t.id}
                href={`/tournaments/${t.slug}`}
                className={`group overflow-hidden rounded-[30px] bg-[#070B14] flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 border shadow-2xl ${
                  isLive
                    ? 'border-white/15 hover:border-sky-400/55'
                    : 'border-amber-400/35 hover:border-amber-300'
                }`}
              >
                {/* 16:9 Photorealistic Bunker Key-Art Header */}
                <div className="relative h-52 w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={artSrc}
                    alt={t.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/40 to-black/25" />

                  <div className="absolute left-5 right-5 top-4 flex items-center justify-between gap-2">
                    {isLive ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF5C39] text-white text-xs font-extrabold shadow-lg">
                        <Radio className="w-3 h-3 animate-pulse" />
                        <span>Плей-офф LIVE</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#040814] text-xs font-extrabold shadow-lg">
                        <Sparkles className="w-3 h-3" />
                        <span>Відкрито набір</span>
                      </span>
                    )}

                    <span className="px-3 py-1 rounded-full bg-black/70 border border-white/15 backdrop-blur-md text-xs text-slate-200 inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-300" />
                      <span>{formatDateUa(t.startDate)}</span>
                    </span>
                  </div>

                  {/* Floating 3D Trophy Render (Monthly live tournament accent only — avoid cluttering future registrations) */}
                  {isLive && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={BUNKER_MEDIA.trophyEmeraldPng}
                      alt=""
                      aria-hidden="true"
                      className="absolute bottom-2 right-5 h-20 w-20 object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.85)]"
                    />
                  )}
                </div>

                <div className="p-6 sm:p-7 space-y-5 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-amber-300">
                      <span>
                        {t.format === 'UCL_SWISS'
                          ? `Швейцарка ЛЧ (${t.swissRounds} турів)`
                          : 'Групи ЛЧ (2 кола)'}
                      </span>
                      <span>•</span>
                      <span>Плей-офф {t.playoffSeriesFormat}</span>
                      <span>•</span>
                      <span>Фінал {t.finalSeriesFormat}</span>
                    </div>
                    <h2 className="font-display text-2xl font-black text-white group-hover:text-amber-300 transition-colors">
                      {t.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {t.subtitle}
                    </p>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-white/[0.08]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          {isLive
                            ? 'Зіграно матчів турніру'
                            : 'Зайнято бойових капсул'}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-white">
                        {isLive
                          ? `${completedM} / ${totalM} (${progressPct}%)`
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

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-300 font-medium">
                        {isLive
                          ? `Банка ЗСУ: ${jarBalanceUah.toLocaleString('uk-UA')} ₴`
                          : `Донат від ${t.entryFeeUah} ₴ на Банку ЗСУ`}
                      </span>
                      <span className="text-xs font-extrabold text-amber-300 inline-flex items-center gap-1">
                        <span>
                          {isLive ? 'Відкрити сітку' : 'Зайняти капсулу'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </section>
      )}

      {/* 3. GRAND FINAL VAULT CARD WITH REAL ZSU TROPHY PHOTO */}
      {annualCups.map((t) => (
        <Link
          key={t.id}
          href={`/tournaments/${t.slug}`}
          className="group relative block overflow-hidden rounded-[32px] border border-amber-400/40 hover:border-amber-300 min-h-[260px] p-7 sm:p-9 transition-all shadow-2xl"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BUNKER_MEDIA.zsuTrophy}
            alt={t.title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060912] via-[#060912]/85 to-black/35" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={BUNKER_MEDIA.trophyGoldPng}
                alt="Кубок Сезону"
                className="w-20 h-20 object-contain shrink-0 drop-shadow-2xl"
              />
              <div className="space-y-1.5 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-extrabold text-amber-300">
                  <Crown className="w-4 h-4" />
                  <span>ПІДСУМКОВИЙ КУБОК СЕЗОНУ • ТОП-{t.maxPlayers} БУНКЕРА</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-black text-white">
                  {t.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  Головна битва року серед чемпіонів благодійних кубків та ТОП-16
                  рейтингу України за ексклюзивну пам’ятну нагороду від воїнів ЗСУ.
                </p>
              </div>
            </div>

            <span className="px-6 py-3.5 rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#040814] group-hover:brightness-110 text-xs font-black inline-flex items-center gap-2 self-start lg:self-center shrink-0 transition-all shadow-xl">
              <span>Детальніше про Гранд-Фінал</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
