'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/stores/authStore';
import { fairEventsApi } from '@/lib/api/events';
import { stockApi } from '@/lib/api/stock';
import { catalogApi } from '@/lib/api/catalog';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import { canOperateBranch } from '@/lib/utils/branches';
import { enrichStockMapWithBundles } from '@/lib/utils/catalogHelpers';
import { saveEventPrices } from '@/lib/utils/eventPricing';
import { exportFairEventCsv, openPrintableFairEventReport } from '@/lib/utils/eventReportPrint';
import type {
  FairEventDetail,
  FairEventStatus,
  FairEventSummary,
} from '@/types/events';
import type { Company } from '@/types/stock';
import type { Product } from '@/types/catalog';
import { EventProductsTab, type SkuCatalogEntry } from '@/components/events/EventProductsTab';
import { EventSalesTab } from '@/components/events/EventSalesTab';
import { EventDaysTab } from '@/components/events/EventDaysTab';
import { EventClosingTab } from '@/components/events/EventClosingTab';
import { EventReportTab } from '@/components/events/EventReportTab';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LoadError } from '@/components/ui/load-error';
import { TableRowsSkeleton } from '@/components/ui/skeleton';
import { stockQtyLabel, stockQueryBlock, trackLoadFailures, type QueryState } from '@/lib/utils/loadFailures';
import {
  CalendarCheck,
  Plus,
  RefreshCw,
  ArrowLeft,
  Printer,
  Download,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  X,
  Trash2,
  Package,
  ShoppingBag,
  ClipboardCheck,
  FileText,
  Play,
  Flag,
  Lock,
  Save,
  MapPin,
} from 'lucide-react';

type StageFilter = 'ALL' | FairEventStatus;
type WorkspaceTab = 'products' | 'sales' | 'days' | 'closing' | 'report';

const STATUS_META: Record<
  FairEventStatus,
  { label: string; badgeClass: string; stepIndex: number }
> = {
  PREPARACAO: {
    label: 'Preparação',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    stepIndex: 0,
  },
  ATIVO: {
    label: 'Ativo',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    stepIndex: 1,
  },
  FECHAMENTO: {
    label: 'Fechamento',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
    stepIndex: 2,
  },
  FINALIZADO: {
    label: 'Finalizado',
    badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
    stepIndex: 3,
  },
};

const STAGE_ORDER: FairEventStatus[] = ['PREPARACAO', 'ATIVO', 'FECHAMENTO', 'FINALIZADO'];

function defaultTabForStatus(status: FairEventStatus): WorkspaceTab {
  switch (status) {
    case 'PREPARACAO':
      return 'products';
    case 'ATIVO':
      return 'sales';
    case 'FECHAMENTO':
      return 'closing';
    case 'FINALIZADO':
      return 'report';
  }
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const resp = (err as { response?: { data?: { message?: string } } }).response;
    if (resp?.data?.message) return resp.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function buildEventCodeFromName(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 27);
  return normalized ? `EVT-${normalized}` : 'EVT-';
}

