'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/authStore';
import { stockApi } from '@/lib/api/stock';
import { posApi } from '@/lib/api/pos';
import { pdvDb, type LocalCatalogItem, type LocalOfflineSale } from '@/lib/db';
import { canOperateBranch } from '@/lib/utils/branches';
import { getEventPriceMap } from '@/lib/utils/eventPricing';
import type { QueryState } from '@/lib/utils/loadFailures';
import { storeToday, withPriceOfDay } from '@/lib/utils/promotion';
import type { Company } from '@/types/stock';
import type { CashShift, PosSale } from '@/types/pos';
import { PdvTerminalTab } from '@/components/pdv/PdvTerminalTab';
import { PdvShiftTab } from '@/components/pdv/PdvShiftTab';
import { PdvEventDaysTab } from '@/components/pdv/PdvEventDaysTab';
import { PdvSyncTab } from '@/components/pdv/PdvSyncTab';
import { PdvThemeToggle } from '@/components/pdv/PdvThemeToggle';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PdvScreenSkeleton } from '@/components/ui/skeleton';
import {
  CalendarCheck,
  Smartphone,
  ScanBarcode,
  Coins,
  RefreshCw,
  LogOut,
  Wifi,
  WifiOff,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  MapPin,
} from 'lucide-react';

type PdvTab = 'terminal' | 'shift' | 'days' | 'sync';

