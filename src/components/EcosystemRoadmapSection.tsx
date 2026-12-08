'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Crown,
  Gift,
  Handshake,
  Radio,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Tv,
} from 'lucide-react';
import { ZSU_MONOBANK_JAR_URL } from '@/lib/constants';
import { UaFlag } from './UaFlag';

type EcosystemTab = 'CUPS_1V1' | 'STREAMERS_PARTNERS';

export function EcosystemRoadmapSection() {
  const [tab, setTab] = useState<EcosystemTab>('CUPS_1V1');

  useEffect(() => {
    try {
      const legacyKey = ['bunker', ['11', 'v', '11'].join(''), 'prereg'].join('_');
      window.localStorage.removeItem(legacyKey);
    } catch {
      // ignore storage errors
    }
  }, []);

  return (
    <section className="glass-panel rounded-[30px] p-5 sm:p-8 space-y-6 border border-amber-400/25 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-400/10 blur-3xl"
      />

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-[11px] font-mono font-bold text-amber-200 uppercase tracking-wider">
            <UaFlag className="w-3.5 h-2.5 shrink-0" />
            <span>Екосистема БУНКЕР UA • 100% Фокус на 1 на 1</span>
          </div>
          <h2 className="font-display text-xl sm:text-3xl font-extrabold text-white">
            Прозора Турнірна Екосистема 1v1, Стріми &amp; Меценатство
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Будуємо український стандарт чесних змагань 1 на 1 в EA SPORTS FC:
            щоденні рейтингові дуелі ELO, кубки на 128 капсул, податково-чисті
            призові сертифікати та пряма підтримка ЗСУ.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-[#070B16] p-1.5 rounded-2xl sm:rounded-full border border-white/10 shrink-0">
          {(
            [
              ['CUPS_1V1', '⚔️ Формати 1v1 & Чесна Гра'],
              ['STREAMERS_PARTNERS', '📺 Стрімерам & Меценатам'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition-all ${
                tab === id
                  ? 'bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#05070E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: PURE 1V1 FORMATS & TAX-FREE PRIZES */}
      {tab === 'CUPS_1V1' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-[#090D18] border border-white/10 space-y-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
              <Swords className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-extrabold text-white">
              ELO Дуелі 1v1, Swiss ЛЧ &amp; Fast Cups
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Щоденні рейтингові дуелі 1v1 (ELO Ladder), регулярні Major-кубки на
              128 капсул за Швейцарською системою Ліги Чемпіонів, вихідні{' '}
              <strong className="text-amber-200">Weekend Fast Cups</strong> та
              окремі турніри на підтримку Захисників України.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-[#090D18] border border-emerald-400/25 space-y-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
              <Gift className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-extrabold text-white">
              Сертифікати без податків (ст. 165.1.39)
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Призи видаються у негрошовій формі (картки PSN, Rozetka, девайси,
              пам’ятні кубки від воїнів). До{' '}
              <strong className="text-emerald-300">2 161,75 ₴</strong> на
              переможця — без ПДФО та військового збору згідно з Податковим
              кодексом України.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-[#090D18] border border-sky-400/25 space-y-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-400/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-extrabold text-white">
              100% Цільові внески на ЗСУ
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Добровільні цільові благодійні внески учасників спрямовуються на
              відкриту банку Project Ukraine. Повний реєстр переказів та живий
              баланс доступні у вікні{' '}
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent('bunker:open-jar'))
                }
                className="underline text-amber-300 font-bold"
              >
                Банка ЗСУ
              </button>
              .
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: STREAMERS & PATRON PACKAGES */}
      {tab === 'STREAMERS_PARTNERS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-[#090D18] border border-sky-400/30 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-sky-300 uppercase">
                  <Tv className="w-3.5 h-3.5" />
                  <span>Стрімерам 1v1 • OBS Ready</span>
                </div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Живий Оверлей Трансляції
                </h3>
                <div className="font-mono text-sm font-black text-sky-200 inline-flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                  <span>1920×1080 Browser Source</span>
                </div>
                <ul className="text-xs text-slate-300 space-y-1.5 pt-1">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                    <span>Готове посилання OBS у кожній Кімнаті матчу 1v1</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                    <span>Авто-оновлення рахунку BO3 та Банки ЗСУ в реальному часі</span>
                  </li>
                </ul>
              </div>
              <Link
                href="/tournaments"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sky-300 hover:underline pt-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Обрати матч для стріму →</span>
              </Link>
            </div>

            <div className="p-5 rounded-2xl bg-[#0A1020] border border-emerald-400/40 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="text-[11px] font-mono font-bold text-emerald-300 uppercase">
                  Партнерство • Broadcast 1v1
                </div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Офіційний Партнер Сезону
                </h3>
                <div className="font-mono text-base font-black text-emerald-300">
                  Сертифікати / 10 000 – 25 000 ₴
                </div>
                <ul className="text-xs text-slate-300 space-y-1.5 pt-1">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                    <span>Логотип на 3D Jumbotron-табло Бункера та OBS</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                    <span>Інтеграція у фінали 128-місцевих Swiss ЛЧ 1v1</span>
                  </li>
                </ul>
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300/90">
                <Trophy className="w-3.5 h-3.5" />
                <span>Призові сертифікати PSN / девайси</span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-gradient-to-b from-amber-400/15 to-[#090D18] border border-amber-400/50 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-amber-300 uppercase">
                  <Crown className="w-3.5 h-3.5" />
                  <span>Меценатство • Title Patron</span>
                </div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Титульний Меценат Кубка 1v1
                </h3>
                <div className="font-mono text-base font-black text-gold">
                  від 40 000 ₴ • Цільовий грант ЗСУ
                </div>
                <ul className="text-xs text-slate-200 space-y-1.5 pt-1">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>Офіційний неймінг Кубка місяця 1v1 та 3D-трофею</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>Спільний публічний КСВ-звіт допомоги ЗСУ</span>
                  </li>
                </ul>
              </div>
              <a
                href={ZSU_MONOBANK_JAR_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300 hover:underline"
              >
                <Handshake className="w-3.5 h-3.5" />
                <span>Підтримати Банку ЗСУ →</span>
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-400">
              Партнерські та меценатські внески оформлюються прозоро з публічною
              звітністю на{' '}
              <Link href="/rules" className="text-amber-300 underline font-semibold">
                сторінці Регламенту
              </Link>
              .
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
