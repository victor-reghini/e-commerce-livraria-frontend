'use client';

import React, { useMemo, useRef, useState } from 'react';
import { fairEventsApi } from '@/lib/api/events';
import { stockApi } from '@/lib/api/stock';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import type { EventProduct, FairEventDetail } from '@/types/events';
import type { Company } from '@/types/stock';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LoadError } from '@/components/ui/load-error';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { stockQtyLabel, stockQueryBlock, type QueryState } from '@/lib/utils/loadFailures';
import {
  Plus,
  Edit2,
  Trash2,
  AlertTriangle,
  ArrowUpDown,
  Search,
  PackagePlus,
  X,
  AlertCircle,
} from 'lucide-react';

export interface SkuCatalogEntry {
  id: string;
  skuCode: string;
  title: string;
  price: number;
}

interface EventProductsTabProps {
  detail: FairEventDetail;
  skuCatalog: SkuCatalogEntry[];
  mainStockCompanies: Company[];
  onUpdated: (nextDetail: FairEventDetail) => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

type SortKey =
  | 'title'
  | 'initialQuantity'
  | 'currentStock'
  | 'coverPrice'
  | 'eventPrice'
  | 'soldQuantity'
  | 'deviationQuantity'
  | 'donatedQuantity'
  | 'salesTotalAmount';

function extractErr(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const r = (err as { response?: { data?: { message?: string } } }).response;
    if (r?.data?.message) return r.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function EventProductsTab({
  detail,
  skuCatalog,
  mainStockCompanies,
  onUpdated,
  onError,
  onSuccess,
}: EventProductsTabProps) {
  const isFinalized = detail.status === 'FINALIZADO';
  const canModifyCatalog = detail.status === 'PREPARACAO' || detail.status === 'ATIVO';

  const [searchTerm, setSearchTerm] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('title');
  const [sortAsc, setSortAsc] = useState(true);

  // Add Products Modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [originId, setOriginId] = useState(
    detail.originCompanyId || mainStockCompanies[0]?.id || ''
  );
  const [originStockMap, setOriginStockMap] = useState<Record<string, number>>({});
  const [originStockQuery, setOriginStockQuery] = useState<QueryState>('loading');
  const originStockSeq = useRef(0);
  const [selectedSkuId, setSelectedSkuId] = useState('');
  const [addPrice, setAddPrice] = useState(0);
  const [addQty, setAddQty] = useState(1);
  const [addQtyError, setAddQtyError] = useState<string | null>(null);
  const [skuFilterText, setSkuFilterText] = useState('');
  const [stagedItems, setStagedItems] = useState<
    Array<{ skuId: string; skuCode: string; title: string; quantity: number; eventPrice: number; coverPrice: number }>
  >([]);
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Edit Product Modal
  const [editingProduct, setEditingProduct] = useState<EventProduct | null>(null);
  const [editPrice, setEditPrice] = useState(0);
  const [editStockDelta, setEditStockDelta] = useState(0);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Deviation Modal
  const [isDeviationOpen, setIsDeviationOpen] = useState(false);
  const [devSkuId, setDevSkuId] = useState('');
  const [devQty, setDevQty] = useState(1);
  const [devDesc, setDevDesc] = useState('');
  const [isSubmittingDev, setIsSubmittingDev] = useState(false);
  const [devError, setDevError] = useState<string | null>(null);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'title');
    }
  };

  const filteredSortedProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = detail.products.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.skuCode.toLowerCase().includes(q) ||
        (p.isbn || '').toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'title') {
        cmp = a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
      } else {
        const av = sortKey === 'currentStock' && isFinalized ? a.returnedQuantity : a[sortKey];
        const bv = sortKey === 'currentStock' && isFinalized ? b.returnedQuantity : b[sortKey];
        cmp = Number(av) - Number(bv);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [detail.products, searchTerm, sortKey, sortAsc, isFinalized]);

  const {
    page: productsPage,
    setPage: setProductsPage,
    pageSize: productsPageSize,
    setPageSize: setProductsPageSize,
    totalItems: productsTotalItems,
    totalPages: productsTotalPages,
    paginatedItems: paginatedProducts,
  } = usePagination(filteredSortedProducts, 20);

  const filteredCatalog = useMemo(() => {
    const q = skuFilterText.trim().toLowerCase();
    return skuCatalog.filter(
      (s) => !q || s.title.toLowerCase().includes(q) || s.skuCode.toLowerCase().includes(q)
    );
  }, [skuCatalog, skuFilterText]);

  const loadOriginStock = async (compId: string) => {
    if (!compId) return;
    const seq = ++originStockSeq.current;
    setOriginStockQuery('loading');
    const map = await stockApi.getCompanyAvailableStock(compId).catch(() => null);
    if (seq !== originStockSeq.current) return; // resposta de uma origem que já mudou
    setOriginStockMap(map ?? {});
    setOriginStockQuery(map ? 'ok' : 'failed');
    setAddQtyError(null);
  };

  const handleOpenAddModal = async () => {
    const defaultOrigin = detail.originCompanyId || mainStockCompanies[0]?.id || '';
    setOriginId(defaultOrigin);
    setStagedItems([]);
    setModalError(null);
    setAddQtyError(null);
    setSkuFilterText('');
    const first = skuCatalog[0];
    setSelectedSkuId(first?.id || '');
    setAddPrice(first?.price || 0);
    setAddQty(1);
    setIsAddOpen(true);
    await loadOriginStock(defaultOrigin);
  };

  const handleStageItem = () => {
    if (!selectedSkuId || addQty < 1) return;
    const sku = skuCatalog.find((s) => s.id === selectedSkuId);
    if (!sku) return;
    const blocked = stockQueryBlock(originStockQuery);
    if (blocked) {
      setAddQtyError(blocked);
      return;
    }
    const avail = originStockMap[sku.id] ?? 0;
    const already = stagedItems.find((i) => i.skuId === sku.id)?.quantity ?? 0;
    if (avail <= 0) {
      setAddQtyError('Sem estoque disponível na unidade de origem (0 un).');
      return;
    }
    if (already + addQty > avail) {
      setAddQtyError(`Máximo disponível: ${Math.max(0, avail - already)} un (saldo: ${avail} un).`);
      return;
    }
    setAddQtyError(null);
    setStagedItems((prev) => {
      const existing = prev.find((i) => i.skuId === sku.id);
      if (existing) {
        return prev.map((i) =>
          i.skuId === sku.id
            ? { ...i, quantity: i.quantity + addQty, eventPrice: addPrice }
            : i
        );
      }
      return [
        ...prev,
        {
          skuId: sku.id,
          skuCode: sku.skuCode,
          title: sku.title,
          quantity: addQty,
          eventPrice: addPrice,
          coverPrice: sku.price,
        },
      ];
    });
    setAddQty(1);
  };

  const handleSubmitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (stagedItems.length === 0) {
      setModalError('Inclua ao menos um produto antes de confirmar.');
      return;
    }
    setIsSubmittingAdd(true);
    try {
      const updated = await fairEventsApi.addProducts(
        detail.id,
        stagedItems.map((i) => ({
          skuId: i.skuId,
          quantity: i.quantity,
          eventPrice: i.eventPrice,
        })),
        originId || undefined
      );
      onUpdated(updated);
      setIsAddOpen(false);
      onSuccess(`${stagedItems.length} item(ns) adicionados/repostos no estoque do evento.`);
    } catch (err) {
      setModalError(extractErr(err, 'Erro ao adicionar produtos ao evento.'));
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  const handleOpenEditProduct = async (product: EventProduct) => {
    setEditingProduct(product);
    setEditPrice(product.eventPrice);
    setEditStockDelta(0);
    setEditError(null);
    if (detail.originCompanyId) {
      await loadOriginStock(detail.originCompanyId);
    }
  };

  const handleSubmitEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setEditError(null);

    const originAvail =
      originStockMap[editingProduct.skuId] ?? editingProduct.originAvailableStock ?? 0;
    if (editStockDelta > originAvail) {
      setEditError(
        `Saldo insuficiente na origem para adicionar ${editStockDelta} un (disponível: ${originAvail} un).`
      );
      return;
    }
    if (editStockDelta < 0 && Math.abs(editStockDelta) > editingProduct.currentStock) {
      setEditError(
        `Saldo insuficiente no evento para devolver ${Math.abs(editStockDelta)} un (atual: ${editingProduct.currentStock} un).`
      );
      return;
    }

    setIsSubmittingEdit(true);
    try {
      const updated = await fairEventsApi.updateProduct(detail.id, editingProduct.skuId, {
        eventPrice: editPrice,
        stockDelta: editStockDelta !== 0 ? editStockDelta : undefined,
        originCompanyId: detail.originCompanyId || undefined,
      });
      onUpdated(updated);
      setEditingProduct(null);
      onSuccess(`Produto "${editingProduct.title}" atualizado no evento.`);
    } catch (err) {
      setEditError(extractErr(err, 'Erro ao atualizar produto no evento.'));
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleRemoveProduct = async (product: EventProduct) => {
    if (
      !confirm(
        `Remover "${product.title}" do evento e retornar ${product.currentStock} un ao estoque principal?`
      )
    ) {
      return;
    }
    try {
      const updated = await fairEventsApi.removeProduct(detail.id, product.skuId);
      onUpdated(updated);
      onSuccess(`Produto "${product.title}" removido e saldo estornado.`);
    } catch (err) {
      onError(extractErr(err, 'Erro ao remover produto do evento.'));
    }
  };

  const handleOpenDeviationModal = () => {
    const first = detail.products.find((p) => p.currentStock > 0) || detail.products[0];
    setDevSkuId(first?.skuId || '');
    setDevQty(1);
    setDevDesc('');
    setDevError(null);
    setIsDeviationOpen(true);
  };

  const handleSubmitDeviation = async (e: React.FormEvent) => {
    e.preventDefault();
    setDevError(null);
    const target = detail.products.find((p) => p.skuId === devSkuId);
    if (!target) {
      setDevError('Selecione um produto.');
      return;
    }
    if (devQty > target.currentStock) {
      setDevError(
        `Quantidade superior ao estoque atual do evento (${target.currentStock} un).`
      );
      return;
    }
    setIsSubmittingDev(true);
    try {
      const updated = await fairEventsApi.addDeviation(detail.id, {
        skuId: devSkuId,
        quantity: devQty,
        description: devDesc.trim() || 'Extravio / avaria durante evento',
      });
      onUpdated(updated);
      setIsDeviationOpen(false);
      onSuccess(`Extravio de ${devQty} un registrado para ${target.skuCode}.`);
    } catch (err) {
      setDevError(extractErr(err, 'Erro ao registrar extravio.'));
    } finally {
      setIsSubmittingDev(false);
    }
  };

  const selectedOriginAvail = selectedSkuId ? (originStockMap[selectedSkuId] ?? 0) : 0;
  const stagedAlready = stagedItems.find((i) => i.skuId === selectedSkuId)?.quantity ?? 0;
  const maxStageAddable = Math.max(0, selectedOriginAvail - stagedAlready);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="p-5 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base">Produtos do Evento</CardTitle>
            <CardDescription className="text-xs">
              Estoque separado, preços exclusivos do evento (R$ 0,00 = para doação), extravios e vendas.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canModifyCatalog && (
              <>
                <Button size="sm" onClick={handleOpenAddModal}>
                  <PackagePlus className="w-4 h-4 mr-1.5" />
                  Adicionar Produtos / Repor Estoque
                </Button>
                {detail.products.length > 0 && (
                  <Button size="sm" variant="outline" onClick={handleOpenDeviationModal}>
                    <AlertTriangle className="w-4 h-4 mr-1.5 text-amber-600" />
                    Registrar Extravio
                  </Button>
                )}
              </>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-5 pt-2 space-y-3">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar por título, SKU ou ISBN..."
              className="pl-9 h-9 text-xs"
            />
          </div>

          <div className="border border-border rounded-lg overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/60 text-muted-foreground border-b border-border">
                <tr>
                  {!isFinalized && <th className="p-2.5 whitespace-nowrap">Ações</th>}
                  <th
                    className="p-2.5 cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('title')}
                  >
                    <span className="inline-flex items-center gap-1">
                      Título / SKU <ArrowUpDown className="w-3 h-3" />
                    </span>
                  </th>
                  <th
                    className="p-2.5 text-right cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('initialQuantity')}
                  >
                    Est. Inicial
                  </th>
                  <th
                    className="p-2.5 text-right cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('currentStock')}
                  >
                    {isFinalized ? 'Est. Retornado' : 'Est. Atual'}
                  </th>
                  <th
                    className="p-2.5 text-right cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('coverPrice')}
                  >
                    Preço de Capa
                  </th>
                  <th
                    className="p-2.5 text-right cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('eventPrice')}
                  >
                    Preço Evento
                  </th>
                  <th
                    className="p-2.5 text-right cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('soldQuantity')}
                  >
                    Vendas
                  </th>
                  <th
                    className="p-2.5 text-right cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('deviationQuantity')}
                  >
                    Extravios
                  </th>
                  <th
                    className="p-2.5 text-right cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('donatedQuantity')}
                  >
                    Doações
                  </th>
                  <th
                    className="p-2.5 text-right cursor-pointer select-none whitespace-nowrap"
                    onClick={() => toggleSort('salesTotalAmount')}
                  >
                    R$ Vendas
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredSortedProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isFinalized ? 9 : 10}
                      className="p-8 text-center text-muted-foreground"
                    >
                      Nenhum produto adicionado a este evento ainda.
                    </td>
                  </tr>
                ) : (
                  paginatedProducts.map((p) => {
                    const hasCustom = Math.abs(p.eventPrice - p.coverPrice) >= 0.005;
                    const stockShown = isFinalized ? p.returnedQuantity : p.currentStock;
                    const canDelete =
                      !isFinalized &&
                      p.soldQuantity === 0 &&
                      p.donatedQuantity === 0 &&
                      p.deviationQuantity === 0;
                    return (
                      <tr key={p.skuId} className="hover:bg-muted/30">
                        {!isFinalized && (
                          <td className="p-2.5 whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                title="Editar preço ou ajustar estoque"
                                onClick={() => handleOpenEditProduct(p)}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              {canDelete && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                  title="Remover do evento e retornar saldo"
                                  onClick={() => handleRemoveProduct(p)}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                          </td>
                        )}
                        <td className="p-2.5 min-w-[240px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-primary">
                              {p.skuCode}
                            </span>
                            {p.eventPrice === 0 && (
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-amber-500/40 text-amber-700 dark:text-amber-300">
                                Doação
                              </Badge>
                            )}
                            {hasCustom && p.eventPrice > 0 && (
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5 border-primary/40 text-primary">
                                Preço Evento
                              </Badge>
                            )}
                          </div>
                          <div className="font-medium text-foreground">{p.title}</div>
                        </td>
                        <td className="p-2.5 text-right font-medium">{p.initialQuantity}</td>
                        <td className="p-2.5 text-right font-bold">{stockShown}</td>
                        <td className="p-2.5 text-right text-muted-foreground">
                          {formatCurrencyBRL(p.coverPrice)}
                        </td>
                        <td className="p-2.5 text-right font-semibold text-primary">
                          {formatCurrencyBRL(p.eventPrice)}
                        </td>
                        <td className="p-2.5 text-right font-semibold">{p.soldQuantity}</td>
                        <td className="p-2.5 text-right text-amber-700 dark:text-amber-400">
                          {p.deviationQuantity}
                        </td>
                        <td className="p-2.5 text-right">{p.donatedQuantity}</td>
                        <td className="p-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrencyBRL(p.salesTotalAmount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot className="bg-muted/50 border-t-2 border-border font-bold">
                <tr>
                  {!isFinalized && <td className="p-2.5"></td>}
                  <td className="p-2.5">
                    TOTAL{' '}
                    <span className="text-[11px] font-normal text-muted-foreground ml-2">
                      ({detail.summary.totalDonationStockAllocated} alocados p/ doação)
                    </span>
                  </td>
                  <td className="p-2.5 text-right">{detail.summary.totalInitialQuantity}</td>
                  <td className="p-2.5 text-right">
                    {isFinalized
                      ? detail.summary.totalReturnedQuantity
                      : detail.summary.totalCurrentStock}
                  </td>
                  <td className="p-2.5 text-right text-muted-foreground">-</td>
                  <td className="p-2.5 text-right text-primary">
                    {formatCurrencyBRL(detail.summary.totalInitialCatalogValue)}
                  </td>
                  <td className="p-2.5 text-right">{detail.summary.totalSoldQuantity}</td>
                  <td className="p-2.5 text-right">{detail.summary.totalDeviationQuantity}</td>
                  <td className="p-2.5 text-right">{detail.summary.totalDonatedQuantity}</td>
                  <td className="p-2.5 text-right text-emerald-700 dark:text-emerald-400">
                    {formatCurrencyBRL(detail.summary.totalSalesRevenue)}
                  </td>
                </tr>
              </tfoot>
            </table>
            <Pagination
              page={productsPage}
              totalPages={productsTotalPages}
              totalItems={productsTotalItems}
              pageSize={productsPageSize}
              onPageChange={setProductsPage}
              onPageSizeChange={setProductsPageSize}
              pageSizeOptions={[10, 20, 50, 100]}
            />
          </div>
        </CardContent>
      </Card>

      {/* Modal: Adicionar Produtos / Repor Estoque */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h3 className="text-base font-bold flex items-center gap-2">
                <PackagePlus className="w-5 h-5 text-primary" />
                Adicionar Produtos ao Evento
              </h3>
              <button onClick={() => setIsAddOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitAdd} className="overflow-y-auto overflow-x-hidden p-5 space-y-4 flex-1">
              {modalError && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">Estoque Principal de Origem</Label>
                <select
                  value={originId}
                  onChange={async (e) => {
                    const nextId = e.target.value;
                    setOriginId(nextId);
                    await loadOriginStock(nextId);
                  }}
                  className="flex h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-card px-3 text-xs"
                >
                  {mainStockCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              {originStockQuery === 'failed' && originId && (
                <LoadError
                  message="Não foi possível consultar o estoque da origem."
                  onRetry={() => loadOriginStock(originId)}
                />
              )}

              <div className="p-4 rounded-xl border border-dashed border-border bg-muted/20 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Buscar / Selecionar Livro</Label>
                  <Input
                    value={skuFilterText}
                    onChange={(e) => setSkuFilterText(e.target.value)}
                    placeholder="Filtrar lista de livros..."
                    className="h-8 text-xs"
                  />
                  <select
                    value={selectedSkuId}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSelectedSkuId(next);
                      setAddQtyError(null);
                      setAddQty(1);
                      const found = skuCatalog.find((s) => s.id === next);
                      setAddPrice(found?.price ?? 0);
                    }}
                    className="flex h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-card px-3 text-xs"
                  >
                    <option value="">Selecione um SKU...</option>
                    {filteredCatalog.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.skuCode} — {s.title.slice(0, 48)} ({formatCurrencyBRL(s.price)} • Disp: {stockQtyLabel(originStockQuery, originStockMap[s.id])})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                  <div className="space-y-1">
                    <Label className="text-xs">Preço Evento</Label>
                    <CurrencyInput value={addPrice} onValueChange={setAddPrice} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Quantidade</Label>
                    <Input
                      type="number"
                      min={maxStageAddable > 0 ? 1 : 0}
                      max={Math.max(1, maxStageAddable)}
                      disabled={originStockQuery !== 'ok'}
                      value={addQty}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const raw = parseInt(e.target.value, 10);
                        if (!Number.isNaN(raw) && raw > maxStageAddable) {
                          setAddQty(Math.max(1, maxStageAddable));
                          setAddQtyError(`Quantidade limitada ao disponível (${maxStageAddable} un).`);
                          return;
                        }
                        setAddQtyError(null);
                        setAddQty(Math.max(1, raw || 1));
                      }}
                      className={`h-9 text-xs ${addQtyError ? 'border-destructive' : ''}`}
                    />
                    <p className={`text-[10px] ${originStockQuery === 'ok' && selectedOriginAvail === 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                      Disponível: {stockQtyLabel(originStockQuery, maxStageAddable)}
                    </p>
                    {addQtyError && <p className="text-[10px] text-destructive">{addQtyError}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-transparent hidden sm:block">.</Label>
                    <Button type="button" variant="secondary" className="w-full h-9" onClick={handleStageItem}>
                      <Plus className="w-4 h-4 mr-1" />
                      Incluir
                    </Button>
                  </div>
                </div>

                {stagedItems.length > 0 && (
                  <div className="border border-border rounded-lg overflow-x-auto bg-card">
                    <table className="w-full text-xs">
                      <thead className="bg-muted text-muted-foreground">
                        <tr>
                          <th className="p-2 text-left">Produto</th>
                          <th className="p-2 text-right">Preço Evento</th>
                          <th className="p-2 text-right">Qtd</th>
                          <th className="p-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {stagedItems.map((item) => {
                          const avail = originStockMap[item.skuId] ?? 0;
                          return (
                            <tr key={item.skuId}>
                              <td className="p-2">
                                <span className="font-mono text-primary font-semibold">{item.skuCode}</span>
                                <div>{item.title}</div>
                              </td>
                              <td className="p-2 text-right">
                                <CurrencyInput
                                  value={item.eventPrice}
                                  onValueChange={(val) =>
                                    setStagedItems((prev) =>
                                      prev.map((i) => (i.skuId === item.skuId ? { ...i, eventPrice: val } : i))
                                    )
                                  }
                                  className="w-28 ml-auto h-8 text-right text-xs"
                                />
                              </td>
                              <td className="p-2 text-right">
                                <Input
                                  type="number"
                                  min={1}
                                  max={Math.max(1, avail)}
                                  disabled={originStockQuery !== 'ok'}
                                  value={item.quantity}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) => {
                                    const raw = parseInt(e.target.value, 10);
                                    const qty = Math.min(Math.max(1, raw || 1), Math.max(1, avail));
                                    setStagedItems((prev) =>
                                      prev.map((i) => (i.skuId === item.skuId ? { ...i, quantity: qty } : i))
                                    );
                                  }}
                                  className="w-20 ml-auto h-8 text-right text-xs"
                                />
                                <div className="text-[10px] text-muted-foreground">Disp: {stockQtyLabel(originStockQuery, avail)}</div>
                              </td>
                              <td className="p-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStagedItems((prev) => prev.filter((i) => i.skuId !== item.skuId))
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

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmittingAdd}>
                  Confirmar Separação
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Produto do Evento */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h3 className="text-base font-bold">Editar Produto no Evento</h3>
              <button onClick={() => setEditingProduct(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitEditProduct} className="p-5 space-y-4">
              {editError && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}
              <div>
                <p className="text-xs font-mono text-primary font-semibold">{editingProduct.skuCode}</p>
                <p className="text-sm font-semibold text-foreground">{editingProduct.title}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Preço de Capa: {formatCurrencyBRL(editingProduct.coverPrice)} • Estoque atual no evento:{' '}
                  <strong>{editingProduct.currentStock} un</strong>
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Preço Exclusivo do Evento (R$ 0,00 para doação)</Label>
                <CurrencyInput value={editPrice} onValueChange={setEditPrice} className="h-10 text-sm" />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Ajuste de Estoque (+ adicionar da matriz / - devolver p/ matriz)</Label>
                <Input
                  type="number"
                  min={-editingProduct.currentStock}
                  max={originStockMap[editingProduct.skuId] ?? editingProduct.originAvailableStock}
                  value={editStockDelta}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setEditStockDelta(parseInt(e.target.value, 10) || 0)}
                  className="h-10 text-sm"
                />
                <p className="text-[11px] text-muted-foreground">
                  Saldo pós-ajuste no evento:{' '}
                  <strong>{Math.max(0, editingProduct.currentStock + editStockDelta)} un</strong> •
                  Disponível na origem:{' '}
                  <strong>
                    {originStockMap[editingProduct.skuId] ?? editingProduct.originAvailableStock} un
                  </strong>
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setEditingProduct(null)}>
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmittingEdit}>
                  Salvar Alterações
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Extravio */}
      {isDeviationOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h3 className="text-base font-bold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                Registrar Extravio / Perda
              </h3>
              <button onClick={() => setIsDeviationOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitDeviation} className="p-5 space-y-4">
              {devError && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{devError}</span>
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs">Produto do Evento</Label>
                <select
                  value={devSkuId}
                  onChange={(e) => setDevSkuId(e.target.value)}
                  className="flex h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-card px-3 text-xs"
                  required
                >
                  {detail.products.map((p) => (
                    <option key={p.skuId} value={p.skuId}>
                      {p.skuCode} — {p.title.slice(0, 46)} (Est: {p.currentStock} un)
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Quantidade Extraviada</Label>
                <Input
                  type="number"
                  min={1}
                  max={Math.max(1, detail.products.find((p) => p.skuId === devSkuId)?.currentStock || 1)}
                  value={devQty}
                  onChange={(e) => setDevQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Motivo / Descrição</Label>
                <Input
                  value={devDesc}
                  onChange={(e) => setDevDesc(e.target.value)}
                  placeholder="Ex: Exemplar danificado no transporte / desaparecido no stand"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setIsDeviationOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmittingDev}>
                  Registrar Extravio
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
