'use client';

import React from 'react';
import { formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import { openPrintableThermalReceipt } from '@/lib/utils/thermalReceiptPrint';
import type { LocalOfflineSale } from '@/lib/db';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, CloudUpload, Database, Printer, CheckCircle2, Clock } from 'lucide-react';

interface PdvSyncTabProps {
  companyName: string;
  companyCnpj?: string;
  isOnline: boolean;
  cachedCount: number;
  lastSyncAt: string | null;
  offlineSales: LocalOfflineSale[];
  isSyncingCatalog: boolean;
  isSyncingSales: boolean;
  onSyncCatalog: () => void;
  onSyncOfflineSales: () => void;
}

export function PdvSyncTab({
  companyName,
  companyCnpj,
  isOnline,
  cachedCount,
  lastSyncAt,
  offlineSales,
  isSyncingCatalog,
  isSyncingSales,
  onSyncCatalog,
  onSyncOfflineSales,
}: PdvSyncTabProps) {
  const pendingCount = offlineSales.filter((s) => !s.synced).length;

  const handlePrintOffline = (sale: LocalOfflineSale) => {
    openPrintableThermalReceipt({
      saleNumber: sale.saleNumber || `OFF-${sale.clientUuid.slice(0, 6).toUpperCase()}`,
      companyName,
      companyCnpj,
      address: 'Operação Offline PDV',
      emissionDate: sale.createdAt,
      items: sale.items.map((i) => ({
        skuCode: i.skuCode,
        title: i.title,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        subtotal: i.totalPrice,
      })),
      subtotal: sale.totalAmount + (sale.discount ?? 0),
      discount: sale.discount ?? 0,
      total: sale.totalAmount,
      payments: sale.payments.map((p) => ({
        paymentMethod: p.method,
        amount: p.amount,
      })),
      changeAmount: sale.changeAmount ?? 0,
      nfceKey: null,
      operatorName: 'Operador Offline',
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Database className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Catálogo Offline (IndexedDB)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {cachedCount} SKUs armazenados localmente para operação sem internet.
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-500">
              Última sincronização: {lastSyncAt ? formatDate(lastSyncAt, true) : 'Ainda não sincronizado'}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={!isOnline}
            isLoading={isSyncingCatalog}
            onClick={onSyncCatalog}
            className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 disabled:text-slate-600 disabled:opacity-100 dark:disabled:bg-blue-600 dark:disabled:text-white dark:disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Sincronizar Catálogo
          </Button>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <CloudUpload className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              Fila de Vendas Offline
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              <strong>{pendingCount}</strong> venda(s) pendente(s) com chave `clientUuid` idempotente.
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-500">
              Status de rede: {isOnline ? 'Online (envio automático)' : 'Offline (fila local ativa)'}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={!isOnline || pendingCount === 0}
            isLoading={isSyncingSales}
            onClick={onSyncOfflineSales}
            className="bg-amber-700 dark:bg-amber-600 hover:bg-amber-800 dark:hover:bg-amber-500 disabled:bg-slate-200 disabled:text-slate-600 disabled:opacity-100 dark:disabled:bg-amber-600 dark:disabled:text-white dark:disabled:opacity-50"
          >
            <CloudUpload className="w-4 h-4 mr-1.5" />
            Enviar Fila ({pendingCount})
          </Button>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Histórico Local de Vendas Offline</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2 pr-3">ID Idempotência</th>
                <th className="py-2 pr-3">Data</th>
                <th className="py-2 pr-3">Itens</th>
                <th className="py-2 pr-3 text-right">Total</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Cupom</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {offlineSales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-600 dark:text-slate-500">
                    Nenhuma venda gravada offline até o momento.
                  </td>
                </tr>
              ) : (
                offlineSales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3 font-mono text-slate-700 dark:text-slate-300">
                      {s.clientUuid.slice(0, 12)}...
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">{formatDate(s.createdAt, true)}</td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">
                      {s.items.reduce((acc, i) => acc + i.quantity, 0)} un
                    </td>
                    <td className="py-2.5 pr-3 text-right font-bold">
                      {formatCurrencyBRL(s.totalAmount)}
                    </td>
                    <td className="py-2.5 pr-3">
                      {s.synced ? (
                        <Badge className="bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Sincronizada {s.saleNumber ? `(${s.saleNumber})` : ''}
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[10px]">
                          <Clock className="w-3 h-3 mr-1" />
                          Pendente
                        </Badge>
                      )}
                      {s.syncError && (
                        <div className="text-[10px] text-red-700 dark:text-red-400 mt-0.5">{s.syncError}</div>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        onClick={() => handlePrintOffline(s)}
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
