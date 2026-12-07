'use client';

import React, { useState } from 'react';
import { Bot, ExternalLink } from 'lucide-react';
import { AutoVarDemoModal } from './AutoVarDemoModal';
import { UaFlag } from './UaFlag';

export function RulesActionButtons() {
  const [autoVarOpen, setAutoVarOpen] = useState(false);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setAutoVarOpen(true)}
          className="px-5 py-3 rounded-full text-xs sm:text-sm font-extrabold bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/40 text-emerald-200 transition-colors inline-flex items-center gap-2"
        >
          <Bot className="w-4 h-4" />
          <span>Випробувати AI Auto-VAR</span>
        </button>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('bunker:open-jar'))}
          className="px-5 py-3 rounded-full text-xs sm:text-sm font-extrabold bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-white transition-colors inline-flex items-center gap-2"
        >
          <UaFlag className="w-3.5 h-2.5 shrink-0" />
          <span>Відкрити Банку ЗСУ</span>
          <ExternalLink className="w-4 h-4" />
        </button>
      </div>

      <AutoVarDemoModal
        open={autoVarOpen}
        onClose={() => setAutoVarOpen(false)}
      />
    </>
  );
}
