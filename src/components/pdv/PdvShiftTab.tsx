'use client';

import React, { useState } from 'react';
import { posApi } from '@/lib/api/pos';
import { formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import { openPrintableThermalReceipt } from '@/lib/utils/thermalReceiptPrint';
import type { CashShift, PosSale } from '@/types/pos';
import type { QueryState } from '@/lib/utils/loadFailures';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Pagination, usePagination } from '@/components/ui/pagination';
import {
  Coins,
  PlusCircle,
  MinusCircle,
  Lock,
  Printer,
  Ban,
  X,
  AlertCircle,
} from 'lucide-react';

interface PdvShiftTabProps {
  companyId: string;
  companyName: string;
  isOnline: boolean;
  currentShift: CashShift | null;
  shiftHistory: CashShift[];
  recentSales: PosSale[];
  /** Sem 'ok', a falta de turno não quer dizer caixa fechado. */
  shiftQuery: QueryState;
  salesFailed: boolean;
  onShiftChanged: (nextShift: CashShift | null) => void;
  onRefreshAll: () => void;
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

export function PdvShiftTab({
  companyId,
  companyName,
  isOnline,
  currentShift,
  shiftHistory,
  recentSales,
  shiftQuery,
  salesFailed,
  onShiftChanged,
  onRefreshAll,
  onError,
  onSuccess,
}: PdvShiftTabProps) {
  const [openingCash, setOpeningCash] = useState(0);
  const [isOpening, setIsOpening] = useState(false);

  const [movementModal, setMovementModal] = useState<'SUPPLY' | 'BLEED' | null>(null);
  const [movAmount, setMovAmount] = useState(0);
  const [movReason, setMovReason] = useState('');
  const [movError, setMovError] = useState<string | null>(null);
  const [isSubmittingMov, setIsSubmittingMov] = useState(false);

  const [isCloseOpen, setIsCloseOpen] = useState(false);
  const [countedCash, setCountedCash] = useState(0);
  const [closeNotes, setCloseNotes] = useState('');
  const [isClosing, setIsClosing] = useState(false);
  const [lastClosedShift, setLastClosedShift] = useState<CashShift | null>(null);

  const {
    page: salesPage,
    setPage: setSalesPage,
    pageSize: salesPageSize,
    setPageSize: setSalesPageSize,
    totalItems: salesTotalItems,
    totalPages: salesTotalPages,
    paginatedItems: paginatedSales,
  } = usePagination(recentSales, 10);

  const {
    page: shiftsPage,
    setPage: setShiftsPage,
    pageSize: shiftsPageSize,
    setPageSize: setShiftsPageSize,
    totalItems: shiftsTotalItems,
    totalPages: shiftsTotalPages,
    paginatedItems: paginatedShifts,
  } = usePagination(shiftHistory, 10);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    if (!isOnline) {
      onError('Abertura oficial de turno requer conexão com o servidor.');
      return;
    }
    setIsOpening(true);
    try {
      const opened = await posApi.openShift(companyId, openingCash);
      onShiftChanged(opened);
      setLastClosedShift(null);
      onSuccess(`Turno ${opened.shiftNumber} aberto com fundo de ${formatCurrencyBRL(openingCash)}.`);
      onRefreshAll();
    } catch (err) {
      onError(extractErr(err, 'Erro ao abrir turno de caixa.'));
    } finally {
      setIsOpening(false);
    }
  };

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentShift || !movementModal) return;
    setMovError(null);
    if (movAmount <= 0) {
      setMovError('Informe um valor maior que R$ 0,00.');
      return;
    }
    setIsSubmittingMov(true);
    try {
      const updated =
        movementModal === 'SUPPLY'
          ? await posApi.supplyCash(currentShift.id, movAmount, movReason || 'Suprimento de troco')
          : await posApi.bleedCash(currentShift.id, movAmount, movReason || 'Sangria para cofre');
      onShiftChanged(updated);
      setMovementModal(null);
      onSuccess(
        movementModal === 'SUPPLY' ? 'Suprimento registrado no caixa.' : 'Sangria registrada no caixa.'
      );
    } catch (err) {
      setMovError(extractErr(err, 'Erro ao movimentar caixa.'));
    } finally {
      setIsSubmittingMov(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentShift) return;
    setIsClosing(true);
    try {
      const closed = await posApi.closeShift(currentShift.id, countedCash, closeNotes || undefined);
      setLastClosedShift(closed);
      onShiftChanged(null);
      setIsCloseOpen(false);
      onSuccess(`Turno ${closed.shiftNumber} fechado.`);
      onRefreshAll();
    } catch (err) {
      onError(extractErr(err, 'Erro ao fechar turno.'));
    } finally {
      setIsClosing(false);
    }
  };

  const handleReprint = async (sale: PosSale) => {
    try {
      const receipt = await posApi.getThermalReceipt(sale.id);
      openPrintableThermalReceipt(receipt);
    } catch (err) {
      onError(extractErr(err, 'Erro ao gerar cupom térmico.'));
    }
  };

  const handleCancelSale = async (sale: PosSale) => {
    const reason = prompt(`Motivo do cancelamento da venda ${sale.saleNumber}:`, 'Cancelamento no balcão');
    if (reason === null) return;
    try {
      await posApi.cancelSale(sale.id, reason);
      onSuccess(`Venda ${sale.saleNumber} cancelada. O estoque voltou e o valor saiu do caixa aberto.`);
      onRefreshAll();
    } catch (err) {
      onError(extractErr(err, 'Erro ao cancelar venda.'));
    }
  };

  return (
    <div className="space-y-6">
      {!currentShift ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {shiftQuery !== 'ok' ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {shiftQuery === 'loading' && isOnline ? 'Consultando o turno...' : 'Turno não consultado'}
              </h2>
              {(shiftQuery === 'failed' || !isOnline) && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isOnline
                    ? 'Não foi possível saber se há um turno aberto nesta unidade. As vendas continuam funcionando; para abrir, fechar ou movimentar o caixa, tente novamente.'
                    : 'Sem conexão, não dá para saber se há um turno aberto. As vendas ficam guardadas no aparelho e são enviadas quando a conexão voltar.'}
                </p>
              )}
              {shiftQuery === 'failed' && isOnline && (
                <Button type="button" onClick={onRefreshAll} className="bg-blue-600 hover:bg-blue-500">
                  Tentar novamente
                </Button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleOpenShift}
              className="p-6 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Abrir Novo Turno de Caixa</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">Unidade: {companyName}</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-slate-700 dark:text-slate-300">Fundo de Troco Inicial</Label>
                <CurrencyInput
                  value={openingCash}
                  onValueChange={setOpeningCash}
                  className="bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white h-10"
                />
              </div>

              <Button type="submit" isLoading={isOpening} className="w-full bg-blue-600 hover:bg-blue-500">
                Abrir Turno de Caixa
              </Button>
            </form>
          )}

          {lastClosedShift && (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-800/70 border border-emerald-500/30 space-y-3 text-xs">
              <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                Resumo do Fechamento Cego — {lastClosedShift.shiftNumber}
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/80">
                  <span className="text-slate-600 dark:text-slate-400 block">Esperado</span>
                  <strong className="text-sm text-slate-900 dark:text-white">
                    {formatCurrencyBRL(lastClosedShift.expectedBalance ?? 0)}
                  </strong>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/80">
                  <span className="text-slate-600 dark:text-slate-400 block">Contado</span>
                  <strong className="text-sm text-slate-900 dark:text-white">
                    {formatCurrencyBRL(lastClosedShift.actualBalance ?? 0)}
                  </strong>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/80">
                  <span className="text-slate-600 dark:text-slate-400 block">Quebra / Sobra</span>
                  <strong
                    className={`text-sm ${
                      (lastClosedShift.divergence ?? 0) === 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {formatCurrencyBRL(lastClosedShift.divergence ?? 0)}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/30">
                  Turno Aberto
                </Badge>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{currentShift.shiftNumber}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Operador: {currentShift.cashierName} • Abertura: {formatDate(currentShift.openedAt, true)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                onClick={() => {
                  setMovementModal('SUPPLY');
                  setMovAmount(0);
                  setMovReason('');
                  setMovError(null);
                }}
              >
                <PlusCircle className="w-4 h-4 mr-1.5 text-emerald-700 dark:text-emerald-400" />
                Suprimento
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                onClick={() => {
                  setMovementModal('BLEED');
                  setMovAmount(0);
                  setMovReason('');
                  setMovError(null);
                }}
              >
                <MinusCircle className="w-4 h-4 mr-1.5 text-amber-700 dark:text-amber-400" />
                Sangria
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-amber-700 dark:bg-amber-600 hover:bg-amber-800 dark:hover:bg-amber-500 text-white"
                onClick={() => {
                  setCountedCash(0);
                  setCloseNotes('');
                  setIsCloseOpen(true);
                }}
              >
                <Lock className="w-4 h-4 mr-1.5" />
                Fechamento Cego
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block">Fundo de Troco</span>
              <strong className="text-lg text-emerald-700 dark:text-emerald-400">
                {formatCurrencyBRL(currentShift.openingBalance)}
              </strong>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block">Dinheiro</span>
              <strong className="text-lg text-slate-900 dark:text-white">
                {formatCurrencyBRL(currentShift.totalDinheiro)}
              </strong>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block">PIX</span>
              <strong className="text-lg text-slate-900 dark:text-white">
                {formatCurrencyBRL(currentShift.totalPix)}
              </strong>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block">Cartão Crédito</span>
              <strong className="text-lg text-slate-900 dark:text-white">
                {formatCurrencyBRL(currentShift.totalCartaoCredito)}
              </strong>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] text-slate-600 dark:text-slate-400 block">Cartão Débito</span>
              <strong className="text-lg text-slate-900 dark:text-white">
                {formatCurrencyBRL(currentShift.totalCartaoDebito)}
              </strong>
            </div>
          </div>

          {currentShift.movements.length > 0 && (
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Movimentações da Gaveta</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2">Tipo</th>
                      <th className="py-2">Motivo</th>
                      <th className="py-2 text-right">Valor</th>
                      <th className="py-2 text-right">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {currentShift.movements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 font-semibold">{m.movementType}</td>
                        <td className="py-2 text-slate-700 dark:text-slate-300">{m.reason || '-'}</td>
                        <td className="py-2 text-right font-semibold">{formatCurrencyBRL(m.amount)}</td>
                        <td className="py-2 text-right text-slate-600 dark:text-slate-400">{formatDate(m.createdAt, true)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Sales */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Vendas Recentes desta Unidade</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2 pr-3">Venda</th>
                <th className="py-2 pr-3">Data</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3 text-right">Total</th>
                <th className="py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {recentSales.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-600 dark:text-slate-500">
                    {salesFailed ? 'As vendas recentes não foram carregadas.' : 'Nenhuma venda recente registrada.'}
                  </td>
                </tr>
              ) : (
                paginatedSales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3 font-mono text-blue-700 dark:text-blue-400">{s.saleNumber}</td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">{formatDate(s.createdAt, true)}</td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant={s.status === 'CANCELADA' ? 'destructive' : 'success'}
                        className="text-[10px]"
                      >
                        {s.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-bold">{formatCurrencyBRL(s.total)}</td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        onClick={() => handleReprint(s)}
                      >
                        <Printer className="w-3.5 h-3.5 mr-1" />
                        Cupom
                      </Button>
                      {s.status !== 'CANCELADA' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-red-700 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300"
                          onClick={() => handleCancelSale(s)}
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          variant="pdv"
          page={salesPage}
          totalPages={salesTotalPages}
          totalItems={salesTotalItems}
          pageSize={salesPageSize}
          onPageChange={setSalesPage}
          onPageSizeChange={setSalesPageSize}
          pageSizeOptions={[10, 20, 50]}
        />
      </div>

      {/* Shift History */}
      {shiftHistory.length > 0 && (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
          <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Histórico de Turnos</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2">Turno</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Abertura</th>
                  <th className="py-2 text-right">Esperado</th>
                  <th className="py-2 text-right">Contado</th>
                  <th className="py-2 text-right">Diferença</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {paginatedShifts.map((sh) => (
                  <tr key={sh.id}>
                    <td className="py-2 font-mono">{sh.shiftNumber}</td>
                    <td className="py-2">{sh.status}</td>
                    <td className="py-2 text-right">{formatCurrencyBRL(sh.openingBalance)}</td>
                    <td className="py-2 text-right">
                      {sh.expectedBalance !== null && sh.expectedBalance !== undefined
                        ? formatCurrencyBRL(sh.expectedBalance)
                        : '-'}
                    </td>
                    <td className="py-2 text-right">
                      {sh.actualBalance !== null && sh.actualBalance !== undefined
                        ? formatCurrencyBRL(sh.actualBalance)
                        : '-'}
                    </td>
                    <td className="py-2 text-right">
                      {sh.divergence !== null && sh.divergence !== undefined
                        ? formatCurrencyBRL(sh.divergence)
                        : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            variant="pdv"
            page={shiftsPage}
            totalPages={shiftsTotalPages}
            totalItems={shiftsTotalItems}
            pageSize={shiftsPageSize}
            onPageChange={setShiftsPage}
            onPageSizeChange={setShiftsPageSize}
            pageSizeOptions={[10, 20, 50]}
          />
        </div>
      )}

      {/* Supply / Bleed Modal */}
      {movementModal && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/75 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-md rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {movementModal === 'SUPPLY' ? 'Suprimento de Caixa' : 'Sangria de Caixa'}
              </h3>
              <button type="button" onClick={() => setMovementModal(null)} className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitMovement} className="p-5 space-y-4">
              {movError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-800 dark:text-red-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{movError}</span>
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs text-slate-700 dark:text-slate-300">Valor</Label>
                <CurrencyInput
                  value={movAmount}
                  onValueChange={setMovAmount}
                  className="bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-slate-700 dark:text-slate-300">Observação / Motivo</Label>
                <Input
                  value={movReason}
                  onChange={(e) => setMovReason(e.target.value)}
                  placeholder={movementModal === 'SUPPLY' ? 'Reforço de troco' : 'Retirada para cofre'}
                  className="bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setMovementModal(null)}>
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmittingMov}>
                  Confirmar
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Blind Close Modal */}
      {isCloseOpen && currentShift && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/75 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-md rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Fechamento Cego de Turno</h3>
              <button type="button" onClick={() => setIsCloseOpen(false)} className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCloseShift} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Conte o dinheiro físico presente na gaveta antes de revelar o saldo calculado pelo sistema.
              </p>
              <div className="space-y-1">
                <Label className="text-xs text-slate-700 dark:text-slate-300">Dinheiro Contado na Gaveta</Label>
                <CurrencyInput
                  value={countedCash}
                  onValueChange={setCountedCash}
                  className="bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-slate-700 dark:text-slate-300">Observações de Fechamento</Label>
                <Input
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  placeholder="Opcional"
                  className="bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setIsCloseOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isClosing} className="bg-amber-700 dark:bg-amber-600 hover:bg-amber-800 dark:hover:bg-amber-500">
                  Encerrar Turno
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
