'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fiscalApi } from '@/lib/api/fiscal';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import type { FiscalInvoice, FiscalModel, FiscalStatus, SefazStatus } from '@/types/fiscal';
import type { Order } from '@/types/ecommerce';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { TableCardSkeleton } from '@/components/ui/skeleton';
import { apiErrorMessage, apiErrorStatus } from '@/lib/utils/apiError';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copy,
  FileCode2,
  FilePlus2,
  Layers,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';

type ActiveTab = 'INVOICES' | 'EMISSION';

const CONTINGENCY_STORAGE_KEY = 'livraria-fiscal-contingency-mode';
const UF_OPTIONS = ['PR', 'SP', 'RJ', 'MG', 'SC', 'RS', 'DF', 'BA', 'GO', 'PE'];

function formatAccessKey(key?: string | null): string {
  if (!key) return '-';
  return key.replace(/(.{4})/g, '$1 ').trim();
}

function getStatusBadge(status: FiscalStatus) {
  switch (status) {
    case 'AUTORIZADA':
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
          AUTORIZADA
        </Badge>
      );
    case 'CONTINGENCIA':
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]">
          CONTINGÊNCIA
        </Badge>
      );
    case 'CANCELADA':
      return (
        <Badge variant="destructive" className="text-[10px]">
          CANCELADA
        </Badge>
      );
    case 'REJEITADA':
      return (
        <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 text-[10px]">
          REJEITADA
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="text-[10px]">
          {status}
        </Badge>
      );
  }
}

