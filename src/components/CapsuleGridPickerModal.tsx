'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Search, Shuffle, Sparkles } from 'lucide-react';
import type { Participant } from '@/lib/types';
import { ModalDialog } from './ModalDialog';

interface CapsuleGridPickerModalProps {
  open: boolean;
  onClose: () => void;
  maxSlots: number;
  participants: Participant[];
  selectedSlot: number | null;
  onSelectSlot: (slot: number) => void;
}

function getTier(slot: number): 1 | 2 | 3 | 4 {
  if (slot <= 24) return 1;
  if (slot <= 52) return 2;
  if (slot <= 88) return 3;
  return 4;
}

function formatSlot(slot: number): string {
  return slot >= 100 ? String(slot) : String(slot).padStart(2, '0');
}

export function CapsuleGridPickerModal({
  open,
  onClose,
  maxSlots,
  participants,
  selectedSlot,
  onSelectSlot,
}: CapsuleGridPickerModalProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'FREE' | 'TAKEN'>('ALL');
  const [tierFilter, setTierFilter] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [search, setSearch] = useState('');

  const bySlot = useMemo(() => {
    const map = new Map<number, Participant>();
    participants.forEach((p, idx) => {
      const s = p.slotNumber || idx + 1;
      if (s >= 1 && s <= maxSlots) map.set(s, p);
    });
    return map;
  }, [participants, maxSlots]);

  const freeSlots = useMemo(() => {
    const out: number[] = [];
    for (let s = 1; s <= maxSlots; s++) {
      if (!bySlot.has(s)) out.push(s);
    }
    return out;
  }, [maxSlots, bySlot]);

  const freeCount = freeSlots.length;

  function handleRandomFreeSlot() {
    if (freeSlots.length === 0) return;
    const pick = freeSlots[Math.floor(Math.random() * freeSlots.length)];
    onSelectSlot(pick);
    onClose();
  }

  const slots = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out: number[] = [];
    for (let s = 1; s <= maxSlots; s++) {
      const occ = bySlot.get(s);
      if (statusFilter === 'FREE' && occ) continue;
      if (statusFilter === 'TAKEN' && !occ) continue;
      if (tierFilter !== 0 && getTier(s) !== tierFilter) continue;
      if (q) {
        const sStr = formatSlot(s);
        const nick = occ?.nickname.toLowerCase() ?? '';
        if (!sStr.includes(q) && !`#${sStr}`.includes(q) && !nick.includes(q)) {
          continue;
        }
      }
      out.push(s);
    }
    return out;
  }, [maxSlots, bySlot, statusFilter, tierFilter, search]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Карта Кібер-Капсул Арени (#001–#${formatSlot(maxSlots)})`}
      subtitle={`Зайнято: ${bySlot.size} • Вільно: ${freeCount} місць. Натисніть на будь-яку капсулу, щоб перелетіти 3D-камерою та забронювати місце.`}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Controls Row */}
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['ALL', `Усі (${maxSlots})`],
                ['FREE', `Вільні (${freeCount})`],
                ['TAKEN', `Зайняті (${bySlot.size})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-colors ${
                  statusFilter === k
                    ? 'bg-white text-[#09090B]'
                    : 'bg-white/[0.06] text-slate-300 hover:text-white border border-white/10'
                }`}
              >
                {lbl}
              </button>
            ))}
            {freeCount > 0 && (
              <button
                type="button"
                onClick={handleRandomFreeSlot}
                className="px-3 py-1.5 rounded-full text-xs font-extrabold bg-gradient-to-r from-[#FDE68A] to-[#F5C451] text-[#05070E] hover:brightness-110 inline-flex items-center gap-1.5 transition"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Випадкова вільна</span>
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Номер # або нікнейм..."
              className="w-full sm:w-52 pl-8 pr-3 py-1.5 rounded-full bg-[#090D18] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-300"
            />
          </div>
        </div>

        {/* Tier Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              [0, 'Усі 4 яруси'],
              [1, 'Ярус 1 (#01–24)'],
              [2, 'Ярус 2 (#25–52)'],
              [3, 'Ярус 3 (#53–88)'],
              [4, 'Ярус 4 (#89–128)'],
            ] as const
          ).map(([tId, lbl]) => (
            <button
              key={tId}
              type="button"
              onClick={() => setTierFilter(tId)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold transition-all border ${
                tierFilter === tId
                  ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* 128-Capsule Interactive Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-2 max-h-[48vh] overflow-y-auto pr-1">
          {slots.map((s) => {
            const occ = bySlot.get(s);
            const isSelected = selectedSlot === s;
            const isClub = occ?.badge === 'BROTHERS_CLUB';
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  onSelectSlot(s);
                  onClose();
                }}
                className={`p-2 rounded-xl border text-left transition-all flex flex-col justify-between min-h-[58px] ${
                  isSelected
                    ? 'bg-amber-400/25 border-amber-300 ring-2 ring-amber-400/40'
                    : occ
                      ? isClub
                        ? 'bg-amber-400/10 hover:bg-amber-400/20 border-amber-400/35'
                        : 'bg-emerald-400/10 hover:bg-emerald-400/20 border-emerald-400/30'
                      : 'bg-sky-400/10 hover:bg-sky-400/20 border-sky-400/25'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-black text-white">
                    #{formatSlot(s)}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      occ
                        ? isClub
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                        : 'bg-sky-400'
                    }`}
                  />
                </div>
                <div className="mt-1 truncate text-[10px] font-bold">
                  {occ ? (
                    <span className="text-slate-100">{occ.nickname}</span>
                  ) : (
                    <span className="text-sky-300 inline-flex items-center gap-0.5">
                      <Sparkles className="w-2.5 h-2.5 shrink-0" />
                      <span>ВІЛЬНО</span>
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-400" />
              <span>Вільна капсула</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Гравець Арени</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>BROTHERS CLUB</span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Миттєве наведення 3D-камери</span>
          </span>
        </div>
      </div>
    </ModalDialog>
  );
}
