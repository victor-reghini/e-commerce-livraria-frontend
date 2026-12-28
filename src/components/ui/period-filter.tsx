'use client';

import React, { useState } from 'react';
import { storeToday } from '@/lib/utils/promotion';
import type { Period } from '@/types/history';
import { Input } from './input';

const PRESETS = [
  { value: 'ALL', label: 'Todo o período' },
  { value: '1', label: 'Hoje' },
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '365', label: 'Últimos 365 dias' },
  { value: 'CUSTOM', label: 'Escolher datas' },
];

function lastDays(days: number): Period {
  return { from: storeToday(Date.now() - (days - 1) * 24 * 60 * 60 * 1000), to: storeToday() };
}

const isTyping = (day?: string) => day !== undefined && day < '2000';
const isInverted = (p: Period) => Boolean(p.from && p.to && p.to < p.from);

/** Filtro de período dos históricos: atalhos ou datas escolhidas. */
export function PeriodFilter({ value, onChange }: { value: Period; onChange: (next: Period) => void }) {
  const [preset, setPreset] = useState('ALL');
  const [draft, setDraft] = useState<Period>({});

  const choose = (next: string) => {
    setPreset(next);
    if (next === 'ALL') onChange({});
    else if (next === 'CUSTOM') setDraft(value);
    else onChange(lastDays(Number(next)));
  };

  // Só vale o período completo e na ordem: enquanto o ano é digitado, a data passa por 0002, 0020...
  const edit = (next: Period) => {
    setDraft(next);
    if (isTyping(next.from) || isTyping(next.to) || isInverted(next)) return;
    onChange(next);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={preset}
        onChange={(e) => choose(e.target.value)}
        aria-label="Filtrar por período"
        className="h-9 rounded-md border border-input bg-card px-2.5 text-xs"
      >
        {PRESETS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
      {preset === 'CUSTOM' && (
        <>
          <Input
            type="date"
            aria-label="Início do período"
            value={draft.from ?? ''}
            onChange={(e) => edit({ ...draft, from: e.target.value || undefined })}
            className="h-9 w-36 text-xs"
          />
          <span className="text-xs text-muted-foreground">até</span>
          <Input
            type="date"
            aria-label="Fim do período"
            value={draft.to ?? ''}
            onChange={(e) => edit({ ...draft, to: e.target.value || undefined })}
            className="h-9 w-36 text-xs"
          />
          {isInverted(draft) && (
            <span role="alert" className="text-xs text-destructive">
              O fim é antes do início.
            </span>
          )}
        </>
      )}
    </div>
  );
}
