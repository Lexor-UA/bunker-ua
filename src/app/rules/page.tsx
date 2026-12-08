import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Crown,
  ExternalLink,
  Gift,
  HeartHandshake,
  Scale,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  EA_OFFICIAL_DISCLAIMER_EN,
  EA_OFFICIAL_DISCLAIMER_UA,
  ZSU_CHARITY_FUND_NAME,
  ZSU_MONOBANK_CARD,
  ZSU_MONOBANK_JAR_URL,
} from '@/lib/constants';
import { listTournaments } from '@/lib/tournament-engine';
import { HoloCard } from '@/components/HoloCard';
import { RulesActionButtons } from '@/components/RulesActionButtons';
import { MonoPrizeJarSvg, UaFlag } from '@/components/UaFlag';

export const dynamic = 'force-dynamic';

export default function RulesAndCompliancePage() {
  const tournaments = listTournaments();
  const openCup =
    tournaments.find((t) => t.status === 'REGISTRATION' && t.cupType === 'MONTHLY') ??
    tournaments.find((t) => t.status === 'REGISTRATION') ??
    tournaments[0] ??
    null;
  return (
    <div className="max-w-[1520px] mx-auto px-4 sm:px-8 lg:px-12 pt-8 sm:pt-10 space-y-10 pb-12">
      {/* 1. CLEAN HEADER + CHARITY JAR */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 glass-panel rounded-[32px] border border-white/[0.1] p-7 sm:p-9 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs font-bold text-white">
              <UaFlag className="w-3.5 h-2.5" />
              <span>Офіційний регламент • Cyber Vault OS 2.0</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-[-0.03em]">
              Правила турніру та{' '}
              <span className="text-gradient-gold">підтримка ЗСУ</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              BUNKER FC 1v1 поєднує формати{' '}
              <strong className="text-white">
                Ліги Чемпіонів (Швейцарська система на 7 турів або групи у 2
                кола + Плей-офф BO3)
              </strong>
              , миттєве суддівство{' '}
              <strong className="text-emerald-300">AI Auto-VAR</strong> та 100%
              цільові благодійні внески на{' '}
              <strong className="text-white">{ZSU_CHARITY_FUND_NAME}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={openCup ? `/tournaments/${openCup.slug}` : '/tournaments'}
              className="px-6 py-3 rounded-full text-xs sm:text-sm font-extrabold bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#040814] hover:brightness-110 transition-all inline-flex items-center gap-2"
            >
              <span>Подати заявку на турнір 1v1</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <RulesActionButtons />
          </div>
        </div>

        {/* Right: Monobank Jar Summary */}
        <HoloCard
          variant="diia"
          className="lg:col-span-5 diia-card-surface rounded-[32px] border border-white/15 p-7 sm:p-8 flex flex-col justify-between gap-6"
        >
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#040A18]/85 border border-white/15 text-xs font-bold text-white">
                <HeartHandshake className="w-3.5 h-3.5 text-gold" />
                <span>Спільна Банка ЗСУ</span>
              </span>
              <div className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-[-0.03em] pt-1">
                від <span className="text-gold">10 ₴</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Добровільні цільові благодійні внески на статутну підтримку ЗСУ
                (Project Ukraine). Усі перекази відкрито відображаються на табло
                Арени.
              </p>
            </div>

            <MonoPrizeJarSvg className="w-20 h-24 shrink-0" />
          </div>

          <div className="relative z-10 p-4 rounded-2xl bg-[#040A18]/85 border border-white/10 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Картка Банки ЗСУ:</span>
              <span className="font-mono font-extrabold text-gold">
                {ZSU_MONOBANK_CARD}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
              <span className="text-slate-400">Посилання Monobank:</span>
              <a
                href={ZSU_MONOBANK_JAR_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-sky-300 hover:text-gold inline-flex items-center gap-1 transition-colors"
              >
                <span>send.monobank.ua/jar/6aFeFX1Lk2</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </HoloCard>
      </section>

      {/* 2. FORMATS & EA FC LOBBY RULES */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-[32px] border border-white/[0.1] p-7 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-white font-display text-xl font-extrabold">
            <Shuffle className="w-5 h-5 text-sky-300" />
            <h2>Формати змагань: Швейцарка ЛЧ & Групи</h2>
          </div>

          <div className="space-y-3.5 text-xs sm:text-sm text-slate-300">
            <div className="p-4 rounded-2xl bg-[#040A18]/75 border border-white/[0.08] flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block mb-0.5">
                  Швейцарська система ЛЧ (до 128 капсул)
                </strong>
                Усі учасники грають 7 турів без вильоту з різними суперниками
                по силі (перемога = 3 очки, нічия = 1 очко). ТОП-16 загальної
                таблиці виходять у Плей-офф BO3.
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#040A18]/75 border border-white/[0.08] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-gold shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block mb-0.5">
                  Груповий етап у 2 кола + Вільний графік
                </strong>
                У групових кубках пари грають вдома та на виїзді, узгоджуючи
                час напряму в Telegram або через живий статус «Біля консолі».
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#040A18]/75 border border-white/[0.08] flex items-start gap-3">
              <Crown className="w-5 h-5 text-gold shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block mb-0.5">
                  Динамічний ELO & Очки Сезону (Гранд-Фінал ТОП-16)
                </strong>
                За перемоги й призові місця гравці отримують очки Сезону для
                відбору в Підсумковий Гранд-Фінал ТОП-16 України.
              </div>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-[32px] border border-white/[0.1] p-7 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-white font-display text-xl font-extrabold">
            <Scale className="w-5 h-5 text-gold" />
            <h2>Налаштування лобі EA SPORTS FC 26 / FC 27</h2>
          </div>

          <div className="space-y-3.5 text-xs sm:text-sm text-slate-300">
            <div className="p-4 rounded-2xl bg-[#040A18]/75 border border-white/[0.08] flex items-start gap-3">
              <Trophy className="w-5 h-5 text-gold shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block mb-0.5">
                  Ultimate Team 1v1 vs Kick-Off 95 OVR (Cross-Play)
                </strong>
                Режим фіксується сторінкою конкретного турніру: або{' '}
                <strong className="text-white">Ultimate Team 1v1</strong>{' '}
                (власний склад FUT), або{' '}
                <strong className="text-white">
                  Online Friendlies / 95 OVR Рівні склади
                </strong>
                . Тайм — 6 хвилин, швидкість — Normal, керування — Tactical /
                Competitive.
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#040A18]/75 border border-white/[0.08] flex items-start gap-3">
              <Bot className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block mb-0.5">
                  Фіксація результату через AI Auto-VAR + SHA-256
                </strong>
                Після фінального свистка гравці завантажують скріншот у Кімнаті
                матчу. Gemini Vision зчитує рахунок, xG, удари й володіння;
                повторні/підроблені фото блокуються криптохешем SHA-256.
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#040A18]/75 border border-white/[0.08] flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block mb-0.5">
                  Розрив з&apos;єднання та арбітраж
                </strong>
                У разі дисконекту дограються лише хвилини, що залишилися, зі
                збереженням поточного рахунку та вилучень. Спірні ситуації
                розглядає AI-Арбітр і Головний Суддя Бункера.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. LEGAL TRANSPARENCY, NON-CASH PRIZES & PUBLIC OFFER */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-[32px] border border-emerald-400/25 p-7 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5 text-white font-display text-xl font-extrabold">
            <Gift className="w-5 h-5 text-emerald-300" />
            <h2>Негрошові призи та податкова чистота (ст. 165.1.39 ПКУ)</h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Усі нагороди та подарункові сертифікати партнерів (картки
            поповнення PSN, Rozetka, геймерські девайси та сувеніри від ЗСУ)
            вручаються виключно у негрошовій формі. Згідно з пп. 165.1.39
            Податкового кодексу України негрошові призи вартістю до{' '}
            <strong className="text-emerald-300">2 161,75 ₴</strong> не
            обкладаються ПДФО та військовим збором.
          </p>
        </div>

        <div className="glass-panel rounded-[32px] border border-white/[0.1] p-7 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5 text-white font-display text-xl font-extrabold">
            <ShieldCheck className="w-5 h-5 text-sky-300" />
            <h2>Публічна оферта та EA Community Guidelines</h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Усі внески на турніри є добровільними цільовими благодійними
            пожертвами на користь ЗСУ (Project Ukraine) та не є азартними іграми
            чи парі. Платформа дотримується вимог{' '}
            <span className="text-white font-semibold">
              {EA_OFFICIAL_DISCLAIMER_EN}
            </span>{' '}
            — {EA_OFFICIAL_DISCLAIMER_UA}
          </p>
        </div>
      </section>
    </div>
  );
}