function extractErr(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const r = (err as { response?: { data?: { message?: string } } }).response;
    if (r?.data?.message) return r.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function PdvWorkspaceContent() {
  const searchParams = useSearchParams();
  const requestedCompanyId =
    searchParams.get('companyId') || searchParams.get('stock_location_id') || '';

  const { user, activeBranchId, setActiveBranchId, logout } = useAuthStore();

  const [activeTab, setActiveTab] = useState<PdvTab>('terminal');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');

  const [catalogItems, setCatalogItems] = useState<LocalCatalogItem[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [isSyncingCatalog, setIsSyncingCatalog] = useState(false);

  const [currentShift, setCurrentShift] = useState<CashShift | null>(null);
  const [shiftHistory, setShiftHistory] = useState<CashShift[]>([]);
  const [recentSales, setRecentSales] = useState<PosSale[]>([]);

  // Consultas que falharam com o caixa conectado. Sem conexão, o PDV trabalha com o que está guardado.
  const [shiftQuery, setShiftQuery] = useState<QueryState>('loading');
  const [companiesFailed, setCompaniesFailed] = useState(false);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [listsFailed, setListsFailed] = useState({ shifts: false, sales: false });
  const [companiesAttempt, setCompaniesAttempt] = useState(0);
  const shiftCompany = useRef('');
  const shiftSeq = useRef(0);

  const [offlineSales, setOfflineSales] = useState<LocalOfflineSale[]>([]);
  const [isSyncingSales, setIsSyncingSales] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const activeCompanies = useMemo(() => companies.filter((c) => c.active), [companies]);
  const selectedCompany = useMemo(
    () => companies.find((c) => c.id === selectedCompanyId) || null,
    [companies, selectedCompanyId]
  );

  // Listen to browser network state
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Load local IndexedDB catalog & offline queue
  const loadLocalState = useCallback(async (compId: string) => {
    try {
      const [allCat, allSales] = await Promise.all([
        compId
          ? pdvDb.catalog.where('companyId').equals(compId).toArray()
          : pdvDb.catalog.toArray(),
        pdvDb.offlineSales.orderBy('createdAt').reverse().toArray(),
      ]);
      const localPrices = compId ? await getEventPriceMap(compId) : {};
      const merged = allCat.map((item) =>
        withPriceOfDay({ ...item, eventPrice: localPrices[item.id] ?? item.eventPrice })
      );
      // Com saldo igual, o ativo vem antes: o mesmo ISBN pode estar em um cadastro antigo, já desativado
      merged.sort((a, b) => b.stock - a.stock || Number(!!a.inactive) - Number(!!b.inactive) || a.title.localeCompare(b.title, 'pt-BR'));
      setCatalogItems(merged);
      setOfflineSales(
        compId ? allSales.filter((s) => s.companyId === compId) : allSales
      );
    } catch {
      // Fallback safely if IndexedDB is locked
    }
  }, []);

  // Load companies on mount
  useEffect(() => {
    let active = true;
    const initCompanies = async () => {
      try {
        const list = await stockApi.listCompanies();
        if (!active) return;
        const arr = (Array.isArray(list) ? list : []).filter((c) => canOperateBranch(user, c.id));
        setCompanies(arr);
        setCompaniesFailed(false);
        const onlyActive = arr.filter((c) => c.active);
        const picked =
          (requestedCompanyId && arr.some((c) => c.id === requestedCompanyId)
            ? requestedCompanyId
            : '') ||
          (activeBranchId && onlyActive.some((c) => c.id === activeBranchId)
            ? activeBranchId
            : '') ||
          onlyActive[0]?.id ||
          arr[0]?.id ||
          '';
        setSelectedCompanyId(picked);
      } catch {
        if (!active) return;
        setCompaniesFailed(true);
        const fallback = requestedCompanyId || activeBranchId || '';
        setSelectedCompanyId(fallback);
      }
    };
    initCompanies();
    return () => {
      active = false;
    };
  }, [requestedCompanyId, activeBranchId, user, companiesAttempt]);

  const syncCatalogForCompany = useCallback(
    async (compId: string) => {
      if (!compId) return;
      if (!isOnline) {
        await loadLocalState(compId);
        return;
      }
      setIsSyncingCatalog(true);
      try {
        const res = await posApi.syncCatalog(compId);
        const localEventPrices = await getEventPriceMap(compId);
        const nowIso = res.synchronizedAt || new Date().toISOString();

        const rows: LocalCatalogItem[] = (res.items || []).map((item) =>
          withPriceOfDay({
            id: item.skuId,
            companyId: compId,
            productId: item.productId,
            title: item.title,
            sku: item.skuCode,
            ean: item.barcode || undefined,
            isbn: item.isbn || undefined,
            price: item.price,
            catalogPrice: item.catalogPrice ?? item.price,
            // Uma API ainda sem o período da promoção só informa a que está em vigor
            registeredPromotionalPrice: item.registeredPromotionalPrice ?? item.promotionalPrice ?? undefined,
            promotionStartsOn: item.promotionStartsOn || undefined,
            promotionEndsOn: item.promotionEndsOn || undefined,
            eventPrice: localEventPrices[item.skuId] ?? item.eventPrice ?? undefined,
            stock: item.availableStock,
            inactive: item.active === false,
            physicalStock: item.physicalStock,
            coverUrl: item.coverUrl || undefined,
            updatedAt: nowIso,
          })
        );

        await pdvDb.transaction('rw', pdvDb.catalog, async () => {
          const stale = await pdvDb.catalog.where('companyId').equals(compId).primaryKeys();
          if (stale.length > 0) await pdvDb.catalog.bulkDelete(stale);
          if (rows.length > 0) await pdvDb.catalog.bulkPut(rows);
        });

        setLastSyncAt(nowIso);
        setCatalogFailed(false);
      } catch {
        // Continua com o que está guardado no aparelho
        setCatalogFailed(true);
      } finally {
        setIsSyncingCatalog(false);
        await loadLocalState(compId);
      }
    },
    [isOnline, loadLocalState]
  );

  const loadShiftAndSales = useCallback(
    async (compId: string) => {
      if (!compId) return;
      // Turno e listas de outra unidade não valem para esta
      if (shiftCompany.current !== compId) {
        shiftCompany.current = compId;
        shiftSeq.current++;
        setCurrentShift(null);
        setShiftHistory([]);
        setRecentSales([]);
        setShiftQuery('loading');
        setListsFailed({ shifts: false, sales: false });
      }
      if (!isOnline) return;
      const seq = ++shiftSeq.current;
      const [cur, shifts, sales] = await Promise.all([
        posApi.getCurrentShift(compId).catch(() => undefined),
        posApi.listShifts(compId, 0, 10).catch(() => null),
        posApi.listSales({ companyId: compId, page: 0, size: 25 }).catch(() => null),
      ]);
      if (seq !== shiftSeq.current) return;
      // Falha não é caixa fechado: fica o último turno conhecido desta unidade
      if (cur !== undefined) setCurrentShift(cur);
      setShiftQuery(cur !== undefined ? 'ok' : 'failed');
      if (shifts) setShiftHistory(shifts);
      if (sales) setRecentSales(sales);
      setListsFailed({ shifts: !shifts, sales: !sales });
    },
    [isOnline]
  );

  const flushOfflineQueue = useCallback(
    async (showFeedback = false) => {
      if (!isOnline) return;
      const pending = await pdvDb.offlineSales.filter((s) => !s.synced).toArray();
      if (pending.length === 0) return;

      setIsSyncingSales(true);
      try {
        const payload = pending.map((s) => ({
          companyId: s.companyId,
          shiftId:
            s.shiftId && s.shiftId !== 'OFFLINE_SHIFT' ? s.shiftId : undefined,
          clientUuid: s.clientUuid,
          customerName: s.customerName,
          customerCpfCnpj: s.customerCpfCnpj,
          discount: s.discount ?? 0,
          items: s.items.map((i) => ({
            skuId: i.skuId,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            discount: 0,
          })),
          payments: s.payments.map((p) => ({
            paymentMethod: p.method,
            amount: p.amount,
          })),
        }));

        const res = await posApi.syncOfflineSales(payload);
        const nowIso = new Date().toISOString();

        for (const local of pending) {
          const matched = res.processedSales.find((ps) => ps.clientUuid === local.clientUuid);
          if (matched || res.failures === 0) {
            await pdvDb.offlineSales.update(local.id, {
              synced: true,
              syncedAt: nowIso,
              saleNumber: matched?.saleNumber || local.saleNumber,
              syncError: undefined,
            });
          }
        }

        if (showFeedback) {
          setSuccessMsg(
            `Sincronização concluída: ${res.successfullyProcessed} enviada(s), ${res.alreadyProcessedDuplicates} duplicata(s) ignorada(s), ${res.failures} falha(s).`
          );
          if (res.failureReasons?.length) {
            setErrorMsg(`Vendas que continuam na fila: ${res.failureReasons.join(' ')}`);
          }
        }
      } catch (err) {
        if (showFeedback) {
          setErrorMsg(extractErr(err, 'Erro ao sincronizar vendas offline.'));
        }
      } finally {
        setIsSyncingSales(false);
        await loadLocalState(selectedCompanyId);
        if (selectedCompanyId) {
          await loadShiftAndSales(selectedCompanyId);
        }
      }
    },
    [isOnline, loadLocalState, loadShiftAndSales, selectedCompanyId]
  );

  useEffect(() => {
    if (!selectedCompanyId) return;
    loadLocalState(selectedCompanyId);
    syncCatalogForCompany(selectedCompanyId);
    loadShiftAndSales(selectedCompanyId);
  }, [selectedCompanyId, loadLocalState, syncCatalogForCompany, loadShiftAndSales]);

  // Caixa aberto na virada do dia: promoções começam e terminam sem precisar recarregar
  useEffect(() => {
    let day = storeToday();
    const timer = setInterval(() => {
      if (storeToday() === day) return;
      day = storeToday();
      loadLocalState(selectedCompanyId);
    }, 60_000);
    return () => clearInterval(timer);
  }, [selectedCompanyId, loadLocalState]);

  useEffect(() => {
    if (isOnline) {
      flushOfflineQueue(false);
    }
  }, [isOnline, flushOfflineQueue]);

  const handleShiftChanged = (next: CashShift | null) => {
    setCurrentShift(next);
    setShiftQuery('ok');
  };

  const retryLoads = () => {
    if (companiesFailed) setCompaniesAttempt((n) => n + 1);
    if (!selectedCompanyId) return;
    if (catalogFailed) syncCatalogForCompany(selectedCompanyId);
    loadShiftAndSales(selectedCompanyId);
  };

  const failedLoads = [
    companiesFailed && 'unidades',
    shiftQuery === 'failed' && 'turno do caixa',
    catalogFailed && 'preços e saldos',
    listsFailed.sales && 'vendas recentes',
    listsFailed.shifts && 'histórico de turnos',
  ].filter(Boolean);

  const shiftLabel = currentShift
    ? `Turno ${currentShift.shiftNumber} Aberto`
    : shiftQuery === 'ok'
      ? 'Turno Automático / Fechado'
      : !isOnline
        ? 'Sem conexão: turno não consultado'
        : shiftQuery === 'failed'
          ? 'Turno não consultado'
          : 'Consultando turno...';

  const pendingOfflineCount = offlineSales.filter((s) => !s.synced).length;
  const companyDisplayName = selectedCompany?.name || 'Unidade / Balcão';
  const isEventLocation = Boolean(selectedCompany && !selectedCompany.headquarters);

  return (
    <div className="flex-1 flex flex-col p-4 sm:p-6 max-w-7xl mx-auto w-full gap-5">
      {/* Top Header */}
      <div className="sticky top-0 z-30 bg-slate-100/95 dark:bg-slate-900/95 backdrop-blur -mx-4 sm:-mx-6 px-4 sm:px-6 pt-3 pb-4 -mt-4 sm:-mt-6 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight text-slate-900 dark:text-white">PDV Móvel & Balcão</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Operador: {user?.name || 'Usuário'} •{' '}
              {shiftLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {companies.length > 0 && (
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1">
              <MapPin className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
              <select
                value={selectedCompanyId}
                onChange={(e) => {
                  setSelectedCompanyId(e.target.value);
                  setActiveBranchId(e.target.value);
                }}
                className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none max-w-[210px] truncate"
              >
                {activeCompanies.map((c) => (
                  <option key={c.id} value={c.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                    {c.headquarters ? 'Matriz' : 'Evento'}: {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <Badge
            variant="outline"
            className={
              isOnline
                ? 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30 gap-1.5 py-1'
                : 'text-amber-700 dark:text-amber-400 border-amber-500/30 gap-1.5 py-1'
            }
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {isOnline ? 'Online' : 'Offline-First'}
          </Badge>

          <PdvThemeToggle />

          <Link
            href="/admin"
            className="text-xs text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 px-2"
          >
            Backoffice <ArrowRight className="w-3.5 h-3.5" />
          </Link>

          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <LogOut className="w-4 h-4 mr-1" />
            Sair
          </Button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('terminal')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition ${activeTab === 'terminal'
              ? 'bg-emerald-700 dark:bg-emerald-600 text-white'
              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
          >
            <ScanBarcode className="w-4 h-4" />
            Frente de Caixa
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shift')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition ${activeTab === 'shift'
              ? 'bg-blue-600 text-white'
              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
          >
            <Coins className="w-4 h-4" />
            Controle de Turno
          </button>

          {isEventLocation && (
            <button
              type="button"
              onClick={() => setActiveTab('days')}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition ${activeTab === 'days'
                ? 'bg-violet-600 text-white'
                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <CalendarCheck className="w-4 h-4" />
              Conferência Diária
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition ${activeTab === 'sync'
              ? 'bg-amber-700 dark:bg-amber-600 text-white'
              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
          >
            <RefreshCw className="w-4 h-4" />
            Fila & Sync
            {pendingOfflineCount > 0 && (
              <Badge className="ml-1 bg-black/30 text-white text-[10px] px-1.5 py-0">
                {pendingOfflineCount}
              </Badge>
            )}
          </button>
        </div>

        <span className="text-xs text-slate-600 dark:text-slate-400">
          {catalogItems.length} SKU(s) em cache local
        </span>
      </div>

      {isOnline && failedLoads.length > 0 && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Não foi possível consultar: {failedLoads.join(', ')}. O que aparece na tela pode estar desatualizado.
            </span>
          </div>
          <button type="button" onClick={retryLoads} className="underline font-semibold">
            Tentar novamente
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-800 dark:text-red-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="underline">
            Fechar
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg(null)} className="underline">
            Fechar
          </button>
        </div>
      )}

      {activeTab === 'terminal' && (
        <PdvTerminalTab
          companyId={selectedCompanyId}
          companyName={companyDisplayName}
          companyCnpj={selectedCompany?.cnpj}
          operatorId={user?.id || 'OPERATOR'}
          isOnline={isOnline}
          isEventLocation={isEventLocation}
          catalogItems={catalogItems}
          isLoadingCatalog={isSyncingCatalog}
          catalogFailed={isOnline && catalogFailed}
          currentShift={currentShift}
          onSaleCompleted={() => {
            loadLocalState(selectedCompanyId);
            loadShiftAndSales(selectedCompanyId);
          }}
          onError={(m) => setErrorMsg(m)}
        />
      )}

      {activeTab === 'shift' && (
        <PdvShiftTab
          companyId={selectedCompanyId}
          companyName={companyDisplayName}
          isOnline={isOnline}
          currentShift={currentShift}
          shiftHistory={shiftHistory}
          recentSales={recentSales}
          shiftQuery={shiftQuery}
          salesFailed={listsFailed.sales}
          onShiftChanged={handleShiftChanged}
          onRefreshAll={() => {
            syncCatalogForCompany(selectedCompanyId);
            loadShiftAndSales(selectedCompanyId);
          }}
          onError={(m) => {
            setSuccessMsg(null);
            setErrorMsg(m);
          }}
          onSuccess={(m) => {
            setErrorMsg(null);
            setSuccessMsg(m);
          }}
        />
      )}

      {activeTab === 'days' && isEventLocation && (
        <PdvEventDaysTab
          companyId={selectedCompanyId}
          onError={(m) => {
            setSuccessMsg(null);
            setErrorMsg(m);
          }}
          onSuccess={(m) => {
            setErrorMsg(null);
            setSuccessMsg(m);
          }}
        />
      )}

      {activeTab === 'sync' && (
        <PdvSyncTab
          companyName={companyDisplayName}
          companyCnpj={selectedCompany?.cnpj}
          isOnline={isOnline}
          cachedCount={catalogItems.length}
          lastSyncAt={lastSyncAt}
          offlineSales={offlineSales}
          isSyncingCatalog={isSyncingCatalog}
          isSyncingSales={isSyncingSales}
          onSyncCatalog={() => syncCatalogForCompany(selectedCompanyId)}
          onSyncOfflineSales={() => flushOfflineQueue(true)}
        />
      )}
    </div>
  );
}

export default function PdvDashboardPage() {
  return (
    <Suspense fallback={<PdvScreenSkeleton />}>
      <PdvWorkspaceContent />
    </Suspense>
  );
}
