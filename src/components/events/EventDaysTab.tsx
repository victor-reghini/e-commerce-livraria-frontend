'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { fairEventsApi } from '@/lib/api/events';
import { useAuthStore } from '@/lib/stores/authStore';
import { exportEventDayCsv, openPrintableEventDay } from '@/lib/utils/eventDayPrint';
import { formatPeriodDate } from '@/lib/utils/eventReportPrint';
import { formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import type { EventDayDetail, EventDayStatus, FairEventDetail, PaymentMethod } from '@/types/events';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, CalendarCheck, Download, Lock, LockOpen, Printer } from 'lucide-react';
import { useEventDays } from './eventDays';

interface EventDaysTabProps {
  detail: FairEventDetail;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

function extractErr(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const r = (err as { response?: { data?: { message?: string } } }).response;
    if (r?.data?.message) return r.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const STATUS_BADGES: Record<EventDayStatus, { label: string; className: string }> = {
  ABERTO: { label: 'Aberto', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  FECHADO: { label: 'Fechado', className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  FECHADO_COM_DIFERENCA: {
    label: 'Fechado com diferença',
    className: 'bg-destructive/10 text-destructive border-destructive/30',
  },
};

// Centavos inteiros: a soma de decimais em ponto flutuante apontaria diferença onde não há
const cents = (v: number) => Math.round(v * 100);

function Difference({ value, unit }: { value: number | null; unit?: string }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  if (cents(value) === 0) return <span className="text-emerald-700 dark:text-emerald-400">Confere</span>;
  return (
    <strong className="text-destructive">
      {value > 0 ? '+' : ''}
      {unit ? `${value} ${unit}` : formatCurrencyBRL(value)}
    </strong>
  );
}

export function EventDaysTab({ detail, onError, onSuccess }: EventDaysTabProps) {
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'TENANT_ADMIN' || user?.role === 'SUPER_ADMIN';
  const can = (...perms: string[]) => isAdmin || perms.some((p) => user?.permissions?.includes(p));
  const isFinalized = detail.status === 'FINALIZADO';
  const canClose = !isFinalized && can('PDV_CASH_CONTROL', 'STOCK_WRITE');
  const canReopen = !isFinalized && can('COMPANY_MANAGE', 'STOCK_WRITE');

  const { overview, failed, reload } = useEventDays(detail);
  const [selected, setSelected] = useState<string | null>(null);
  const [day, setDay] = useState<EventDayDetail | null>(null);
  const [countedMoney, setCountedMoney] = useState<Partial<Record<PaymentMethod, number>>>({});
  const [countedItems, setCountedItems] = useState<Record<string, string>>({});
  const [justification, setJustification] = useState('');
  const [notes, setNotes] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadDay = useCallback(
    async (date: string) => {
      try {
        setDay(await fairEventsApi.getDay(detail.id, date));
      } catch (err) {
        onError(extractErr(err, 'Erro ao carregar o dia.'));
      }
    },
    // onError muda a cada renderização da página; não deve recarregar o dia
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [detail]
  );

  useEffect(() => {
    if (selected) loadDay(selected);
  }, [selected, loadDay]);

  const clearDraft = () => {
    setCountedMoney({});
    setCountedItems({});
    setJustification('');
    setNotes('');
  };

  const openDay = (date: string) => {
    if (date === selected) return;
    clearDraft();
    setItemSearch('');
    setDay(null);
    setSelected(date);
  };

  const isOpen = day?.status === 'ABERTO';
  const editable = isOpen && canClose;
  const closing = day?.closings.find((c) => !c.reopenedAt);
  const previousClosings = day?.closings.filter((c) => c.reopenedAt) ?? [];

  const payments = useMemo(
    () =>
      (day?.payments ?? []).map((p) => {
        if (!isOpen) return p;
        const counted = countedMoney[p.paymentMethod] ?? (p.expected === 0 ? 0 : null);
        return {
          ...p,
          counted,
          difference: counted === null ? null : (cents(counted) - cents(p.expected)) / 100,
        };
      }),
    [day, isOpen, countedMoney]
  );
  const items = useMemo(
    () =>
      (day?.items ?? []).map((i) => {
        if (!isOpen || i.expectedStock === null) return i;
        const typed = countedItems[i.skuId];
        const counted = typed ? parseInt(typed, 10) : null;
        return { ...i, countedStock: counted, difference: counted === null ? null : counted - i.expectedStock };
      }),
    [day, isOpen, countedItems]
  );
  const visibleItems = items.filter((i) =>
    `${i.title} ${i.skuCode}`.toLowerCase().includes(itemSearch.trim().toLowerCase())
  );

  const missing = payments.filter((p) => p.counted === null);
  const countedTotal = payments.reduce((sum, p) => sum + cents(p.counted ?? 0), 0) / 100;
  const totalDifference = missing.length ? null : (cents(countedTotal) - cents(day?.expectedTotal ?? 0)) / 100;
  const hasDifference =
    payments.some((p) => p.difference !== null && cents(p.difference) !== 0) || items.some((i) => !!i.difference);

  const handleClose = async () => {
    if (!day?.revision) return;
    setIsSaving(true);
    try {
      const next = await fairEventsApi.closeDay(detail.id, day.date, {
        revision: day.revision,
        payments: payments.map((p) => ({ paymentMethod: p.paymentMethod, countedValue: p.counted ?? 0 })),
        items: items
          .filter((i) => i.countedStock !== null)
          .map((i) => ({ skuId: i.skuId, countedQuantity: i.countedStock as number })),
        justification: justification.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setDay(next);
      clearDraft();
      onSuccess(`Dia ${formatPeriodDate(next.date)} fechado.`);
      reload();
    } catch (err) {
      onError(extractErr(err, 'Erro ao fechar o dia.'));
      // Traz os valores atuais e mantém o que já foi contado
      loadDay(day.date);
      reload();
    } finally {
      setIsSaving(false);
    }
  };

  const handleReopen = async () => {
    if (!day) return;
    const reason = prompt(`Motivo para reabrir o dia ${formatPeriodDate(day.date)} (fica registrado na auditoria):`);
    if (reason === null) return;
    if (!reason.trim()) {
      onError('Informe o motivo para reabrir o dia.');
      return;
    }
    setIsSaving(true);
    try {
      setDay(await fairEventsApi.reopenDay(detail.id, day.date, reason.trim()));
      onSuccess(`Dia ${formatPeriodDate(day.date)} reaberto.`);
      reload();
    } catch (err) {
      onError(extractErr(err, 'Erro ao reabrir o dia.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-primary" />
            Conferência diária
          </CardTitle>
          <CardDescription className="text-xs">
            Feche cada dia do evento com o que foi contado no caixa. Um dia fechado não aceita mais incluir, editar ou
            cancelar vendas.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 pt-2">
          {!overview ? (
            <p className="text-xs text-muted-foreground">
              {failed ? 'Não foi possível carregar os dias do evento.' : 'Carregando…'}
            </p>
          ) : (
            <div className="border border-border rounded-lg overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="p-3">Dia</th>
                    <th className="p-3">Situação</th>
                    <th className="p-3 text-right">Vendas</th>
                    <th className="p-3 text-right">Esperado</th>
                    <th className="p-3 text-right">Contado</th>
                    <th className="p-3 text-right">Diferença</th>
                    <th className="p-3">Fechado por</th>
                    <th className="p-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {overview.days.map((d) => (
                    <tr key={d.date} className={d.date === selected ? 'bg-muted/40' : 'hover:bg-muted/30'}>
                      <td className="p-3 font-semibold whitespace-nowrap">{formatPeriodDate(d.date)}</td>
                      <td className="p-3">
                        <Badge variant="outline" className={`text-[10px] ${STATUS_BADGES[d.status].className}`}>
                          {STATUS_BADGES[d.status].label}
                        </Badge>
                        {d.itemsWithDifference > 0 && (
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            {d.itemsWithDifference} item(ns) com diferença no estoque
                          </div>
                        )}
                        {d.timesReopened > 0 && (
                          <div className="text-[10px] text-muted-foreground mt-0.5">Reaberto {d.timesReopened}x</div>
                        )}
                      </td>
                      <td className="p-3 text-right">{d.salesCount}</td>
                      <td className="p-3 text-right">{formatCurrencyBRL(d.expectedTotal)}</td>
                      <td className="p-3 text-right">
                        {d.countedTotal === null ? '—' : formatCurrencyBRL(d.countedTotal)}
                      </td>
                      <td className="p-3 text-right">
                        <Difference value={d.differenceTotal} />
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {d.closedByName && (
                          <>
                            {d.closedByName}
                            <div className="text-[10px]">{formatDate(d.closedAt || '', true)}</div>
                          </>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => openDay(d.date)}
                        >
                          {d.status === 'ABERTO' && canClose ? 'Conferir' : 'Ver'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {day && (
        <Card>
          <CardHeader className="p-5 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base flex flex-wrap items-center gap-2">
                Dia {formatPeriodDate(day.date)}
                <Badge variant="outline" className={`text-[10px] ${STATUS_BADGES[day.status].className}`}>
                  {STATUS_BADGES[day.status].label}
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                {day.salesCount} venda(s)
                {day.cancelledCount > 0 && `, ${day.cancelledCount} cancelada(s) fora dos totais`}
                {closing && ` • Fechado por ${closing.closedByName} em ${formatDate(closing.closedAt, true)}`}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => exportEventDayCsv(detail, day)}>
                <Download className="w-4 h-4 mr-1.5" />
                Exportar CSV
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => openPrintableEventDay(detail, day)}>
                <Printer className="w-4 h-4 mr-1.5" />
                Imprimir
              </Button>
              {closing && canReopen && (
                <Button type="button" size="sm" variant="outline" isLoading={isSaving} onClick={handleReopen}>
                  <LockOpen className="w-4 h-4 mr-1.5" />
                  Reabrir dia
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-5 pt-2 space-y-5">
            {editable && (
              <p className="p-3 rounded-lg bg-muted/50 border border-border text-xs text-muted-foreground">
                Conte o dinheiro <strong>sem o fundo de troco</strong>. Antes de fechar, confira se todos os aparelhos do
                PDV já enviaram as vendas feitas sem internet: elas entram no dia em que são enviadas.
              </p>
            )}

            <div className="border border-border rounded-lg overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="p-3">Forma de Pagamento</th>
                    <th className="p-3 text-right">Vendas</th>
                    <th className="p-3 text-right">Esperado</th>
                    <th className="p-3 text-right">Contado</th>
                    <th className="p-3 text-right">Diferença</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payments.map((p) => (
                    <tr key={p.paymentMethod}>
                      <td className="p-3 font-semibold">{p.label}</td>
                      <td className="p-3 text-right">{p.salesCount}</td>
                      <td className="p-3 text-right">{formatCurrencyBRL(p.expected)}</td>
                      <td className="p-3 text-right">
                        {editable ? (
                          <CurrencyInput
                            aria-label={`Contado em ${p.label}`}
                            value={p.counted ?? 0}
                            onValueChange={(v) => setCountedMoney((prev) => ({ ...prev, [p.paymentMethod]: v }))}
                            className="w-32 ml-auto h-8 text-right text-xs"
                          />
                        ) : p.counted === null || isOpen ? (
                          '—'
                        ) : (
                          formatCurrencyBRL(p.counted)
                        )}
                      </td>
                      <td className="p-3 text-right">
                        {editable && p.counted === null ? (
                          <span className="text-amber-700 dark:text-amber-300">Falta contar</span>
                        ) : (
                          <Difference value={isOpen && !editable ? null : p.difference} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-muted/50 border-t-2 border-border font-bold">
                  <tr>
                    <td className="p-3">TOTAL</td>
                    <td className="p-3 text-right">{day.salesCount}</td>
                    <td className="p-3 text-right">{formatCurrencyBRL(day.expectedTotal)}</td>
                    <td className="p-3 text-right">{isOpen && !editable ? '—' : formatCurrencyBRL(countedTotal)}</td>
                    <td className="p-3 text-right">
                      <Difference value={isOpen && !editable ? null : totalDifference} />
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold">Itens e estoque</h4>
                  <p className="text-[11px] text-muted-foreground">
                    A contagem é opcional: deixe em branco o que não contar. O saldo esperado é o do fim do dia.
                  </p>
                </div>
                <Input
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Buscar item"
                  className="h-8 text-xs sm:w-56"
                />
              </div>
              <div className="border border-border rounded-lg overflow-auto max-h-[480px]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted text-muted-foreground border-b border-border sticky top-0">
                    <tr>
                      <th className="p-3">Item</th>
                      <th className="p-3 text-right">Vendidos</th>
                      <th className="p-3 text-right">Doados</th>
                      <th className="p-3 text-right" title="Inclui os que saíram dentro de kits">
                        Saídas do estoque
                      </th>
                      <th className="p-3 text-right">Saldo esperado</th>
                      <th className="p-3 text-right">Contado</th>
                      <th className="p-3 text-right">Diferença</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-muted-foreground">
                          Nenhum item.
                        </td>
                      </tr>
                    ) : (
                      visibleItems.map((i) => (
                        <tr key={i.skuId}>
                          <td className="p-3">
                            {i.title}
                            <div className="font-mono text-[10px] text-primary">{i.skuCode}</div>
                          </td>
                          <td className="p-3 text-right">{i.soldQuantity}</td>
                          <td className="p-3 text-right">{i.donatedQuantity}</td>
                          <td className="p-3 text-right">{i.stockOut}</td>
                          {i.expectedStock === null ? (
                            <td colSpan={3} className="p-3 text-right text-muted-foreground">
                              Kit: conte os livros dele
                            </td>
                          ) : (
                            <>
                              <td className="p-3 text-right font-semibold">{i.expectedStock}</td>
                              <td className="p-3 text-right">
                                {editable ? (
                                  <Input
                                    aria-label={`Contagem de ${i.title}`}
                                    inputMode="numeric"
                                    value={countedItems[i.skuId] ?? ''}
                                    onChange={(e) =>
                                      setCountedItems((prev) => ({
                                        ...prev,
                                        [i.skuId]: e.target.value.replace(/\D/g, '').slice(0, 6),
                                      }))
                                    }
                                    className="w-20 ml-auto h-8 text-right text-xs"
                                  />
                                ) : (
                                  (i.countedStock ?? '—')
                                )}
                              </td>
                              <td className="p-3 text-right">
                                <Difference value={i.difference} unit="un" />
                              </td>
                            </>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {closing && (closing.justification || closing.notes) && (
              <div className="text-xs space-y-1 whitespace-pre-wrap">
                {closing.justification && (
                  <p>
                    <strong>Justificativa:</strong> {closing.justification}
                  </p>
                )}
                {closing.notes && (
                  <p>
                    <strong>Observações:</strong> {closing.notes}
                  </p>
                )}
              </div>
            )}

            {editable && (
              <div className="space-y-3 pt-3 border-t border-border">
                {hasDifference && (
                  <div className="space-y-1">
                    <Label htmlFor="day-justification" className="text-xs flex items-center gap-1 text-destructive">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Justificativa da diferença *
                    </Label>
                    <Input
                      id="day-justification"
                      value={justification}
                      maxLength={1000}
                      onChange={(e) => setJustification(e.target.value)}
                      placeholder="Ex: troco dado a mais em uma venda"
                      className="h-9 text-xs"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      O fechamento não altera o estoque. Se um livro sumiu, registre também o extravio na aba Produtos.
                    </p>
                  </div>
                )}
                <div className="space-y-1">
                  <Label htmlFor="day-notes" className="text-xs">
                    Observações
                  </Label>
                  <Input
                    id="day-notes"
                    value={notes}
                    maxLength={1000}
                    onChange={(e) => setNotes(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  {missing.length > 0 && (
                    <span className="text-xs text-muted-foreground">
                      Falta contar: {missing.map((p) => p.label).join(', ')}
                    </span>
                  )}
                  <Button
                    type="button"
                    isLoading={isSaving}
                    disabled={missing.length > 0 || (hasDifference && !justification.trim())}
                    onClick={handleClose}
                  >
                    <Lock className="w-4 h-4 mr-1.5" />
                    Fechar o dia
                  </Button>
                </div>
              </div>
            )}

            {previousClosings.length > 0 && (
              <div className="pt-3 border-t border-border space-y-2">
                <h4 className="text-sm font-semibold">Fechamentos anteriores deste dia</h4>
                <ul className="text-xs space-y-2">
                  {previousClosings.map((c) => (
                    <li key={c.id} className="p-3 rounded-lg border border-border bg-muted/30">
                      Fechado por {c.closedByName} em {formatDate(c.closedAt, true)}: esperado{' '}
                      {formatCurrencyBRL(c.expectedTotal)}, contado {formatCurrencyBRL(c.countedTotal)}.
                      {c.justification && <> Justificativa: {c.justification}.</>}
                      <div className="text-muted-foreground">
                        Reaberto por {c.reopenedByName} em {formatDate(c.reopenedAt || '', true)}. Motivo:{' '}
                        {c.reopenReason}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