function truncateText(text: string, maxLen = 46): string {
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function formatPeriod(startDate?: string | null, endDate?: string | null): string {
  if (!startDate && !endDate) return 'Sem período';
  const fmt = (d?: string | null) => {
    if (!d) return '?';
    const [y, m, day] = d.split('-');
    return y && m && day ? `${day}/${m}/${y}` : d;
  };
  return `${fmt(startDate)} — ${fmt(endDate)}`;
}

export default function EventsAdminPage() {
  const [events, setEvents] = useState<FairEventSummary[]>([]);
  const user = useAuthStore((state) => state.user);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoadingBase, setIsLoadingBase] = useState(true);

  const [stageFilter, setStageFilter] = useState<StageFilter>('ALL');
  const [detail, setDetail] = useState<FairEventDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('products');

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [eventsFailed, setEventsFailed] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Editable Event Info Form (inside workspace)
  const [infoForm, setInfoForm] = useState({
    name: '',
    location: '',
    startDate: '',
    endDate: '',
    notes: '',
  });
  const [isSavingInfo, setIsSavingInfo] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Create Event Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    code: 'EVT-',
    location: '',
    startDate: '',
    endDate: '',
    notes: '',
    originCompanyId: '',
    items: [] as Array<{
      skuId: string;
      skuCode: string;
      title: string;
      quantity: number;
      coverPrice: number;
      eventPrice: number;
    }>,
  });
  const [createSkuId, setCreateSkuId] = useState('');
  const [createSkuQty, setCreateSkuQty] = useState(1);
  const [createSkuPrice, setCreateSkuPrice] = useState(0);
  const [originStockMap, setOriginStockMap] = useState<Record<string, number>>({});
  const [originStockQuery, setOriginStockQuery] = useState<QueryState>('loading');
  const [originStockAttempt, setOriginStockAttempt] = useState(0);
  const [createQtyError, setCreateQtyError] = useState<string | null>(null);
  const [createItemErrors, setCreateItemErrors] = useState<Record<string, string>>({});
  const [createModalError, setCreateModalError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const mainStockCompanies = useMemo(() => {
    const operable = companies.filter((c) => c.active && canOperateBranch(user, c.id));
    const hq = operable.filter((c) => c.headquarters);
    return hq.length > 0 ? hq : operable;
  }, [companies, user]);

  const skuCatalog = useMemo<SkuCatalogEntry[]>(() => {
    const list: SkuCatalogEntry[] = [];
    products.forEach((p) => {
      (p.skus || []).forEach((s) => {
        list.push({
          id: s.id,
          skuCode: s.skuCode,
          title: `${p.title}${s.bindingType ? ` (${s.bindingType})` : ''}`,
          price: s.price || 0,
        });
      });
    });
    return list;
  }, [products]);

  const loadBaseData = useCallback(async () => {
    setIsLoadingBase(true);
    const { orElse, message } = trackLoadFailures();
    try {
      const [eventList, rawCompanies, rawProducts] = await Promise.all([
        fairEventsApi.listEvents(),
        stockApi.listCompanies(),
        orElse('produtos', catalogApi.listAllProducts(), null),
      ]);
      const productsError = message('Sem eles não é possível incluir livros no evento. Atualize a página.');
      if (productsError) setErrorBanner(productsError);
      const companyList = Array.isArray(rawCompanies)
        ? rawCompanies
        : (rawCompanies as unknown as { content?: Company[] })?.content ?? [];
      const productList = Array.isArray(rawProducts)
        ? rawProducts
        : (rawProducts as unknown as { content?: Product[] })?.content ?? [];

      setEvents(eventList);
      setCompanies(companyList);
      if (rawProducts) setProducts(productList);
      setEventsFailed(false);
    } catch (err) {
      setEventsFailed(true);
      setErrorBanner(extractErrorMessage(err, 'Falha ao carregar lista de eventos.'));
    } finally {
      setIsLoadingBase(false);
    }
  }, []);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  // Sync Dexie eventPrices & local header form whenever detail changes
  const applyDetailUpdate = useCallback((nextDetail: FairEventDetail) => {
    setDetail(nextDetail);
    setInfoForm({
      name: nextDetail.name || '',
      location: nextDetail.location || '',
      startDate: nextDetail.startDate || '',
      endDate: nextDetail.endDate || '',
      notes: nextDetail.notes || '',
    });
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === nextDetail.id
          ? {
              ...ev,
              name: nextDetail.name,
              location: nextDetail.location,
              startDate: nextDetail.startDate,
              endDate: nextDetail.endDate,
              notes: nextDetail.notes,
              status: nextDetail.status,
              companyActive: nextDetail.companyActive,
              productCount: nextDetail.summary.productCount,
              totalInitialQuantity: nextDetail.summary.totalInitialQuantity,
              totalCurrentStock: nextDetail.summary.totalCurrentStock,
              totalSoldQuantity: nextDetail.summary.totalSoldQuantity,
              totalDonatedQuantity: nextDetail.summary.totalDonatedQuantity,
              totalSalesRevenue: nextDetail.summary.totalSalesRevenue,
              finishedAt: nextDetail.finishedAt,
              updatedAt: nextDetail.updatedAt,
            }
          : ev
      )
    );
    saveEventPrices(
      nextDetail.companyId,
      nextDetail.products.map((p) => ({
        skuId: p.skuId,
        skuCode: p.skuCode,
        title: p.title,
        catalogPrice: p.coverPrice,
        eventPrice: p.eventPrice,
      }))
    ).catch(() => {});
  }, []);

  const openEventWorkspace = async (eventId: string, preferredTab?: WorkspaceTab) => {
    setErrorBanner(null);
    setSuccessBanner(null);
    setIsLoadingDetail(true);
    try {
      const loaded = await fairEventsApi.getEventDetail(eventId);
      applyDetailUpdate(loaded);
      setWorkspaceTab(preferredTab ?? defaultTabForStatus(loaded.status));
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Não foi possível abrir os dados do evento.'));
    } finally {
      setIsLoadingDetail(false);
    }
  };

  // Load origin stock when create modal opens or origin changes
  useEffect(() => {
    if (!isCreateOpen || !createForm.originCompanyId) {
      setOriginStockMap({});
      return;
    }
    let active = true;
    setOriginStockQuery('loading');
    stockApi
      .getCompanyAvailableStock(createForm.originCompanyId)
      .then((map) => {
        if (!active) return;
        setOriginStockMap(enrichStockMapWithBundles(map, products));
        setOriginStockQuery('ok');
        setCreateQtyError(null);
      })
      .catch(() => {
        if (!active) return;
        setOriginStockMap({});
        setOriginStockQuery('failed');
      });
    return () => {
      active = false;
    };
  }, [isCreateOpen, createForm.originCompanyId, products, originStockAttempt]);

  const handleOpenCreateModal = () => {
    setErrorBanner(null);
    setCreateModalError(null);
    setCreateQtyError(null);
    setCreateItemErrors({});
    setCodeManuallyEdited(false);
    const firstOrigin = mainStockCompanies[0]?.id || '';
    const firstSku = skuCatalog[0];
    setCreateForm({
      name: '',
      code: 'EVT-',
      location: '',
      startDate: '',
      endDate: '',
      notes: '',
      originCompanyId: firstOrigin,
      items: [],
    });
    setCreateSkuId(firstSku?.id || '');
    setCreateSkuPrice(firstSku?.price || 0);
    setCreateSkuQty(1);
    setIsCreateOpen(true);
  };

  const handleAddInitialItem = () => {
    if (!createSkuId || createSkuQty < 1) return;
    const sku = skuCatalog.find((s) => s.id === createSkuId);
    if (!sku) return;
    const blocked = stockQueryBlock(originStockQuery);
    if (blocked) {
      setCreateQtyError(blocked);
      return;
    }
    const avail = originStockMap[sku.id] ?? 0;
    const already = createForm.items.find((i) => i.skuId === sku.id)?.quantity ?? 0;
    if (avail <= 0) {
      setCreateQtyError('Sem estoque disponível na unidade de origem (0 un).');
      return;
    }
    if (already + createSkuQty > avail) {
      const rem = Math.max(0, avail - already);
      setCreateQtyError(
        rem === 0
          ? `Todo o saldo disponível deste SKU já foi incluído (${avail} un).`
          : `Máximo adicional disponível: ${rem} un (saldo: ${avail} un).`
      );
      return;
    }
    setCreateQtyError(null);
    setCreateForm((prev) => {
      const exists = prev.items.find((i) => i.skuId === sku.id);
      if (exists) {
        return {
          ...prev,
          items: prev.items.map((i) =>
            i.skuId === sku.id
              ? { ...i, quantity: i.quantity + createSkuQty, eventPrice: createSkuPrice }
              : i
          ),
        };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            skuId: sku.id,
            skuCode: sku.skuCode,
            title: sku.title,
            quantity: createSkuQty,
            coverPrice: sku.price,
            eventPrice: createSkuPrice,
          },
        ],
      };
    });
    setCreateSkuQty(1);
  };

  const handleSubmitCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateModalError(null);
    setCreateItemErrors({});

    const trimmedCode = createForm.code.trim().toUpperCase();
    if (!/^[A-Za-z0-9_-]+$/.test(trimmedCode)) {
      setCreateModalError('Código do estoque deve conter apenas letras, números, "-" ou "_".');
      return;
    }

    setIsCreating(true);
    try {
      if (createForm.items.length > 0 && createForm.originCompanyId) {
        const fresh = await stockApi
          .getCompanyAvailableStock(createForm.originCompanyId)
          .then((map) => enrichStockMapWithBundles(map, products))
          .catch(() => null);
        if (fresh) {
          setOriginStockMap(fresh);
          setOriginStockQuery('ok');
        }
        const errs: Record<string, string> = {};
        // Sem o saldo, quem valida é a API ao criar o evento
        for (const item of fresh ? createForm.items : []) {
          const av = fresh?.[item.skuId] ?? 0;
          if (item.quantity > av) {
            errs[item.skuId] =
              av <= 0
                ? 'Sem estoque disponível (0 un).'
                : `Disponível: ${av} un (solicitado: ${item.quantity} un).`;
          }
        }
        if (Object.keys(errs).length > 0) {
          setCreateItemErrors(errs);
          setCreateModalError('Corrija as quantidades destacadas antes de criar o evento.');
          return;
        }
      }

      const createdDetail = await fairEventsApi.createEvent({
        code: trimmedCode,
        name: createForm.name.trim(),
        location: createForm.location.trim() || undefined,
        startDate: createForm.startDate || undefined,
        endDate: createForm.endDate || undefined,
        notes: createForm.notes.trim() || undefined,
        originCompanyId: createForm.originCompanyId || undefined,
        items: createForm.items.map((i) => ({
          skuId: i.skuId,
          quantity: i.quantity,
          eventPrice: i.eventPrice,
        })),
      });

      setIsCreateOpen(false);
      await loadBaseData();
      applyDetailUpdate(createdDetail);
      setWorkspaceTab('products');
      setSuccessBanner(
        `Evento "${createdDetail.name}" criado em Preparação (${createdDetail.companyCode}).`
      );
      window.dispatchEvent(new Event('companies-updated'));
    } catch (err) {
      setCreateModalError(extractErrorMessage(err, 'Erro ao criar evento.'));
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setIsSavingInfo(true);
    setErrorBanner(null);
    try {
      const next = await fairEventsApi.updateEvent(detail.id, {
        name: infoForm.name.trim(),
        location: infoForm.location.trim() || undefined,
        startDate: infoForm.startDate || undefined,
        endDate: infoForm.endDate || undefined,
        notes: infoForm.notes.trim() || undefined,
      });
      applyDetailUpdate(next);
      setSuccessBanner('Dados cadastrais do evento atualizados.');
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Erro ao atualizar dados do evento.'));
    } finally {
      setIsSavingInfo(false);
    }
  };

  const handleChangeStatus = async (nextStatus: FairEventStatus) => {
    if (!detail) return;
    setIsUpdatingStatus(true);
    setErrorBanner(null);
    try {
      const next = await fairEventsApi.updateStatus(detail.id, nextStatus);
      applyDetailUpdate(next);
      setWorkspaceTab(defaultTabForStatus(next.status));
      setSuccessBanner(`Evento alterado para "${STATUS_META[next.status].label}".`);
    } catch (err) {
      setErrorBanner(extractErrorMessage(err, 'Erro ao alterar status do evento.'));
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const stageCounts = useMemo(() => {
    const counts: Record<StageFilter, number> = {
      ALL: events.length,
      PREPARACAO: 0,
      ATIVO: 0,
      FECHAMENTO: 0,
      FINALIZADO: 0,
    };
    events.forEach((e) => {
      counts[e.status] = (counts[e.status] || 0) + 1;
    });
    return counts;
  }, [events]);

  const filteredEvents = useMemo(
    () => (stageFilter === 'ALL' ? events : events.filter((e) => e.status === stageFilter)),
    [events, stageFilter]
  );

  // =========================================================================
  // VIEW 1: LISTA DE EVENTOS
  // =========================================================================
  if (!detail) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <CalendarCheck className="w-6 h-6 text-primary" />
              Feiras, Stands & Eventos
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Ciclo completo em 4 estágios: Preparação, Ativo, Fechamento e Finalizado com relatório impresso.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadBaseData} disabled={isLoadingBase}>
              <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoadingBase ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
            <Button size="sm" onClick={handleOpenCreateModal}>
              <Plus className="w-4 h-4 mr-1.5" />
              Novo Evento / Feira
            </Button>
          </div>
        </div>

        {errorBanner && (
          <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button onClick={() => setErrorBanner(null)} className="text-xs underline">
              Fechar
            </button>
          </div>
        )}

        {successBanner && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successBanner}</span>
            </div>
            <button onClick={() => setSuccessBanner(null)} className="text-xs underline">
              Fechar
            </button>
          </div>
        )}

        {/* Stage Filter Pills */}
        <div className="flex flex-wrap gap-2">
          {(['ALL', ...STAGE_ORDER] as StageFilter[]).map((key) => {
            const label = key === 'ALL' ? 'Todos' : STATUS_META[key].label;
            const active = stageFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStageFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                {eventsFailed ? label : `${label} (${stageCounts[key]})`}
              </button>
            );
          })}
        </div>

        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="p-3.5">Evento / Código</th>
                    <th className="p-3.5">Período</th>
                    <th className="p-3.5">Local</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Produtos</th>
                    <th className="p-3.5 text-right">Est. Inicial / Atual</th>
                    <th className="p-3.5 text-right">Vendas</th>
                    <th className="p-3.5 text-right">Receita</th>
                    <th className="p-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {isLoadingBase || isLoadingDetail ? (
                    <TableRowsSkeleton rows={5} columns={9} />
                  ) : filteredEvents.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-10 text-center text-muted-foreground">
                        {eventsFailed
                          ? 'A lista de eventos não foi carregada. Atualize a página para tentar de novo.'
                          : 'Nenhum evento encontrado nesta categoria.'}
                      </td>
                    </tr>
                  ) : (
                    filteredEvents.map((ev) => {
                      const meta = STATUS_META[ev.status];
                      return (
                        <tr key={ev.id} className="hover:bg-muted/30">
                          <td className="p-3.5">
                            <div className="font-semibold text-foreground text-sm">{ev.name}</div>
                            <div className="font-mono text-[11px] text-primary">{ev.companyCode}</div>
                          </td>
                          <td className="p-3.5 text-muted-foreground whitespace-nowrap">
                            {formatPeriod(ev.startDate, ev.endDate)}
                          </td>
                          <td className="p-3.5 text-muted-foreground">
                            {ev.location || '-'}
                          </td>
                          <td className="p-3.5">
                            <Badge variant="outline" className={`text-[11px] ${meta.badgeClass}`}>
                              {meta.label}
                            </Badge>
                          </td>
                          <td className="p-3.5 text-right">{ev.productCount}</td>
                          <td className="p-3.5 text-right">
                            <span className="text-muted-foreground">{ev.totalInitialQuantity}</span> /{' '}
                            <span className="font-bold text-foreground">{ev.totalCurrentStock}</span>
                          </td>
                          <td className="p-3.5 text-right font-semibold">{ev.totalSoldQuantity} un</td>
                          <td className="p-3.5 text-right font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrencyBRL(ev.totalSalesRevenue)}
                          </td>
                          <td className="p-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                className="h-8 text-xs"
                                onClick={() => openEventWorkspace(ev.id)}
                              >
                                Gerenciar
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs"
                                title="Imprimir Relatório"
                                onClick={async () => {
                                  try {
                                    const d = await fairEventsApi.getEventDetail(ev.id);
                                    openPrintableFairEventReport(d);
                                  } catch (err) {
                                    setErrorBanner(
                                      extractErrorMessage(err, 'Erro ao carregar relatório.')
                                    );
                                  }
                                }}
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Modal: Novo Evento / Feira */}
        {isCreateOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-card border border-border w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="flex items-center justify-between p-5 border-b border-border">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <CalendarCheck className="w-5 h-5 text-primary" />
                  Criar Novo Evento / Feira (Preparação)
                </h2>
                <button
                  onClick={() => setIsCreateOpen(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={handleSubmitCreateEvent}
                className="overflow-y-auto overflow-x-hidden p-6 space-y-4 flex-1"
              >
                {createModalError && (
                  <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{createModalError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-xs">Nome do Evento / Feira *</Label>
                    <Input
                      value={createForm.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCreateForm((prev) => ({
                          ...prev,
                          name: val,
                          code: codeManuallyEdited ? prev.code : buildEventCodeFromName(val),
                        }));
                      }}
                      placeholder="Ex: 28ª Festa do Livro da USP"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Código do Estoque *</Label>
                    <Input
                      value={createForm.code}
                      onChange={(e) => {
                        setCodeManuallyEdited(true);
                        setCreateForm((prev) => ({
                          ...prev,
                          code: e.target.value.toUpperCase(),
                        }));
                      }}
                      pattern="^[A-Za-z0-9_-]+$"
                      maxLength={32}
                      className="font-mono text-xs"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Local / Stand</Label>
                    <Input
                      value={createForm.location}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, location: e.target.value })
                      }
                      placeholder="Ex: Pavilhão C - Stand 14"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data Início</Label>
                    <Input
                      type="date"
                      value={createForm.startDate}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, startDate: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data Fim</Label>
                    <Input
                      type="date"
                      value={createForm.endDate}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, endDate: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Observações</Label>
                  <Input
                    value={createForm.notes}
                    onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
                    placeholder="Notas internas, equipe ou orientações"
                  />
                </div>

                {/* Separação Inicial */}
                <div className="p-4 rounded-xl border border-dashed border-border bg-muted/20 space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-bold uppercase">
                      Separação Inicial de Estoque (Opcional)
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                      Ajuste preço do evento e quantidades disponíveis
                    </span>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Estoque Principal de Origem</Label>
                    <select
                      value={createForm.originCompanyId}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, originCompanyId: e.target.value })
                      }
                      className="flex h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-card px-3 text-xs"
                    >
                      {mainStockCompanies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  {originStockQuery === 'failed' && createForm.originCompanyId && (
                    <LoadError
                      message="Não foi possível consultar o estoque da origem."
                      onRetry={() => setOriginStockAttempt((n) => n + 1)}
                    />
                  )}

                  <div className="space-y-2 min-w-0">
                    <div className="space-y-1">
                      <Label className="text-xs">Livro / SKU</Label>
                      <select
                        value={createSkuId}
                        onChange={(e) => {
                          const next = e.target.value;
                          setCreateSkuId(next);
                          setCreateQtyError(null);
                          setCreateSkuQty(1);
                          const found = skuCatalog.find((s) => s.id === next);
                          setCreateSkuPrice(found?.price || 0);
                        }}
                        className="flex h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-card px-3 text-xs"
                      >
                        <option value="">Selecione um livro/SKU...</option>
                        {skuCatalog.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.skuCode} — {truncateText(s.title, 44)} ({formatCurrencyBRL(s.price)} • Disp: {stockQtyLabel(originStockQuery, originStockMap[s.id])})
                          </option>
                        ))}
                      </select>
                    </div>

                    {(() => {
                      const avail = createSkuId ? (originStockMap[createSkuId] ?? 0) : 0;
                      const already =
                        createForm.items.find((i) => i.skuId === createSkuId)?.quantity ?? 0;
                      const maxAdd = Math.max(0, avail - already);
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                          <div className="space-y-1">
                            <Label className="text-xs">Preço Evento</Label>
                            <CurrencyInput
                              value={createSkuPrice}
                              onValueChange={setCreateSkuPrice}
                              className="h-9 text-xs"
                            />
                            {createSkuId && (
                              <p className="text-[10px] text-muted-foreground">
                                Catálogo:{' '}
                                {formatCurrencyBRL(
                                  skuCatalog.find((s) => s.id === createSkuId)?.price || 0
                                )}
                              </p>
                            )}
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Quantidade</Label>
                            <Input
                              type="number"
                              min={maxAdd > 0 ? 1 : 0}
                              max={Math.max(1, maxAdd)}
                              disabled={originStockQuery !== 'ok'}
                              value={createSkuQty}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => {
                                const raw = parseInt(e.target.value, 10);
                                if (!Number.isNaN(raw) && raw > maxAdd) {
                                  setCreateSkuQty(Math.max(1, maxAdd));
                                  setCreateQtyError(
                                    maxAdd === 0
                                      ? 'Sem estoque disponível.'
                                      : `Limitado ao disponível (${maxAdd} un).`
                                  );
                                  return;
                                }
                                setCreateQtyError(null);
                                setCreateSkuQty(Math.max(1, raw || 1));
                              }}
                              className={`h-9 text-xs ${createQtyError ? 'border-destructive' : ''}`}
                            />
                            {createSkuId && (
                              <p
                                className={`text-[10px] ${
                                  originStockQuery === 'ok' && avail === 0
                                    ? 'text-destructive font-medium'
                                    : 'text-muted-foreground'
                                }`}
                              >
                                {originStockQuery === 'ok' && avail === 0
                                  ? 'Sem estoque disponível'
                                  : `Disponível: ${stockQtyLabel(originStockQuery, maxAdd)}`}
                              </p>
                            )}
                            {createQtyError && (
                              <p className="text-[10px] text-destructive">{createQtyError}</p>
                            )}
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs text-transparent hidden sm:block">.</Label>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="w-full h-9"
                              onClick={handleAddInitialItem}
                            >
                              <Plus className="w-3.5 h-3.5 mr-1" />
                              Incluir
                            </Button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {createForm.items.length > 0 && (
                    <div className="border border-border rounded-lg overflow-x-auto bg-card">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-muted text-muted-foreground">
                          <tr>
                            <th className="p-2">Produto</th>
                            <th className="p-2 text-right">Preço Evento</th>
                            <th className="p-2 text-right">Qtd</th>
                            <th className="p-2 w-8"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {createForm.items.map((item) => {
                            const av = originStockMap[item.skuId] ?? 0;
                            const err = createItemErrors[item.skuId];
                            return (
                              <tr key={item.skuId}>
                                <td className="p-2 break-words">
                                  <span className="font-mono font-semibold text-primary">
                                    {item.skuCode}
                                  </span>
                                  <div>{item.title}</div>
                                  <div className="text-[10px] text-muted-foreground">
                                    Preço de Capa: {formatCurrencyBRL(item.coverPrice)}
                                  </div>
                                </td>
                                <td className="p-2 text-right">
                                  <CurrencyInput
                                    value={item.eventPrice}
                                    onValueChange={(val) =>
                                      setCreateForm((prev) => ({
                                        ...prev,
                                        items: prev.items.map((i) =>
                                          i.skuId === item.skuId ? { ...i, eventPrice: val } : i
                                        ),
                                      }))
                                    }
                                    className="w-28 ml-auto h-8 text-right text-xs"
                                  />
                                </td>
                                <td className="p-2 text-right">
                                  <Input
                                    type="number"
                                    min={1}
                                    max={Math.max(1, av)}
                                    disabled={originStockQuery !== 'ok'}
                                    value={item.quantity}
                                    onFocus={(e) => e.currentTarget.select()}
                                    onChange={(e) => {
                                      const raw = parseInt(e.target.value, 10);
                                      if (!Number.isNaN(raw) && raw > av) {
                                        setCreateItemErrors((prev) => ({
                                          ...prev,
                                          [item.skuId]: `Máximo: ${av} un`,
                                        }));
                                        setCreateForm((prev) => ({
                                          ...prev,
                                          items: prev.items.map((i) =>
                                            i.skuId === item.skuId
                                              ? { ...i, quantity: Math.max(1, av) }
                                              : i
                                          ),
                                        }));
                                        return;
                                      }
                                      setCreateItemErrors((prev) => {
                                        const n = { ...prev };
                                        delete n[item.skuId];
                                        return n;
                                      });
                                      setCreateForm((prev) => ({
                                        ...prev,
                                        items: prev.items.map((i) =>
                                          i.skuId === item.skuId
                                            ? { ...i, quantity: Math.max(1, raw || 1) }
                                            : i
                                        ),
                                      }));
                                    }}
                                    className={`w-20 ml-auto h-8 text-right text-xs ${
                                      err ? 'border-destructive' : ''
                                    }`}
                                  />
                                  <div className="text-[10px] text-muted-foreground">Disp: {stockQtyLabel(originStockQuery, av)}</div>
                                  {err && <div className="text-[10px] text-destructive">{err}</div>}
                                </td>
                                <td className="p-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCreateForm((prev) => ({
                                        ...prev,
                                        items: prev.items.filter((i) => i.skuId !== item.skuId),
                                      }))
                                    }
                                    className="text-destructive"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-border">
                  <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" isLoading={isCreating}>
                    Criar Evento e Estoque
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: WORKSPACE DO EVENTO (4 ESTÁGIOS + 5 ABAS)
  // =========================================================================
  const statusMeta = STATUS_META[detail.status];
  const isFinalized = detail.status === 'FINALIZADO';

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDetail(null);
              loadBaseData();
            }}
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Eventos
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-foreground">{detail.name}</h1>
              <Badge variant="outline" className="font-mono text-xs">
                {detail.companyCode}
              </Badge>
              <Badge variant="outline" className={`text-xs ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-3">
              {detail.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {detail.location}
                </span>
              )}
              <span>{formatPeriod(detail.startDate, detail.endDate)}</span>
              {detail.originCompanyName && (
                <span>Origem: {detail.originCompanyName}</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isFinalized && (
            <Link
              href={`/pdv?companyId=${detail.companyId}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-card hover:bg-muted text-xs font-medium"
            >
              <ExternalLink className="w-3.5 h-3.5 text-primary" />
              Abrir no PDV
            </Link>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => exportFairEventCsv(detail)}
          >
            <Download className="w-4 h-4 mr-1.5" />
            Exportar CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openPrintableFairEventReport(detail)}
          >
            <Printer className="w-4 h-4 mr-1.5" />
            Imprimir Relatório
          </Button>
        </div>
      </div>

      {/* 4-Stage Stepper & Stage Controls */}
      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {STAGE_ORDER.map((stage, idx) => {
              const meta = STATUS_META[stage];
              const isCurrent = detail.status === stage;
              const isDone = statusMeta.stepIndex > idx;
              return (
                <React.Fragment key={stage}>
                  <div
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                      isCurrent
                        ? 'bg-primary text-primary-foreground border-primary'
                        : isDone
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-muted/40 text-muted-foreground border-border'
                    }`}
                  >
                    <span>{idx + 1}.</span>
                    <span>{meta.label}</span>
                  </div>
                  {idx < STAGE_ORDER.length - 1 && (
                    <span className="text-muted-foreground text-xs">→</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {detail.status === 'PREPARACAO' && (
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                isLoading={isUpdatingStatus}
                onClick={() => handleChangeStatus('ATIVO')}
              >
                <Play className="w-4 h-4 mr-1.5" />
                Iniciar Evento (Ativo)
              </Button>
            )}
            {detail.status === 'ATIVO' && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={isUpdatingStatus}
                  onClick={() => handleChangeStatus('PREPARACAO')}
                >
                  Voltar p/ Preparação
                </Button>
                <Button
                  size="sm"
                  isLoading={isUpdatingStatus}
                  onClick={() => handleChangeStatus('FECHAMENTO')}
                >
                  <ClipboardCheck className="w-4 h-4 mr-1.5" />
                  Iniciar Fechamento
                </Button>
              </>
            )}
            {detail.status === 'FECHAMENTO' && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={isUpdatingStatus}
                  onClick={() => handleChangeStatus('ATIVO')}
                >
                  Reabrir p/ Ativo
                </Button>
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => setWorkspaceTab('closing')}
                >
                  <Flag className="w-4 h-4 mr-1.5" />
                  Conferir & Finalizar
                </Button>
              </>
            )}
            {isFinalized && (
              <Badge variant="outline" className="py-1.5 px-3 text-xs gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                Relatório Estático (Finalizado)
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {errorBanner && (
        <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} className="text-xs underline">
            Fechar
          </button>
        </div>
      )}

      {successBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button onClick={() => setSuccessBanner(null)} className="text-xs underline">
            Fechar
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] text-muted-foreground block">Estoque Inicial</span>
            <span className="text-xl font-bold">{detail.summary.totalInitialQuantity} un</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] text-muted-foreground block">
              {isFinalized ? 'Devolvido à Matriz' : 'Estoque Atual'}
            </span>
            <span className="text-xl font-bold text-primary">
              {isFinalized
                ? detail.summary.totalReturnedQuantity
                : detail.summary.totalCurrentStock}{' '}
              un
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] text-muted-foreground block">Vendas Realizadas</span>
            <span className="text-xl font-bold text-emerald-600">
              {detail.summary.totalSoldQuantity} un
            </span>
            <span className="text-[10px] text-muted-foreground block">
              {detail.summary.totalSalesCount} pedido(s)
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] text-muted-foreground block">Doações / Extravios</span>
            <span className="text-xl font-bold">
              {detail.summary.totalDonatedQuantity} / {detail.summary.totalDeviationQuantity}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-[11px] text-muted-foreground block">Receita / Saldo</span>
            <span className="text-lg font-bold text-foreground block">
              {formatCurrencyBRL(detail.summary.totalSalesRevenue)}
            </span>
            <span
              className={`text-[11px] font-semibold ${
                detail.summary.netBalance >= 0 ? 'text-blue-600' : 'text-destructive'
              }`}
            >
              Saldo: {formatCurrencyBRL(detail.summary.netBalance)}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Inline Event Info Card */}
      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-sm">Dados do Evento</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-2">
          <form onSubmit={handleSaveInfo} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2 space-y-1">
              <Label className="text-xs">Nome</Label>
              <Input
                value={infoForm.name}
                disabled={isFinalized}
                onChange={(e) => setInfoForm({ ...infoForm, name: e.target.value })}
                className="h-9 text-xs"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Local</Label>
              <Input
                value={infoForm.location}
                disabled={isFinalized}
                onChange={(e) => setInfoForm({ ...infoForm, location: e.target.value })}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Início</Label>
              <Input
                type="date"
                value={infoForm.startDate}
                disabled={isFinalized}
                onChange={(e) => setInfoForm({ ...infoForm, startDate: e.target.value })}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Fim</Label>
              <Input
                type="date"
                value={infoForm.endDate}
                disabled={isFinalized}
                onChange={(e) => setInfoForm({ ...infoForm, endDate: e.target.value })}
                className="h-9 text-xs"
              />
            </div>
            {!isFinalized && (
              <Button type="submit" size="sm" className="h-9" isLoading={isSavingInfo}>
                <Save className="w-3.5 h-3.5 mr-1.5" />
                Salvar Dados
              </Button>
            )}
            <div className="sm:col-span-2 lg:col-span-6 space-y-1">
              <Label className="text-xs">Observações (aparecem no relatório impresso)</Label>
              <Input
                value={infoForm.notes}
                disabled={isFinalized}
                onChange={(e) => setInfoForm({ ...infoForm, notes: e.target.value })}
                className="h-9 text-xs"
              />
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setWorkspaceTab('products')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition ${
            workspaceTab === 'products'
              ? 'bg-primary text-primary-foreground'
              : 'bg-card border border-border text-muted-foreground hover:text-foreground'
          }`}
        >
          <Package className="w-4 h-4" />
          Produtos & Estoque ({detail.products.length})
        </button>
        <button
          type="button"
          onClick={() => setWorkspaceTab('sales')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition ${
            workspaceTab === 'sales'
              ? 'bg-primary text-primary-foreground'
              : 'bg-card border border-border text-muted-foreground hover:text-foreground'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          Vendas & Pedidos ({detail.summary.totalSalesCount})
        </button>
        <button
          type="button"
          onClick={() => setWorkspaceTab('days')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition ${
            workspaceTab === 'days'
              ? 'bg-primary text-primary-foreground'
              : 'bg-card border border-border text-muted-foreground hover:text-foreground'
          }`}
        >
          <CalendarCheck className="w-4 h-4" />
          Conferência Diária
        </button>
        <button
          type="button"
          onClick={() => setWorkspaceTab('closing')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition ${
            workspaceTab === 'closing'
              ? 'bg-primary text-primary-foreground'
              : 'bg-card border border-border text-muted-foreground hover:text-foreground'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Fechamento & Conferência
        </button>
        <button
          type="button"
          onClick={() => setWorkspaceTab('report')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition ${
            workspaceTab === 'report'
              ? 'bg-primary text-primary-foreground'
              : 'bg-card border border-border text-muted-foreground hover:text-foreground'
          }`}
        >
          <FileText className="w-4 h-4" />
          Relatório & Impressão
        </button>
      </div>

      {workspaceTab === 'products' && (
        <EventProductsTab
          detail={detail}
          skuCatalog={skuCatalog}
          mainStockCompanies={mainStockCompanies}
          onUpdated={applyDetailUpdate}
          onError={(m) => {
            setSuccessBanner(null);
            setErrorBanner(m);
          }}
          onSuccess={(m) => {
            setErrorBanner(null);
            setSuccessBanner(m);
          }}
        />
      )}

      {workspaceTab === 'sales' && (
        <EventSalesTab
          detail={detail}
          onUpdated={applyDetailUpdate}
          onError={(m) => {
            setSuccessBanner(null);
            setErrorBanner(m);
          }}
          onSuccess={(m) => {
            setErrorBanner(null);
            setSuccessBanner(m);
          }}
        />
      )}

      {workspaceTab === 'days' && (
        <EventDaysTab
          detail={detail}
          onError={(m) => {
            setSuccessBanner(null);
            setErrorBanner(m);
          }}
          onSuccess={(m) => {
            setErrorBanner(null);
            setSuccessBanner(m);
          }}
        />
      )}

      {workspaceTab === 'closing' && (
        <EventClosingTab
          detail={detail}
          mainStockCompanies={mainStockCompanies}
          onOpenDays={() => setWorkspaceTab('days')}
          onUpdated={applyDetailUpdate}
          onError={(m) => {
            setSuccessBanner(null);
            setErrorBanner(m);
          }}
          onSuccess={(m) => {
            setErrorBanner(null);
            setSuccessBanner(m);
          }}
        />
      )}

      {workspaceTab === 'report' && <EventReportTab detail={detail} />}
    </div>
  );
}
