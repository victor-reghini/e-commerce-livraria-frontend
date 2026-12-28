'use client';

import React, { useMemo, useState } from 'react';
import { fairEventsApi } from '@/lib/api/events';
import { formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import type { EventSale, FairEventDetail, PaymentMethod } from '@/types/events';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { Plus, Edit2, Ban, X, Trash2, AlertCircle, ShoppingBag, Lock } from 'lucide-react';
import { eventDayOf, useEventDays } from './eventDays';

interface EventSalesTabProps {
  detail: FairEventDetail;
  onUpdated: (nextDetail: FairEventDetail) => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  PIX: 'PIX',
  DINHEIRO: 'Dinheiro',
  CARTAO_CREDITO: 'Cartão de Crédito',
  CARTAO_DEBITO: 'Cartão de Débito',
  OUTRO: 'Outros',
};

function extractErr(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const r = (err as { response?: { data?: { message?: string } } }).response;
    if (r?.data?.message) return r.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

interface SaleDraftItem {
  skuId: string;
  skuCode: string;
  title: string;
  quantity: number;
  unitPrice: number;
}

export function EventSalesTab({ detail, onUpdated, onError, onSuccess }: EventSalesTabProps) {
  const canEditSales = detail.status === 'ATIVO' || detail.status === 'FECHAMENTO';
  const { overview, failed } = useEventDays(detail);
  const daysReady = !!overview || failed;
  const isDayClosed = (date: string | Date) =>
    !!overview?.days.some((d) => d.date === eventDayOf(date) && d.status !== 'ABERTO');

  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<EventSale | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerDoc, setCustomerDoc] = useState('');
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [draftItems, setDraftItems] = useState<SaleDraftItem[]>([]);
  const [pickSkuId, setPickSkuId] = useState('');
  const [pickQty, setPickQty] = useState(1);
  const [pickPrice, setPickPrice] = useState(0);
  const [saleModalError, setSaleModalError] = useState<string | null>(null);
  const [isSubmittingSale, setIsSubmittingSale] = useState(false);

  const productBySkuId = useMemo(() => {
    const map = new Map(detail.products.map((p) => [p.skuId, p]));
    return map;
  }, [detail.products]);

  const draftSubtotal = useMemo(
    () => draftItems.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0),
    [draftItems]
  );
  const draftTotal = Math.max(0, draftSubtotal - discount);

  const {
    page: salesPage,
    setPage: setSalesPage,
    pageSize: salesPageSize,
    setPageSize: setSalesPageSize,
    totalItems: salesTotalItems,
    totalPages: salesTotalPages,
    paginatedItems: paginatedSales,
  } = usePagination(detail.sales, 15);

  const openNewSaleModal = () => {
    const first = detail.products.find((p) => p.currentStock > 0) || detail.products[0];
    setEditingSale(null);
    setCustomerName('');
    setCustomerDoc('');
    setDiscount(0);
    setPaymentMethod('PIX');
    setDraftItems([]);
    setPickSkuId(first?.skuId || '');
    setPickQty(1);
    setPickPrice(first?.eventPrice ?? 0);
    setSaleModalError(null);
    setIsSaleModalOpen(true);
  };

  const openEditSaleModal = (sale: EventSale) => {
    const first = detail.products[0];
    setEditingSale(sale);
    setCustomerName(sale.customerName || '');
    setCustomerDoc(sale.customerCpfCnpj || '');
    setDiscount(sale.discount || 0);
    setPaymentMethod(sale.payments[0]?.paymentMethod || 'PIX');
    setDraftItems(
      sale.items.map((i) => ({
        skuId: i.skuId,
        skuCode: i.skuCode,
        title: i.title,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      }))
    );
    setPickSkuId(first?.skuId || '');
    setPickQty(1);
    setPickPrice(first?.eventPrice ?? 0);
    setSaleModalError(null);
    setIsSaleModalOpen(true);
  };

  const getMaxAllowedForSku = (skuId: string): number => {
    const prod = productBySkuId.get(skuId);
    const currentEventStock = prod?.currentStock ?? 0;
    const oldInEdited = editingSale
      ? editingSale.items
          .filter((i) => i.skuId === skuId)
          .reduce((acc, i) => acc + i.quantity, 0)
      : 0;
    return currentEventStock + oldInEdited;
  };

  const handleAddDraftItem = () => {
    if (!pickSkuId || pickQty < 1) return;
    const prod = productBySkuId.get(pickSkuId);
    if (!prod) return;
    const maxAllowed = getMaxAllowedForSku(pickSkuId);
    const already = draftItems.find((i) => i.skuId === pickSkuId)?.quantity ?? 0;
    if (already + pickQty > maxAllowed) {
      setSaleModalError(
        `Saldo insuficiente no evento para ${prod.skuCode} (máximo permitido: ${maxAllowed} un).`
      );
      return;
    }
    setSaleModalError(null);
    setDraftItems((prev) => {
      const exists = prev.find((i) => i.skuId === pickSkuId);
      if (exists) {
        return prev.map((i) =>
          i.skuId === pickSkuId
            ? { ...i, quantity: i.quantity + pickQty, unitPrice: pickPrice }
            : i
        );
      }
      return [
        ...prev,
        {
          skuId: prod.skuId,
          skuCode: prod.skuCode,
          title: prod.title,
          quantity: pickQty,
          unitPrice: pickPrice,
        },
      ];
    });
    setPickQty(1);
  };

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaleModalError(null);
    if (draftItems.length === 0) {
      setSaleModalError('Adicione ao menos um item na venda.');
      return;
    }

    setIsSubmittingSale(true);
    try {
      const payload = {
        customerName: customerName.trim() || undefined,
        customerCpfCnpj: customerDoc.trim() || undefined,
        discount,
        items: draftItems.map((i) => ({
          skuId: i.skuId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          discount: 0,
        })),
        payments: [{ paymentMethod, amount: draftTotal }],
      };

      const next = editingSale
        ? await fairEventsApi.updateSale(detail.id, editingSale.id, payload)
        : await fairEventsApi.createSale(detail.id, payload);

      onUpdated(next);
      setIsSaleModalOpen(false);
      onSuccess(editingSale ? 'Venda atualizada com sucesso.' : 'Venda registrada no evento.');
    } catch (err) {
      setSaleModalError(extractErr(err, 'Erro ao salvar venda no evento.'));
    } finally {
      setIsSubmittingSale(false);
    }
  };

  const handleCancelSale = async (sale: EventSale) => {
    const reason = prompt(`Motivo do cancelamento da venda ${sale.saleNumber}:`, 'Ajuste do evento');
    if (reason === null) return;
    try {
      const next = await fairEventsApi.cancelSale(detail.id, sale.id, reason);
      onUpdated(next);
      onSuccess(`Venda ${sale.saleNumber} cancelada e itens estornados ao estoque do evento.`);
    } catch (err) {
      onError(extractErr(err, 'Erro ao cancelar venda.'));
    }
  };

  return (
    <div className="space-y-4">
      {/* Payment Breakdown Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {detail.paymentBreakdown.slice(0, 4).map((pm) => (
          <Card key={pm.paymentMethod}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{pm.label}</span>
                <Badge variant="outline" className="text-[10px]">
                  {pm.salesCount} venda(s)
                </Badge>
              </div>
              <p className="text-lg font-bold text-foreground mt-1">
                {formatCurrencyBRL(pm.systemTotal)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="p-5 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-primary" />
              Vendas & Pedidos no Evento
            </CardTitle>
            <CardDescription className="text-xs">
              Pedidos registrados no PDV ou diretamente na gestão do evento (R$ 0,00 contabilizado como doação).
            </CardDescription>
          </div>
          {canEditSales && isDayClosed(new Date()) ? (
            <Badge variant="outline" className="text-xs py-1 px-2.5">
              <Lock className="w-3.5 h-3.5 mr-1.5" />
              O dia de hoje já foi conferido e fechado
            </Badge>
          ) : canEditSales ? (
            <Button size="sm" disabled={!daysReady} onClick={openNewSaleModal}>
              <Plus className="w-4 h-4 mr-1.5" />
              Registrar Venda / Doação
            </Button>
          ) : detail.status === 'PREPARACAO' ? (
            <Badge variant="outline" className="text-xs py-1 px-2.5 text-amber-700 border-amber-500/40">
              Inicie o evento (Ativo) para registrar vendas
            </Badge>
          ) : null}
        </CardHeader>

        <CardContent className="p-5 pt-2">
          <div className="border border-border rounded-lg overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/60 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-3">Pedido</th>
                  <th className="p-3">Data / Hora</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Itens</th>
                  <th className="p-3">Pagamento</th>
                  <th className="p-3 text-right">Qtd</th>
                  <th className="p-3 text-right">Valor Total</th>
                  {canEditSales && <th className="p-3 text-right">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detail.sales.length === 0 ? (
                  <tr>
                    <td colSpan={canEditSales ? 8 : 7} className="p-8 text-center text-muted-foreground">
                      Nenhuma venda registrada neste evento até o momento.
                    </td>
                  </tr>
                ) : (
                  paginatedSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-muted/30">
                      <td className="p-3 font-mono font-semibold text-primary">
                        {sale.saleNumber}
                        {sale.customerName && (
                          <div className="font-sans font-normal text-[11px] text-muted-foreground">
                            {sale.customerName}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-muted-foreground whitespace-nowrap">
                        {formatDate(sale.createdAt, true)}
                      </td>
                      <td className="p-3">
                        <Badge
                          variant={sale.status === 'CANCELADA' ? 'destructive' : 'success'}
                          className="text-[10px]"
                        >
                          {sale.status === 'CANCELADA' ? 'Cancelada' : sale.total === 0 ? 'Doação' : 'Concluída'}
                        </Badge>
                      </td>
                      <td className="p-3 max-w-[300px]">
                        <ul className="space-y-0.5">
                          {sale.items.map((item, idx) => (
                            <li key={`${item.skuId}-${idx}`} className="truncate">
                              <span className="font-semibold">{item.quantity}x</span> {item.title}{' '}
                              <span className="text-muted-foreground">
                                ({formatCurrencyBRL(item.unitPrice)})
                              </span>
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="p-3">
                        {sale.payments.map((p) => PAYMENT_LABELS[p.paymentMethod] || p.paymentMethod).join(', ')}
                      </td>
                      <td className="p-3 text-right font-semibold">{sale.totalUnits}</td>
                      <td className="p-3 text-right font-bold">{formatCurrencyBRL(sale.total)}</td>
                      {canEditSales && (
                        <td className="p-3 text-right whitespace-nowrap">
                          {sale.status !== 'CANCELADA' && isDayClosed(sale.createdAt) && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Lock className="w-3 h-3" />
                              Dia fechado
                            </span>
                          )}
                          {sale.status !== 'CANCELADA' && daysReady && !isDayClosed(sale.createdAt) && (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2"
                                title="Editar venda"
                                onClick={() => openEditSaleModal(sale)}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-destructive hover:text-destructive"
                                title="Cancelar venda e estornar estoque"
                                onClick={() => handleCancelSale(sale)}
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-muted/50 border-t-2 border-border font-bold">
                <tr>
                  <td colSpan={5} className="p-3">
                    TOTAL ({detail.summary.totalSalesCount} vendas ativas)
                  </td>
                  <td className="p-3 text-right">
                    {detail.summary.totalSoldQuantity + detail.summary.totalDonatedQuantity}
                  </td>
                  <td className="p-3 text-right text-emerald-700 dark:text-emerald-400">
                    {formatCurrencyBRL(detail.summary.totalSalesRevenue)}
                  </td>
                  {canEditSales && <td></td>}
                </tr>
              </tfoot>
            </table>
            <Pagination
              page={salesPage}
              totalPages={salesTotalPages}
              totalItems={salesTotalItems}
              pageSize={salesPageSize}
              onPageChange={setSalesPage}
              onPageSizeChange={setSalesPageSize}
              pageSizeOptions={[10, 15, 30, 50]}
            />
          </div>
        </CardContent>
      </Card>

      {/* Modal: Registrar / Editar Venda */}
      {isSaleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h3 className="text-base font-bold">
                {editingSale ? `Editar Venda ${editingSale.saleNumber}` : 'Registrar Venda / Doação no Evento'}
              </h3>
              <button onClick={() => setIsSaleModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitSale} className="overflow-y-auto overflow-x-hidden p-5 space-y-4 flex-1">
              {saleModalError && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{saleModalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Cliente (Opcional)</Label>
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Consumidor / Nome"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">CPF / CNPJ (Opcional)</Label>
                  <Input
                    value={customerDoc}
                    onChange={(e) => setCustomerDoc(e.target.value)}
                    placeholder="Somente números"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl border border-dashed border-border bg-muted/20 space-y-3">
                <Label className="text-xs font-bold uppercase">Itens da Venda</Label>
                <select
                  value={pickSkuId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPickSkuId(next);
                    const p = productBySkuId.get(next);
                    setPickPrice(p?.eventPrice ?? 0);
                  }}
                  className="flex h-9 w-full min-w-0 max-w-full truncate rounded-md border border-input bg-card px-3 text-xs"
                >
                  {detail.products.map((p) => (
                    <option key={p.skuId} value={p.skuId}>
                      {p.skuCode} — {p.title.slice(0, 48)} ({formatCurrencyBRL(p.eventPrice)} • Est: {getMaxAllowedForSku(p.skuId)} un)
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                  <div className="space-y-1">
                    <Label className="text-xs">Preço Unitário (R$ 0,00 = Doação)</Label>
                    <CurrencyInput value={pickPrice} onValueChange={setPickPrice} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Quantidade</Label>
                    <Input
                      type="number"
                      min={1}
                      max={Math.max(1, getMaxAllowedForSku(pickSkuId))}
                      value={pickQty}
                      onChange={(e) => setPickQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="h-9 text-xs"
                    />
                  </div>
                  <Button type="button" variant="secondary" className="h-9" onClick={handleAddDraftItem}>
                    <Plus className="w-4 h-4 mr-1" />
                    Incluir Item
                  </Button>
                </div>

                {draftItems.length > 0 && (
                  <div className="border border-border rounded-lg overflow-x-auto bg-card">
                    <table className="w-full text-xs">
                      <thead className="bg-muted text-muted-foreground">
                        <tr>
                          <th className="p-2 text-left">Produto</th>
                          <th className="p-2 text-right">Preço Unit.</th>
                          <th className="p-2 text-right">Qtd</th>
                          <th className="p-2 text-right">Subtotal</th>
                          <th className="p-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {draftItems.map((item) => (
                          <tr key={item.skuId}>
                            <td className="p-2">
                              <span className="font-mono text-primary font-semibold">{item.skuCode}</span>
                              <div>{item.title}</div>
                            </td>
                            <td className="p-2 text-right">
                              <CurrencyInput
                                value={item.unitPrice}
                                onValueChange={(val) =>
                                  setDraftItems((prev) =>
                                    prev.map((i) => (i.skuId === item.skuId ? { ...i, unitPrice: val } : i))
                                  )
                                }
                                className="w-28 ml-auto h-8 text-right text-xs"
                              />
                            </td>
                            <td className="p-2 text-right">
                              <Input
                                type="number"
                                min={1}
                                max={Math.max(1, getMaxAllowedForSku(item.skuId))}
                                value={item.quantity}
                                onChange={(e) => {
                                  const maxA = Math.max(1, getMaxAllowedForSku(item.skuId));
                                  const q = Math.min(maxA, Math.max(1, parseInt(e.target.value, 10) || 1));
                                  setDraftItems((prev) =>
                                    prev.map((i) => (i.skuId === item.skuId ? { ...i, quantity: q } : i))
                                  );
                                }}
                                className="w-20 ml-auto h-8 text-right text-xs"
                              />
                            </td>
                            <td className="p-2 text-right font-semibold">
                              {formatCurrencyBRL(item.unitPrice * item.quantity)}
                            </td>
                            <td className="p-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftItems((prev) => prev.filter((i) => i.skuId !== item.skuId))
                                }
                                className="text-destructive"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="space-y-1">
                  <Label className="text-xs">Forma de Pagamento</Label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="flex h-9 w-full rounded-md border border-input bg-card px-3 text-xs"
                  >
                    {Object.entries(PAYMENT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Desconto Global</Label>
                  <CurrencyInput value={discount} onValueChange={setDiscount} className="h-9 text-xs" />
                </div>
                <div className="p-2.5 rounded-lg bg-muted/50 border border-border text-right">
                  <span className="text-[11px] text-muted-foreground block">Total Final</span>
                  <span className="text-base font-bold text-primary">{formatCurrencyBRL(draftTotal)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setIsSaleModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmittingSale}>
                  {editingSale ? 'Salvar Alterações da Venda' : 'Confirmar Venda'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
