'use client';

import React from 'react';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import type { PromotionChange, PromotionImportPreview, PromotionImportRow } from '@/types/promotions';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

const MAX_VISIBLE = 300;

const ACTION_LABEL = { DEFINIR: 'Gravar promoção', ENCERRAR: 'Encerrar promoção', SEM_MUDANCA: 'Sem mudança' };

const formatDay = (day: string | null) => (day ? day.split('-').reverse().join('/') : '');

function describe(price: number | null, startsOn: string | null, endsOn: string | null): string {
  if (!price) return 'Sem promoção';
  const period = [startsOn && `de ${formatDay(startsOn)}`, endsOn && `até ${formatDay(endsOn)}`].filter(Boolean).join(' ');
  return `${formatCurrencyBRL(price)}${period ? ` (${period})` : ''}`;
}

/** Erros primeiro, depois o que muda: é o que o dono precisa ver antes de gravar. */
const rank = (row: PromotionImportRow) => (row.error ? 0 : row.action === 'SEM_MUDANCA' ? 2 : 1);

interface PromotionImportModalProps {
  fileName: string;
  preview: PromotionImportPreview;
  isSaving: boolean;
  onConfirm: (changes: PromotionChange[]) => void;
  onClose: () => void;
}

export function PromotionImportModal({ fileName, preview, isSaving, onConfirm, onClose }: PromotionImportModalProps) {
  const rows = [...preview.rows].sort((a, b) => rank(a) - rank(b) || a.line - b.line);
  const canSave = preview.errors === 0 && preview.changes > 0;

  const confirm = () =>
    onConfirm(
      preview.rows
        .filter((r) => r.skuId && !r.error && r.action !== 'SEM_MUDANCA')
        .map((r) => ({
          skuId: r.skuId!,
          promotionalPrice: r.promotionalPrice,
          startsOn: r.startsOn,
          endsOn: r.endsOn,
        }))
    );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        className="bg-card border border-border w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl shadow-2xl"
      >
        <div className="flex items-start justify-between p-5 border-b border-border">
          <div>
            <h2 id="import-title" className="text-base font-bold text-foreground">Conferir planilha antes de gravar</h2>
            <p className="text-xs text-muted-foreground mt-1">
              {fileName}: {preview.totalRows} {preview.totalRows === 1 ? 'linha' : 'linhas'} ·{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">{preview.changes} com mudança</strong> ·{' '}
              {preview.unchanged} sem mudança ·{' '}
              <strong className={preview.errors > 0 ? 'text-destructive' : ''}>{preview.errors} com erro</strong>
            </p>
          </div>
          <button type="button" aria-label="Fechar" onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-auto flex-1">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted text-muted-foreground sticky top-0">
              <tr>
                <th className="px-4 py-2">Linha</th>
                <th className="px-3 py-2">Livro</th>
                <th className="px-3 py-2 text-right whitespace-nowrap">Preço de Capa</th>
                <th className="px-3 py-2">Hoje</th>
                <th className="px-3 py-2">Vai ficar</th>
                <th className="px-3 py-2">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.slice(0, MAX_VISIBLE).map((r) => (
                <tr key={r.line} className={r.error ? 'bg-destructive/5' : ''}>
                  <td className="px-4 py-2">{r.line}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-foreground">{r.title || '—'}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{r.code}</div>
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{r.price !== null ? formatCurrencyBRL(r.price) : '—'}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {r.skuId ? describe(r.currentPromotionalPrice, r.currentStartsOn, r.currentEndsOn) : '—'}
                  </td>
                  <td className="px-3 py-2">{r.error ? '—' : describe(r.promotionalPrice, r.startsOn, r.endsOn)}</td>
                  <td className="px-3 py-2">
                    {r.error ? (
                      <span className="text-destructive font-medium">{r.error}</span>
                    ) : (
                      <span className={r.action === 'SEM_MUDANCA' ? 'text-muted-foreground' : 'font-medium'}>
                        {r.action && ACTION_LABEL[r.action]}
                      </span>
                    )}
                    {r.warning && <div className="text-amber-700 dark:text-amber-400">{r.warning}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > MAX_VISIBLE && (
            <p className="p-3 text-center text-xs text-muted-foreground">
              Mostrando as {MAX_VISIBLE} primeiras linhas, com os erros no começo. Todas serão consideradas.
            </p>
          )}
        </div>

        <div className="p-4 border-t border-border flex flex-wrap items-center justify-end gap-3">
          <p className="flex-1 text-xs text-muted-foreground">
            {preview.errors > 0
              ? 'Nada será gravado enquanto houver erro. Corrija a planilha e importe de novo.'
              : preview.changes === 0
                ? 'A planilha está igual ao que já vale na loja.'
                : 'A gravação é feita de uma vez: ou todas as linhas, ou nenhuma.'}
          </p>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
            Cancelar
          </Button>
          <Button size="sm" onClick={confirm} disabled={!canSave} isLoading={isSaving}>
            Gravar {preview.changes} {preview.changes === 1 ? 'mudança' : 'mudanças'}
          </Button>
        </div>
      </div>
    </div>
  );
}
