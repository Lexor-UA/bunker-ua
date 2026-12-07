'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  Crown,
  Gift,
  Handshake,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { ZSU_MONOBANK_JAR_URL } from '@/lib/constants';
import { UaFlag } from './UaFlag';

type EcosystemTab = 'CUPS' | 'PARTNERS' | 'PROCLUBS_11V11';

export function EcosystemRoadmapSection() {
  const [tab, setTab] = useState<EcosystemTab>('CUPS');
  const [clubName, setClubName] = useState('');
  const [platform, setPlatform] = useState<'PS5' | 'PC' | 'XBOX'>('PS5');
  const [captainTg, setCaptainTg] = useState('');
  const [rosterSize, setRosterSize] = useState('11–14 гравців');
  const [submittedClub, setSubmittedClub] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('bunker_11v11_prereg');
      if (saved) setSubmittedClub(saved);
    } catch {
      // ignore
    }
  }, []);

  function handleProClubsSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!clubName.trim() || !captainTg.trim()) return;
    const summary = `${clubName.trim()} (${platform} • ${rosterSize} • ${captainTg.trim()})`;
    try {
      window.localStorage.setItem('bunker_11v11_prereg', summary);
    } catch {
      // ignore
    }
    setSubmittedClub(summary);
  }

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
            <span>Екосистема БУНКЕР UA • Від #1 1v1 до Ліги 11х11</span>
          </div>
          <h2 className="font-display text-xl sm:text-3xl font-extrabold text-white">
            Прозора Турнірна Екосистема, Партнерство & Про-Ліга 11х11
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Будуємо український стандарт чесного кіберфутболу: регулярні кубки
            1v1, податково-чисті призові сертифікати, меценатська підтримка ЗСУ
            та скаутинг у майбутній кубок клубів 11х11.
          </p>
        </div>

        {/* Section Switcher */}
        <div className="flex flex-wrap gap-1.5 bg-[#070B16] p-1.5 rounded-2xl sm:rounded-full border border-white/10 shrink-0">
          {(
            [
              ['CUPS', '🏆 Кубки & Призи 0%'],
              ['PARTNERS', '🤝 Партнерам (3 пакети)'],
              ['PROCLUBS_11V11', '⚽ Міст у 11х11'],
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

      {/* TAB 1: CUPS & TAX-FREE NON-CASH PRIZES */}
      {tab === 'CUPS' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-[#090D18] border border-white/10 space-y-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
              <Trophy className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-extrabold text-white">
              Weekend Cups & Defenders Cup
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Щомісячні Major-турніри на 128 капсул (Swiss ЛЧ), швидкі вихідні
              Weekend Fast Cups та окремий{' '}
              <strong className="text-amber-200">
                Кубок Захисників і Ветеранів України 1v1
              </strong>{' '}
              з пільговою квотою.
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
              кодексом.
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
              відкриту банку Project Ukraine. Повний реєстр чеків і звітів
              доступний у модальному вікні{' '}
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

      {/* TAB 2: 3 SPONSOR PACKAGES */}
      {tab === 'PARTNERS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-[#090D18] border border-white/15 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="text-[11px] font-mono font-bold text-sky-300 uppercase">
                  Пакет 1 • Start
                </div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Призовий Партнер
                </h3>
                <div className="font-mono text-base font-black text-sky-200">
                  Сертифікати / від 3 000 ₴
                </div>
                <ul className="text-xs text-slate-300 space-y-1.5 pt-1">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                    <span>Вручення сертифікатів переможцям Weekend Cup</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                    <span>Згадка бренду в Telegram та сторінці турніру</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#0A1020] border border-emerald-400/40 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="text-[11px] font-mono font-bold text-emerald-300 uppercase">
                  Пакет 2 • Broadcast
                </div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Офіційний Партнер Сезону
                </h3>
                <div className="font-mono text-base font-black text-emerald-300">
                  10 000 – 25 000 ₴
                </div>
                <ul className="text-xs text-slate-300 space-y-1.5 pt-1">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                    <span>Логотип на 3D Jumbotron-табло Бункера та OBS</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                    <span>Інтеграція у фінали 128-місцевих Swiss ЛЧ</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-gradient-to-b from-amber-400/15 to-[#090D18] border border-amber-400/50 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-amber-300 uppercase">
                  <Crown className="w-3.5 h-3.5" />
                  <span>Пакет 3 • Title Patron</span>
                </div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Титульний Меценат Кубка
                </h3>
                <div className="font-mono text-base font-black text-gold">
                  від 40 000 ₴ • Цільовий грант
                </div>
                <ul className="text-xs text-slate-200 space-y-1.5 pt-1">
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>Офіційний неймінг Кубка місяця та 3D-трофею</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>Спільний публічний КСВ-звіт допомоги ЗСУ</span>
                  </li>
                </ul>
              </div>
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
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={ZSU_MONOBANK_JAR_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-extrabold text-white inline-flex items-center gap-1.5"
              >
                <Handshake className="w-3.5 h-3.5 text-amber-300" />
                <span>Стати Меценатом ЗСУ</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BRIDGE TO 11v11 PRO CLUBS */}
      {tab === 'PROCLUBS_11V11' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-[11px] font-mono font-bold text-emerald-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Фінальний етап масштабування • Місяць 3+</span>
            </div>
            <h3 className="font-display text-lg sm:text-xl font-extrabold text-white">
              Ваш рейтинг 1v1 ELO — це перепустка в Лігу 11х11 Pro Clubs
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Кожен зіграний турнір 1v1 наповнює ваш скаутський паспорт (ELO,
              AI xG, точність пасів). Вже скоро топ-капітани України зможуть
              збирати склади 11х11 через нашу єдину базу гравців, AI Auto-VAR та
              3D-студію.
            </p>
            <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-300">
              <span className="px-3 py-1 rounded-full bg-white/[0.05] border border-white/10">
                ✓ Валідація 11х11 по фото-скріншотах
              </span>
              <span className="px-3 py-1 rounded-full bg-white/[0.05] border border-white/10">
                ✓ Офіційний драфт із гравців 1v1 рейтингу
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 p-5 rounded-2xl bg-[#090D18] border border-emerald-400/30 space-y-3">
            {submittedClub ? (
              <div className="space-y-2.5 text-center py-2">
                <Award className="w-8 h-8 text-emerald-300 mx-auto" />
                <div className="text-sm font-extrabold text-white">
                  Заявку клубу зафіксовано!
                </div>
                <p className="text-xs text-emerald-200 font-mono">
                  {submittedClub}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedClub(null)}
                  className="text-[11px] text-slate-400 underline hover:text-white"
                >
                  Подати ще один клуб
                </button>
              </div>
            ) : (
              <form onSubmit={handleProClubsSubmit} className="space-y-2.5">
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-300" />
                  <span>Передреєстрація капітана клубу 11х11</span>
                </div>
                <input
                  type="text"
                  required
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="Назва клубу (напр. BROTHERS FC)"
                  className="w-full px-3.5 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={platform}
                    onChange={(e) =>
                      setPlatform(e.target.value as 'PS5' | 'PC' | 'XBOX')
                    }
                    className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                  >
                    <option value="PS5">New-Gen (PS5 / XSX)</option>
                    <option value="PC">PC Cross-Play</option>
                    <option value="XBOX">Xbox Series</option>
                  </select>
                  <select
                    value={rosterSize}
                    onChange={(e) => setRosterSize(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                  >
                    <option value="8–10 гравців">8–10 гравців</option>
                    <option value="11–14 гравців">11–14 гравців</option>
                    <option value="15+ гравців">15+ гравців</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={captainTg}
                  onChange={(e) => setCaptainTg(e.target.value)}
                  placeholder="@telegram капітана"
                  className="w-full px-3.5 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-full bg-emerald-400 text-[#05070E] text-xs font-extrabold hover:brightness-110 transition-all"
                >
                  Забронювати слот 11х11
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