export default function FiscalAdminPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('INVOICES');
  const [uf, setUf] = useState('SP');
  const [sefazStatus, setSefazStatus] = useState<SefazStatus | null>(null);
  const [checkingSefaz, setCheckingSefaz] = useState(false);

  const [manualContingency, setManualContingency] = useState(false);
  const [invoices, setInvoices] = useState<FiscalInvoice[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Filters
  const [accessKeySearch, setAccessKeySearch] = useState('');
  const [searchedInvoice, setSearchedInvoice] = useState<FiscalInvoice | null>(null);
  const [searchingKey, setSearchingKey] = useState(false);
  const [modelFilter, setModelFilter] = useState<'ALL' | FiscalModel>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FiscalStatus>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // DANFE modal
  const [danfeModal, setDanfeModal] = useState<{ invoice: FiscalInvoice; html: string } | null>(
    null
  );
  const [loadingDanfeId, setLoadingDanfeId] = useState<string | null>(null);
  const [downloadingXmlId, setDownloadingXmlId] = useState<string | null>(null);
  const danfeIframeRef = useRef<HTMLIFrameElement>(null);

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState<FiscalInvoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [canceling, setCanceling] = useState(false);

  // Batch & Manual Emission
  const [emissionSeries, setEmissionSeries] = useState('1');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [emittingOrderId, setEmittingOrderId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    running: boolean;
    done: number;
    total: number;
    succeeded: number;
    failed: number;
    errors: string[];
  } | null>(null);
  const [manualOrderId, setManualOrderId] = useState('');
  const [manualSaleId, setManualSaleId] = useState('');
  const [emittingManual, setEmittingManual] = useState<'NFE' | 'NFCE' | null>(null);

  useEffect(() => {
    try {
      setManualContingency(localStorage.getItem(CONTINGENCY_STORAGE_KEY) === 'true');
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleContingencyMode = () => {
    setManualContingency((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(CONTINGENCY_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleCheckSefaz = useCallback(async (targetUf: string) => {
    setCheckingSefaz(true);
    try {
      const status = await fiscalApi.consultSefazStatus(targetUf);
      setSefazStatus(status);
    } catch {
      setSefazStatus({
        operational: false,
        statusCode: 999,
        statusMessage: 'Falha de comunicação com serviço fiscal / SEFAZ.',
        uf: targetUf,
        environment: 'homologation',
        averageResponseTimeMs: 0,
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setCheckingSefaz(false);
    }
  }, []);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [invoicesFailed, setInvoicesFailed] = useState(false);

  const loadFiscalData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [invoicesRes, ordersRes] = await Promise.allSettled([
        fiscalApi.listInvoices(0, 100),
        ecommerceApi.listOrders(0, 50),
      ]);
      const invoicesOk = invoicesRes.status === 'fulfilled';
      const ordersOk = ordersRes.status === 'fulfilled';
      setInvoices(invoicesOk && Array.isArray(invoicesRes.value) ? invoicesRes.value : []);
      // Sem as notas, todo pedido pareceria pendente e poderia ser emitido de novo
      setOrders(invoicesOk && ordersOk && Array.isArray(ordersRes.value) ? ordersRes.value : []);
      setInvoicesFailed(!invoicesOk);
      setLoadError(
        !invoicesOk
          ? 'Não foi possível carregar as notas fiscais. Os totais não valem, e os pedidos pendentes ficam ocultos para evitar emissão em dobro.'
          : !ordersOk
            ? 'Não foi possível carregar os pedidos pendentes de emissão.'
            : null
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFiscalData();
    handleCheckSefaz(uf);
  }, [loadFiscalData, handleCheckSefaz, uf]);

  const effectiveContingencyActive =
    manualContingency || (sefazStatus !== null && !sefazStatus.operational);

  const invoiceStats = useMemo(() => {
    const authorized = invoices.filter((i) => i.status === 'AUTORIZADA');
    const contingency = invoices.filter((i) => i.status === 'CONTINGENCIA');
    const canceledOrRejected = invoices.filter(
      (i) => i.status === 'CANCELADA' || i.status === 'REJEITADA'
    );
    const totalAuthorizedValue = authorized.reduce((acc, item) => acc + (item.totalAmount || 0), 0);
    return {
      total: invoices.length,
      authorizedCount: authorized.length,
      contingencyCount: contingency.length,
      canceledCount: canceledOrRejected.length,
      totalAuthorizedValue,
    };
  }, [invoices]);

  const invoiceByOrderId = useMemo(() => {
    const map = new Map<string, FiscalInvoice>();
    for (const inv of invoices) {
      if (inv.orderId && inv.status !== 'CANCELADA') {
        map.set(inv.orderId, inv);
      }
    }
    return map;
  }, [invoices]);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status !== 'CANCELADO' && !invoiceByOrderId.has(o.id)),
    [orders, invoiceByOrderId]
  );

  const filteredInvoices = useMemo(() => {
    const base = searchedInvoice ? [searchedInvoice] : invoices;
    return base.filter((inv) => {
      if (modelFilter !== 'ALL' && inv.model !== modelFilter) return false;
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
      return true;
    });
  }, [invoices, searchedInvoice, modelFilter, statusFilter]);

  const {
    page: invoicesPage,
    setPage: setInvoicesPage,
    pageSize: invoicesPageSize,
    setPageSize: setInvoicesPageSize,
    totalItems: invoicesTotalItems,
    totalPages: invoicesTotalPages,
    paginatedItems: paginatedInvoices,
  } = usePagination(filteredInvoices, 20);

  const {
    page: emissionOrdersPage,
    setPage: setEmissionOrdersPage,
    pageSize: emissionOrdersPageSize,
    setPageSize: setEmissionOrdersPageSize,
    totalItems: emissionOrdersTotalItems,
    totalPages: emissionOrdersTotalPages,
    paginatedItems: paginatedEmissionOrders,
  } = usePagination(orders, 20);

  const handleCopyKey = async (inv: FiscalInvoice) => {
    if (!inv.accessKey) return;
    try {
      await navigator.clipboard.writeText(inv.accessKey);
      setCopiedId(inv.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleLookupByAccessKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = accessKeySearch.replace(/\D/g, '');
    if (!digits) {
      setSearchedInvoice(null);
      return;
    }
    if (digits.length !== 44) {
      setFeedback({
        type: 'error',
        text: 'Informe os 44 dígitos da Chave de Acesso para consulta direta na SEFAZ.',
      });
      return;
    }
    setSearchingKey(true);
    setFeedback(null);
    try {
      const found = await fiscalApi.getInvoiceByAccessKey(digits);
      setSearchedInvoice(found);
    } catch (err) {
      setSearchedInvoice(null);
      setFeedback({
        type: 'error',
        text:
          apiErrorStatus(err) === 404
            ? 'Nenhuma Nota Fiscal encontrada para a chave informada.'
            : apiErrorMessage(err, 'Não foi possível consultar a nota. Isso não quer dizer que ela não existe: tente novamente.'),
      });
    } finally {
      setSearchingKey(false);
    }
  };

  const handleOpenDanfe = async (inv: FiscalInvoice) => {
    setLoadingDanfeId(inv.id);
    setFeedback(null);
    try {
      const html = await fiscalApi.getDanfeHtml(inv.id);
      setDanfeModal({ invoice: inv, html });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível gerar o espelho do DANFE para esta nota.',
      });
    } finally {
      setLoadingDanfeId(null);
    }
  };

  const handlePrintDanfe = () => {
    const iframeWindow = danfeIframeRef.current?.contentWindow;
    if (iframeWindow) {
      iframeWindow.focus();
      iframeWindow.print();
    }
  };

  const handleDownloadXml = async (inv: FiscalInvoice) => {
    setDownloadingXmlId(inv.id);
    setFeedback(null);
    try {
      const xml = await fiscalApi.getInvoiceXml(inv.id);
      const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `nfe-${inv.accessKey || inv.invoiceNumber}.xml`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Falha ao baixar o XML autorizado da nota fiscal.',
      });
    } finally {
      setDownloadingXmlId(null);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    const trimmed = cancelReason.trim();
    if (trimmed.length < 15) return;

    setCanceling(true);
    setFeedback(null);
    try {
      const updated = await fiscalApi.cancelInvoice(cancelTarget.id, trimmed);
      setInvoices((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (searchedInvoice?.id === updated.id) setSearchedInvoice(updated);
      setCancelTarget(null);
      setCancelReason('');
      setFeedback({
        type: 'success',
        text: `Nota #${updated.invoiceNumber} cancelada perante a SEFAZ (cStat 135).`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Erro ao cancelar nota fiscal na SEFAZ.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setCanceling(false);
    }
  };

  const handleEmitSingleOrder = async (orderId: string) => {
    setEmittingOrderId(orderId);
    setFeedback(null);
    const parsedSeries = Math.max(1, parseInt(emissionSeries, 10) || 1);
    try {
      const created = await fiscalApi.emitNfeForOrder(orderId, { series: parsedSeries });
      await loadFiscalData();
      setSelectedOrderIds((prev) => prev.filter((id) => id !== orderId));
      setFeedback({
        type: 'success',
        text: `NF-e #${created.invoiceNumber} (${created.status}) emitida para o pedido.`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Falha ao emitir NF-e para o pedido.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setEmittingOrderId(null);
    }
  };

  const handleBatchEmit = async () => {
    if (selectedOrderIds.length === 0) return;
    const parsedSeries = Math.max(1, parseInt(emissionSeries, 10) || 1);
    const targets = [...selectedOrderIds];
    let succeeded = 0;
    let failed = 0;
    const errors: string[] = [];

    setBatchProgress({
      running: true,
      done: 0,
      total: targets.length,
      succeeded: 0,
      failed: 0,
      errors: [],
    });

    for (let i = 0; i < targets.length; i += 1) {
      const orderId = targets[i];
      try {
        await fiscalApi.emitNfeForOrder(orderId, { series: parsedSeries });
        succeeded += 1;
      } catch (err: unknown) {
        failed += 1;
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Erro desconhecido';
        errors.push(`Pedido ${orderId.slice(0, 8)}: ${msg}`);
      }
      setBatchProgress({
        running: i + 1 < targets.length,
        done: i + 1,
        total: targets.length,
        succeeded,
        failed,
        errors: [...errors],
      });
    }

    setSelectedOrderIds([]);
    await loadFiscalData();
  };

  const handleManualEmit = async (mode: 'NFE' | 'NFCE') => {
    const parsedSeries = Math.max(1, parseInt(emissionSeries, 10) || 1);
    const targetId = (mode === 'NFE' ? manualOrderId : manualSaleId).trim();
    if (!targetId) return;

    setEmittingManual(mode);
    setFeedback(null);
    try {
      const invoice =
        mode === 'NFE'
          ? await fiscalApi.emitNfeForOrder(targetId, { series: parsedSeries })
          : await fiscalApi.emitNfceForSale(targetId, { series: parsedSeries });
      await loadFiscalData();
      if (mode === 'NFE') setManualOrderId('');
      else setManualSaleId('');
      setFeedback({
        type: 'success',
        text: `${invoice.model === 'NFE_55' ? 'NF-e 55' : 'NFC-e 65'} #${invoice.invoiceNumber} gerada (${invoice.status}).`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Verifique se o UUID informado existe e pertence ao tenant atual.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setEmittingManual(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Receipt className="w-7 h-7 text-primary" />
            Módulo Fiscal & Homologação SEFAZ
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            NF-e Modelo 55, NFC-e Modelo 65, DANFE, XML autorizado, cancelamento e contingência
            offline
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={uf}
            onChange={(e) => setUf(e.target.value)}
            aria-label="UF da SEFAZ"
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {UF_OPTIONS.map((itemUf) => (
              <option key={itemUf} value={itemUf}>
                SEFAZ-{itemUf}
              </option>
            ))}
          </select>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleCheckSefaz(uf)}
            isLoading={checkingSefaz}
          >
            <ShieldAlert className="w-4 h-4 mr-1.5" />
            Consultar SEFAZ
          </Button>

          <Button
            variant={manualContingency ? 'destructive' : 'outline'}
            size="sm"
            onClick={toggleContingencyMode}
          >
            <WifiOff className="w-4 h-4 mr-1.5" />
            {manualContingency ? 'Contingência: ATIVA' : 'Ativar Contingência'}
          </Button>

          <Button variant="secondary" size="sm" onClick={loadFiscalData} isLoading={isLoading}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Atualizar
          </Button>
        </div>
      </div>

      {/* SEFAZ Status & Contingency Banner */}
      <Card
        className={
          effectiveContingencyActive
            ? 'border-amber-500/50 bg-amber-500/5'
            : 'border-emerald-500/40 bg-emerald-500/5'
        }
      >
        <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {effectiveContingencyActive ? (
              <ServerCrash className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm text-foreground">
                  WebService SEFAZ ({sefazStatus?.uf || uf})
                </span>
                <Badge
                  className={
                    sefazStatus?.operational && !manualContingency
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]'
                  }
                >
                  {manualContingency
                    ? 'CONTINGÊNCIA OFFLINE (MANUAL)'
                    : sefazStatus?.operational
                      ? `OPERACIONAL (cStat ${sefazStatus.statusCode})`
                      : `INDISPONÍVEL (cStat ${sefazStatus?.statusCode ?? '-'})`}
                </Badge>
                {sefazStatus?.environment && (
                  <Badge variant="outline" className="text-[10px] uppercase">
                    {sefazStatus.environment}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {manualContingency
                  ? `Modo de Contingência Offline (FS-DA / EPEC) chaveado pelo operador. Notas emitidas durante indisponibilidade ficam marcadas em CONTINGÊNCIA (${invoiceStats.contingencyCount} pendente(s) no histórico).`
                  : sefazStatus?.statusMessage || 'Aguardando verificação de status da SEFAZ...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-muted-foreground shrink-0">
            <div>
              <span className="block text-[10px] uppercase">Latência SEFAZ</span>
              <span className="font-mono font-semibold text-foreground">
                {sefazStatus ? `${sefazStatus.averageResponseTimeMs} ms` : '-'}
              </span>
            </div>
            <div>
              <span className="block text-[10px] uppercase">Última Consulta</span>
              <span className="font-medium text-foreground">
                {sefazStatus?.checkedAt ? formatDate(sefazStatus.checkedAt, true) : '-'}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {loadError && (
        <p role="alert" className="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-xs text-destructive">
          {loadError}
        </p>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-destructive/10 border-destructive/30 text-destructive'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Fechar aviso">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Notas Emitidas</span>
            <div className="text-2xl font-extrabold text-foreground mt-1">{invoiceStats.total}</div>
            <span className="text-[11px] text-muted-foreground">NF-e 55 e NFC-e 65</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Autorizadas SEFAZ</span>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
              {invoiceStats.authorizedCount}
            </div>
            <span className="text-[11px] text-muted-foreground">
              Total: {formatCurrencyBRL(invoiceStats.totalAuthorizedValue)}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Em Contingência</span>
            <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
              {invoiceStats.contingencyCount}
            </div>
            <span className="text-[11px] text-muted-foreground">Aguardando retorno SEFAZ</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Canceladas / Rejeitadas</span>
            <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
              {invoiceStats.canceledCount}
            </div>
            <span className="text-[11px] text-muted-foreground">Eventos cStat 135 / rejeições</span>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <Button
          size="sm"
          variant={activeTab === 'INVOICES' ? 'default' : 'outline'}
          onClick={() => setActiveTab('INVOICES')}
        >
          <Layers className="w-4 h-4 mr-1.5" />
          Notas Fiscais ({invoices.length})
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'EMISSION' ? 'default' : 'outline'}
          onClick={() => setActiveTab('EMISSION')}
        >
          <FilePlus2 className="w-4 h-4 mr-1.5" />
          Emissão Manual & em Lote ({pendingOrders.length} pendente{pendingOrders.length === 1 ? '' : 's'})
        </Button>
      </div>

      {activeTab === 'INVOICES' && (
        <div className="space-y-4">
          {/* Filters & Access Key Lookup */}
          <Card>
            <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <form onSubmit={handleLookupByAccessKey} className="flex flex-1 gap-2 max-w-2xl">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={accessKeySearch}
                    onChange={(e) => {
                      setAccessKeySearch(e.target.value);
                      if (!e.target.value.trim()) setSearchedInvoice(null);
                    }}
                    placeholder="Consultar por Chave de Acesso (44 dígitos)..."
                    className="pl-9 h-9 text-xs font-mono"
                    maxLength={54}
                  />
                </div>
                <Button type="submit" size="sm" variant="secondary" isLoading={searchingKey}>
                  Consultar Chave
                </Button>
                {searchedInvoice && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSearchedInvoice(null);
                      setAccessKeySearch('');
                    }}
                  >
                    Limpar
                  </Button>
                )}
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={modelFilter}
                  onChange={(e) => setModelFilter(e.target.value as 'ALL' | FiscalModel)}
                  className="h-9 rounded-md border border-input bg-card px-2.5 text-xs"
                >
                  <option value="ALL">Todos os Modelos</option>
                  <option value="NFE_55">NF-e Modelo 55</option>
                  <option value="NFCE_65">NFC-e Modelo 65</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | FiscalStatus)}
                  className="h-9 rounded-md border border-input bg-card px-2.5 text-xs"
                >
                  <option value="ALL">Todos os Status</option>
                  <option value="AUTORIZADA">Autorizada</option>
                  <option value="CONTINGENCIA">Contingência</option>
                  <option value="CANCELADA">Cancelada</option>
                  <option value="REJEITADA">Rejeitada</option>
                  <option value="EMITIDA">Emitida</option>
                </select>
              </div>
            </CardContent>
          </Card>

          {/* Invoices Table */}
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              {isLoading ? (
                <TableCardSkeleton rows={6} columns={6} />
              ) : filteredInvoices.length === 0 ? (
                <div className="p-10 text-center text-xs text-muted-foreground">
                  {invoicesFailed
                    ? 'As notas fiscais não foram carregadas.'
                    : 'Nenhuma nota fiscal encontrada para os filtros aplicados.'}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                      <th className="py-3 px-4 font-semibold">Número / Modelo</th>
                      <th className="py-3 px-4 font-semibold">Chave de Acesso (44 dígitos)</th>
                      <th className="py-3 px-4 font-semibold">Valor & Tributação</th>
                      <th className="py-3 px-4 font-semibold">Status SEFAZ</th>
                      <th className="py-3 px-4 font-semibold">Emissão</th>
                      <th className="py-3 px-4 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {paginatedInvoices.map((inv) => {
                      const totalTaxes =
                        (inv.totalTaxIcms || 0) + (inv.totalTaxPis || 0) + (inv.totalTaxCofins || 0);
                      const canCancel = inv.status === 'AUTORIZADA' || inv.status === 'CONTINGENCIA';

                      return (
                        <tr key={inv.id} className="hover:bg-muted/20">
                          <td className="py-3 px-4 align-top">
                            <div className="font-bold text-foreground">
                              #{inv.invoiceNumber} • Série {inv.series}
                            </div>
                            <Badge variant="outline" className="mt-1 text-[10px]">
                              {inv.model === 'NFE_55' ? 'NF-e 55' : 'NFC-e 65'}
                            </Badge>
                          </td>

                          <td className="py-3 px-4 align-top max-w-[280px]">
                            <div className="font-mono text-[11px] break-all text-foreground">
                              {formatAccessKey(inv.accessKey)}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyKey(inv)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary hover:underline cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedId === inv.id ? 'Chave copiada' : 'Copiar chave'}
                            </button>
                          </td>

                          <td className="py-3 px-4 align-top">
                            <div className="font-bold text-foreground">
                              {formatCurrencyBRL(inv.totalAmount)}
                            </div>
                            <span className="text-[11px] text-muted-foreground block">
                              {totalTaxes === 0
                                ? 'Imunidade Livros (CFOP/CST isento)'
                                : `Tributos: ${formatCurrencyBRL(totalTaxes)}`}
                            </span>
                          </td>

                          <td className="py-3 px-4 align-top space-y-1">
                            {getStatusBadge(inv.status)}
                            {inv.protocolNumber && (
                              <div className="text-[11px] font-mono text-muted-foreground">
                                Prot.: {inv.protocolNumber}
                              </div>
                            )}
                            {inv.cancellationReason && (
                              <div className="text-[11px] text-destructive line-clamp-2 max-w-[200px]">
                                Motivo: {inv.cancellationReason}
                              </div>
                            )}
                            {inv.rejectionReason && (
                              <div className="text-[11px] text-rose-600 line-clamp-2 max-w-[200px]">
                                {inv.rejectionReason}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 align-top text-muted-foreground whitespace-nowrap">
                            {formatDate(inv.authorizedAt || inv.createdAt, true)}
                          </td>

                          <td className="py-3 px-4 align-top text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                isLoading={loadingDanfeId === inv.id}
                                onClick={() => handleOpenDanfe(inv)}
                              >
                                <Printer className="w-3.5 h-3.5 mr-1" />
                                DANFE
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                isLoading={downloadingXmlId === inv.id}
                                onClick={() => handleDownloadXml(inv)}
                              >
                                <FileCode2 className="w-3.5 h-3.5 mr-1" />
                                XML
                              </Button>

                              {canCancel && (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => {
                                    setCancelTarget(inv);
                                    setCancelReason('');
                                  }}
                                >
                                  <Ban className="w-3.5 h-3.5 mr-1" />
                                  Cancelar
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
            <Pagination
              page={invoicesPage}
              totalPages={invoicesTotalPages}
              totalItems={invoicesTotalItems}
              pageSize={invoicesPageSize}
              onPageChange={setInvoicesPage}
              onPageSizeChange={setInvoicesPageSize}
              pageSizeOptions={[10, 20, 50]}
            />
          </Card>
        </div>
      )}

      {activeTab === 'EMISSION' && (
        <div className="space-y-6">
          {/* Batch Controls & Orders Table */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Emissão Manual & em Lote de NF-e (Modelo 55)</CardTitle>
                  <CardDescription className="text-xs">
                    Selecione pedidos pendentes de faturamento fiscal para transmitir à SEFAZ em
                    lote ou individualmente.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="fiscal-series" className="text-xs whitespace-nowrap">
                      Série:
                    </Label>
                    <Input
                      id="fiscal-series"
                      type="number"
                      min={1}
                      value={emissionSeries}
                      onChange={(e) => setEmissionSeries(e.target.value)}
                      className="w-16 h-8 text-xs text-center"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pendingOrders.length === 0}
                    onClick={() =>
                      setSelectedOrderIds((prev) =>
                        prev.length === pendingOrders.length ? [] : pendingOrders.map((o) => o.id)
                      )
                    }
                  >
                    {selectedOrderIds.length === pendingOrders.length && pendingOrders.length > 0
                      ? 'Desmarcar todos'
                      : 'Selecionar pendentes'}
                  </Button>
                  <Button
                    size="sm"
                    disabled={selectedOrderIds.length === 0 || Boolean(batchProgress?.running)}
                    isLoading={Boolean(batchProgress?.running)}
                    onClick={handleBatchEmit}
                  >
                    <FilePlus2 className="w-4 h-4 mr-1.5" />
                    Emitir em Lote ({selectedOrderIds.length})
                  </Button>
                </div>
              </div>
            </CardHeader>

            {batchProgress && (
              <div className="mx-6 mb-4 p-3 rounded-lg border border-border bg-muted/40 text-xs space-y-1">
                <div className="font-semibold text-foreground">
                  Processamento em Lote: {batchProgress.done}/{batchProgress.total} • Sucesso:{' '}
                  {batchProgress.succeeded} • Falhas: {batchProgress.failed}
                </div>
                {batchProgress.errors.length > 0 && (
                  <ul className="list-disc pl-4 text-destructive space-y-0.5">
                    {batchProgress.errors.map((errText, idx) => (
                      <li key={idx}>{errText}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <CardContent className="p-0 overflow-x-auto">
              {orders.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  {loadError
                    ? 'Os pedidos pendentes não foram carregados.'
                    : 'Nenhum pedido carregado no momento.'}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                      <th className="py-2.5 px-4 w-10">Sel.</th>
                      <th className="py-2.5 px-4 font-semibold">Pedido</th>
                      <th className="py-2.5 px-4 font-semibold">Cliente</th>
                      <th className="py-2.5 px-4 font-semibold">Total</th>
                      <th className="py-2.5 px-4 font-semibold">Status Pedido</th>
                      <th className="py-2.5 px-4 font-semibold">Situação Fiscal</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {paginatedEmissionOrders.map((order) => {
                      const existingInv = invoiceByOrderId.get(order.id);
                      const isCanceled = order.status === 'CANCELADO';
                      const canSelect = !existingInv && !isCanceled;
                      const checked = selectedOrderIds.includes(order.id);

                      return (
                        <tr key={order.id} className="hover:bg-muted/20">
                          <td className="py-2.5 px-4">
                            <input
                              type="checkbox"
                              disabled={!canSelect}
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedOrderIds((prev) => [...prev, order.id]);
                                } else {
                                  setSelectedOrderIds((prev) =>
                                    prev.filter((id) => id !== order.id)
                                  );
                                }
                              }}
                            />
                          </td>
                          <td className="py-2.5 px-4 font-mono font-semibold text-foreground">
                            {order.orderNumber}
                            <div className="text-[10px] font-normal text-muted-foreground">
                              {formatDate(order.createdAt, false)}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-foreground">{order.customerName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {order.customerEmail}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 font-semibold">
                            {formatCurrencyBRL(order.totalAmount)}
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant="outline" className="text-[10px]">
                              {order.status}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4">
                            {existingInv ? (
                              <div className="flex items-center gap-1.5">
                                {getStatusBadge(existingInv.status)}
                                <span className="font-mono text-[11px]">
                                  #{existingInv.invoiceNumber}
                                </span>
                              </div>
                            ) : isCanceled ? (
                              <span className="text-muted-foreground">Bloqueado (cancelado)</span>
                            ) : (
                              <Badge variant="secondary" className="text-[10px]">
                                Pendente NF-e
                              </Badge>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {existingInv ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                isLoading={loadingDanfeId === existingInv.id}
                                onClick={() => handleOpenDanfe(existingInv)}
                              >
                                <Printer className="w-3.5 h-3.5 mr-1" />
                                Ver DANFE
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                className="h-7 px-2.5 text-[11px]"
                                disabled={isCanceled}
                                isLoading={emittingOrderId === order.id}
                                onClick={() => handleEmitSingleOrder(order.id)}
                              >
                                Emitir NF-e
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </CardContent>
            <Pagination
              page={emissionOrdersPage}
              totalPages={emissionOrdersTotalPages}
              totalItems={emissionOrdersTotalItems}
              pageSize={emissionOrdersPageSize}
              onPageChange={setEmissionOrdersPage}
              onPageSizeChange={setEmissionOrdersPageSize}
              pageSizeOptions={[10, 20, 50]}
            />
          </Card>

          {/* Direct Emission by ID */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Emissão Direta de NF-e 55 por UUID do Pedido</CardTitle>
              </CardHeader>
              <CardContent className="flex gap-2">
                <Input
                  value={manualOrderId}
                  onChange={(e) => setManualOrderId(e.target.value)}
                  placeholder="UUID do pedido..."
                  className="h-9 text-xs font-mono"
                />
                <Button
                  size="sm"
                  disabled={!manualOrderId.trim()}
                  isLoading={emittingManual === 'NFE'}
                  onClick={() => handleManualEmit('NFE')}
                >
                  Emitir 55
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Emissão Direta de NFC-e 65 por UUID da Venda PDV</CardTitle>
              </CardHeader>
              <CardContent className="flex gap-2">
                <Input
                  value={manualSaleId}
                  onChange={(e) => setManualSaleId(e.target.value)}
                  placeholder="UUID da venda PDV..."
                  className="h-9 text-xs font-mono"
                />
                <Button
                  size="sm"
                  disabled={!manualSaleId.trim()}
                  isLoading={emittingManual === 'NFCE'}
                  onClick={() => handleManualEmit('NFCE')}
                >
                  Emitir 65
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* DANFE Preview & Print Modal */}
      {danfeModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Espelho DANFE • #{danfeModal.invoice.invoiceNumber} (Série{' '}
                  {danfeModal.invoice.series})
                </h2>
                <p className="text-[11px] font-mono text-muted-foreground">
                  Chave: {formatAccessKey(danfeModal.invoice.accessKey)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={handlePrintDanfe}>
                  <Printer className="w-4 h-4 mr-1.5" />
                  Imprimir DANFE
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDanfeModal(null)}
                  aria-label="Fechar pré-visualização DANFE"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
            <iframe
              ref={danfeIframeRef}
              title={`DANFE ${danfeModal.invoice.invoiceNumber}`}
              srcDoc={danfeModal.html}
              className="flex-1 w-full bg-white"
            />
          </div>
        </div>
      )}

      {/* Cancel Invoice Modal (min 15 chars legal justification) */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCancel}
            className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Cancelar Nota Fiscal #{cancelTarget.invoiceNumber}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Transmite evento de cancelamento perante a SEFAZ (cStat 135).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                aria-label="Fechar modal de cancelamento"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <Label htmlFor="cancel-reason">Justificativa Legal (15 a 255 caracteres)</Label>
                <span
                  className={
                    cancelReason.trim().length >= 15
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-amber-600 dark:text-amber-400 font-semibold'
                  }
                >
                  {cancelReason.trim().length}/15 mín.
                </span>
              </div>
              <textarea
                id="cancel-reason"
                rows={4}
                maxLength={255}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Descreva o motivo do cancelamento fiscal (ex.: Erro no preenchimento do destinatário ou devolução integral do pedido)..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCancelTarget(null)}>
                Voltar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={cancelReason.trim().length < 15}
                isLoading={canceling}
              >
                Confirmar Cancelamento SEFAZ
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
