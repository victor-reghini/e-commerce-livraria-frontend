'use client';

import React, { useState } from 'react';
import { fairEventsApi } from '@/lib/api/events';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import { formatPeriodDate } from '@/lib/utils/eventReportPrint';
import type { EventFinancialEntry, FairEventDetail, PaymentMethodSummary } from '@/types/events';
import type { Company } from '@/types/stock';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  FlagOff,
  Lock,
  Save,
  X,
  RotateCcw,
} from 'lucide-react';
import { useEventDays } from './eventDays';

interface EventClosingTabProps {
  detail: FairEventDetail;
  mainStockCompanies: Company[];
  onUpdated: (nextDetail: FairEventDetail) => void;
  onOpenDays: () => void;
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

export function EventClosingTab({
  detail,
  mainStockCompanies,
  onUpdated,
  onOpenDays,
  onError,
  onSuccess,
}: EventClosingTabProps) {
  const isFinalized = detail.status === 'FINALIZADO';
  const { overview: days, failed: daysFailed } = useEventDays(detail);
  const pendingDaysText = days?.pendingDays.map(formatPeriodDate).join(', ');
  const closedDaysCount = days?.days.filter((d) => d.status !== 'ABERTO').length ?? 0;

  // Local draft edits for payment verified totals
  const [verifiedDraft, setVerifiedDraft] = useState<Record<string, number>>({});
  const [savingPayment, setSavingPayment] = useState<string | null>(null);

  // Add Income / Expense quick inline state
  const [newIncomeDesc, setNewIncomeDesc] = useState('');
  const [newIncomeVal, setNewIncomeVal] = useState(0);
  const [newExpenseDesc, setNewExpenseDesc] = useState('');
  const [newExpenseVal, setNewExpenseVal] = useState(0);
  const [finEditDraft, setFinEditDraft] = useState<
    Record<string, { description: string; value: number }>
  >({});

  // Finalize confirmation modal
  const [isFinalizeOpen, setIsFinalizeOpen] = useState(false);
  const [destCompanyId, setDestCompanyId] = useState(
    detail.originCompanyId || mainStockCompanies[0]?.id || ''
  );
  const [isFinalizing, setIsFinalizing] = useState(false);

  const incomes = detail.financialEntries.filter((f) => f.entryType === 'INCOME');
  const expenses = detail.financialEntries.filter((f) => f.entryType === 'EXPENSE');

  const handleSavePaymentVerification = async (row: PaymentMethodSummary) => {
    const verifiedVal = verifiedDraft[row.paymentMethod] ?? row.verifiedTotal;
    setSavingPayment(row.paymentMethod);
    try {
      const existingEntry = detail.financialEntries.find(
        (f) => f.entryType === 'INCOME' && f.paymentMethod === row.paymentMethod
      );
      const next = existingEntry
        ? await fairEventsApi.updateFinancialEntry(detail.id, existingEntry.id, {
            entryType: 'INCOME',
            paymentMethod: row.paymentMethod,
            description: existingEntry.description,
            value: verifiedVal,
            verifiedValue: verifiedVal,
          })
        : await fairEventsApi.createFinancialEntry(detail.id, {
            entryType: 'INCOME',
            paymentMethod: row.paymentMethod,
            description: `Vendas - ${row.label}`,
            value: verifiedVal,
            verifiedValue: verifiedVal,
          });
      onUpdated(next);
      onSuccess(`Valor conferido para ${row.label} atualizado.`);
    } catch (err) {
      onError(extractErr(err, 'Erro ao salvar conferência de pagamento.'));
    } finally {
      setSavingPayment(null);
    }
  };

  const handleAddFinancialEntry = async (entryType: 'INCOME' | 'EXPENSE') => {
    const desc = (entryType === 'INCOME' ? newIncomeDesc : newExpenseDesc).trim();
    const val = entryType === 'INCOME' ? newIncomeVal : newExpenseVal;
    if (!desc) {
      onError('Informe a descrição do lançamento financeiro.');
      return;
    }
    try {
      const next = await fairEventsApi.createFinancialEntry(detail.id, {
        entryType,
        description: desc,
        value: val,
      });
      onUpdated(next);
      if (entryType === 'INCOME') {
        setNewIncomeDesc('');
        setNewIncomeVal(0);
      } else {
        setNewExpenseDesc('');
        setNewExpenseVal(0);
      }
      onSuccess(entryType === 'INCOME' ? 'Receita adicionada.' : 'Despesa adicionada.');
    } catch (err) {
      onError(extractErr(err, 'Erro ao adicionar lançamento financeiro.'));
    }
  };

  const handleSaveFinancialRow = async (entry: EventFinancialEntry) => {
    const draft = finEditDraft[entry.id] || { description: entry.description, value: entry.value };
    try {
      const next = await fairEventsApi.updateFinancialEntry(detail.id, entry.id, {
        entryType: entry.entryType,
        paymentMethod: entry.paymentMethod || undefined,
        description: draft.description.trim() || entry.description,
        value: draft.value,
        verifiedValue: entry.paymentMethod ? draft.value : entry.verifiedValue,
      });
      onUpdated(next);
      onSuccess('Lançamento atualizado.');
    } catch (err) {
      onError(extractErr(err, 'Erro ao atualizar lançamento financeiro.'));
    }
  };

  const handleDeleteFinancialRow = async (entry: EventFinancialEntry) => {
    try {
      const next = await fairEventsApi.deleteFinancialEntry(detail.id, entry.id);
      onUpdated(next);
      onSuccess('Lançamento removido.');
    } catch (err) {
      onError(extractErr(err, 'Erro ao remover lançamento financeiro.'));
    }
  };

  const handleUndoDeviation = async (devId: string) => {
    try {
      const next = await fairEventsApi.deleteDeviation(detail.id, devId);
      onUpdated(next);
      onSuccess('Extravio estornado e unidades devolvidas ao estoque do evento.');
    } catch (err) {
      onError(extractErr(err, 'Erro ao estornar extravio.'));
    }
  };

  const handleConfirmFinalize = async () => {
    setIsFinalizing(true);
    try {
      const next = await fairEventsApi.finalizeEvent(detail.id, destCompanyId || undefined);
      onUpdated(next);
      setIsFinalizeOpen(false);
      onSuccess(
        `Evento "${detail.name}" finalizado! Saldo restante devolvido ao estoque principal e local do evento inativado.`
      );
    } catch (err) {
      onError(extractErr(err, 'Erro ao finalizar evento.'));
    } finally {
      setIsFinalizing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 0. Soma das conferências diárias */}
      <Card>
        <CardHeader className="p-5 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base">Soma das Conferências Diárias</CardTitle>
            <CardDescription className="text-xs">
              {closedDaysCount} dia(s) fechado(s). Use estes valores para preencher a conferência final abaixo.
            </CardDescription>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={onOpenDays}>
            Abrir conferência diária
          </Button>
        </CardHeader>
        <CardContent className="p-5 pt-2 space-y-3">
          {daysFailed && (
            <p className="text-xs text-destructive">Não foi possível carregar as conferências diárias.</p>
          )}
          {!!days?.pendingDays.length && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Dias com vendas ainda não conferidos: <strong>{pendingDaysText}</strong> (
                {formatCurrencyBRL(days.pendingTotal)} fora da soma abaixo).
              </span>
            </div>
          )}
          {!!days && closedDaysCount > 0 && (
            <div className="border border-border rounded-lg overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="p-3">Forma de Pagamento</th>
                    <th className="p-3 text-right">Esperado</th>
                    <th className="p-3 text-right">Contado</th>
                    <th className="p-3 text-right">Diferença</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {days.closedTotals.map((p) => (
                    <tr key={p.paymentMethod}>
                      <td className="p-3 font-semibold">{p.label}</td>
                      <td className="p-3 text-right">{formatCurrencyBRL(p.expected)}</td>
                      <td className="p-3 text-right">{formatCurrencyBRL(p.counted ?? 0)}</td>
                      <td className={`p-3 text-right ${p.difference ? 'font-bold text-destructive' : ''}`}>
                        {formatCurrencyBRL(p.difference ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 1. Conferência de Pagamentos & Volumes de Venda */}
      <Card>
        <CardHeader className="p-5 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Conferência de Pagamentos, Vendas e Unidades</CardTitle>
              <CardDescription className="text-xs">
                Compare os totais por tipo de pagamento contra o apurado fisicamente no fechamento do caixa.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="outline">Vendas: {detail.summary.totalSalesCount}</Badge>
              <Badge variant="outline">Unid. Vendidas: {detail.summary.totalSoldQuantity}</Badge>
              <Badge variant="outline">Doações: {detail.summary.totalDonatedQuantity}</Badge>
              <Badge variant="outline">Extravios: {detail.summary.totalDeviationQuantity}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-5 pt-2">
          <div className="border border-border rounded-lg overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/60 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-3">Forma de Pagamento</th>
                  <th className="p-3 text-right">Qtd Vendas</th>
                  <th className="p-3 text-right">Valor no Sistema</th>
                  <th className="p-3 text-right">Valor Conferido</th>
                  <th className="p-3 text-right">Diferença</th>
                  {!isFinalized && <th className="p-3 text-right">Salvar</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detail.paymentBreakdown.map((pm) => {
                  const draftVal = verifiedDraft[pm.paymentMethod] ?? pm.verifiedTotal;
                  const diff = draftVal - pm.systemTotal;
                  return (
                    <tr key={pm.paymentMethod}>
                      <td className="p-3 font-semibold">{pm.label}</td>
                      <td className="p-3 text-right">{pm.salesCount}</td>
                      <td className="p-3 text-right">{formatCurrencyBRL(pm.systemTotal)}</td>
                      <td className="p-3 text-right">
                        {isFinalized ? (
                          <span className="font-semibold">{formatCurrencyBRL(pm.verifiedTotal)}</span>
                        ) : (
                          <CurrencyInput
                            value={draftVal}
                            onValueChange={(v) =>
                              setVerifiedDraft((prev) => ({ ...prev, [pm.paymentMethod]: v }))
                            }
                            className="w-32 ml-auto h-8 text-right text-xs"
                          />
                        )}
                      </td>
                      <td className="p-3 text-right">
                        {Math.abs(diff) < 0.005 ? (
                          <Badge variant="success" className="text-[10px]">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            Conferido
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px]">
                            {diff > 0 ? '+' : ''}
                            {formatCurrencyBRL(diff)}
                          </Badge>
                        )}
                      </td>
                      {!isFinalized && (
                        <td className="p-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            isLoading={savingPayment === pm.paymentMethod}
                            onClick={() => handleSavePaymentVerification(pm)}
                          >
                            <Save className="w-3.5 h-3.5 mr-1" />
                            Gravar
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* 2. Extravios Registrados */}
      {detail.deviations.length > 0 && (
        <Card>
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Extravios & Perdas Apurados
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <div className="border border-border rounded-lg overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="p-2.5">SKU / Título</th>
                    <th className="p-2.5">Descrição</th>
                    <th className="p-2.5 text-right">Qtd</th>
                    {!isFinalized && <th className="p-2.5 w-16 text-right">Estornar</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {detail.deviations.map((d) => (
                    <tr key={d.id}>
                      <td className="p-2.5">
                        <span className="font-mono font-semibold text-primary">{d.skuCode}</span> —{' '}
                        {d.title}
                      </td>
                      <td className="p-2.5 text-muted-foreground">{d.description}</td>
                      <td className="p-2.5 text-right font-semibold">{d.quantity} un</td>
                      {!isFinalized && (
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleUndoDeviation(d.id)}
                            className="text-destructive hover:underline text-xs"
                            title="Estornar extravio"
                          >
                            <Trash2 className="w-3.5 h-3.5 ml-auto" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3. Informações Financeiras: Receitas, Despesas & Balanço */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {/* Receitas */}
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm">Receitas</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            <div className="space-y-2">
              {incomes.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Receita calculada pelas vendas: {formatCurrencyBRL(detail.summary.totalIncomes)}
                </p>
              ) : (
                incomes.map((entry) => {
                  const d = finEditDraft[entry.id] || {
                    description: entry.description,
                    value: entry.value,
                  };
                  return (
                    <div key={entry.id} className="flex items-center gap-1.5">
                      <Input
                        value={d.description}
                        disabled={isFinalized}
                        onChange={(e) =>
                          setFinEditDraft((prev) => ({
                            ...prev,
                            [entry.id]: { ...d, description: e.target.value },
                          }))
                        }
                        className="h-8 text-xs flex-1"
                      />
                      <CurrencyInput
                        value={d.value}
                        disabled={isFinalized}
                        onValueChange={(v) =>
                          setFinEditDraft((prev) => ({
                            ...prev,
                            [entry.id]: { ...d, value: v },
                          }))
                        }
                        className="h-8 text-xs w-28 text-right"
                      />
                      {!isFinalized && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2"
                            onClick={() => handleSaveFinancialRow(entry)}
                          >
                            <Save className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-destructive"
                            onClick={() => handleDeleteFinancialRow(entry)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            {!isFinalized && (
              <div className="pt-2 border-t border-border flex items-center gap-1.5">
                <Input
                  value={newIncomeDesc}
                  onChange={(e) => setNewIncomeDesc(e.target.value)}
                  placeholder="Nova receita (ex: Patrocínio)"
                  className="h-8 text-xs flex-1"
                />
                <CurrencyInput
                  value={newIncomeVal}
                  onValueChange={setNewIncomeVal}
                  className="h-8 text-xs w-28 text-right"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-8"
                  onClick={() => handleAddFinancialEntry('INCOME')}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Despesas */}
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm">Despesas</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            <div className="space-y-2">
              {expenses.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma despesa registrada.</p>
              ) : (
                expenses.map((entry) => {
                  const d = finEditDraft[entry.id] || {
                    description: entry.description,
                    value: entry.value,
                  };
                  return (
                    <div key={entry.id} className="flex items-center gap-1.5">
                      <Input
                        value={d.description}
                        disabled={isFinalized}
                        onChange={(e) =>
                          setFinEditDraft((prev) => ({
                            ...prev,
                            [entry.id]: { ...d, description: e.target.value },
                          }))
                        }
                        className="h-8 text-xs flex-1"
                      />
                      <CurrencyInput
                        value={d.value}
                        disabled={isFinalized}
                        onValueChange={(v) =>
                          setFinEditDraft((prev) => ({
                            ...prev,
                            [entry.id]: { ...d, value: v },
                          }))
                        }
                        className="h-8 text-xs w-28 text-right"
                      />
                      {!isFinalized && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2"
                            onClick={() => handleSaveFinancialRow(entry)}
                          >
                            <Save className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-destructive"
                            onClick={() => handleDeleteFinancialRow(entry)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            {!isFinalized && (
              <div className="pt-2 border-t border-border flex items-center gap-1.5">
                <Input
                  value={newExpenseDesc}
                  onChange={(e) => setNewExpenseDesc(e.target.value)}
                  placeholder="Nova despesa (ex: Diárias, Frete)"
                  className="h-8 text-xs flex-1"
                />
                <CurrencyInput
                  value={newExpenseVal}
                  onValueChange={setNewExpenseVal}
                  className="h-8 text-xs w-28 text-right"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-8"
                  onClick={() => handleAddFinancialEntry('EXPENSE')}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Balanço do Evento */}
        <Card className="border-primary/30">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm">Balanço do Evento</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Receitas</span>
              <span className="font-semibold">{formatCurrencyBRL(detail.summary.totalIncomes)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Despesas</span>
              <span className="font-semibold text-destructive">
                - {formatCurrencyBRL(detail.summary.totalExpenses)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-border text-sm font-bold">
              <span>SALDO LÍQUIDO</span>
              <span
                className={
                  detail.summary.netBalance >= 0
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-destructive'
                }
              >
                {formatCurrencyBRL(detail.summary.netBalance)}
              </span>
            </div>

            {!isFinalized ? (
              <Button
                type="button"
                className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => {
                  setDestCompanyId(detail.originCompanyId || mainStockCompanies[0]?.id || '');
                  setIsFinalizeOpen(true);
                }}
              >
                <FlagOff className="w-4 h-4 mr-1.5" />
                Finalizar Evento e Devolver Estoque
              </Button>
            ) : (
              <div className="p-2.5 rounded-lg bg-muted text-muted-foreground flex items-center gap-2 text-xs">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Evento finalizado (somente leitura e relatório).</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal: Finalizar Evento */}
      {isFinalizeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h3 className="text-base font-bold flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-emerald-600" />
                Finalizar Evento em Definitivo
              </h3>
              <button onClick={() => setIsFinalizeOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-muted-foreground">
                Ao finalizar <strong>{detail.name}</strong>:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-foreground">
                <li>
                  Todo o saldo restante no evento (<strong>{detail.summary.totalCurrentStock} un</strong>) será devolvido para a unidade principal selecionada.
                </li>
                <li>A unidade de estoque exclusiva ({detail.companyCode}) será inativada automaticamente.</li>
                <li>O evento passará para o status <strong>Finalizado</strong> (somente relatório estático).</li>
              </ul>

              {(!!days?.pendingDays.length || daysFailed) && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {daysFailed ? (
                      'Não foi possível verificar se todos os dias foram conferidos.'
                    ) : (
                      <>
                        Ainda não conferidos: <strong>{pendingDaysText}</strong>. Depois de finalizar, não será mais
                        possível fechar esses dias.
                      </>
                    )}
                  </span>
                </div>
              )}

              {detail.summary.totalCurrentStock > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Estoque Principal de Destino</Label>
                  <select
                    value={destCompanyId}
                    onChange={(e) => setDestCompanyId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-card px-3 text-xs"
                  >
                    {mainStockCompanies
                      .filter((c) => c.id !== detail.companyId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setIsFinalizeOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  isLoading={isFinalizing}
                  onClick={handleConfirmFinalize}
                >
                  Confirmar Finalização
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
