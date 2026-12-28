'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { posApi } from '@/lib/api/pos';
import { pdvDb, type LocalCatalogItem, type LocalOfflineSale } from '@/lib/db';
import { sound } from '@/lib/utils/audio';
import { formatCurrencyBRL, generateUUID } from '@/lib/utils/formatters';
import { openPrintableThermalReceipt } from '@/lib/utils/thermalReceiptPrint';
import type { CashShift, PaymentMethod, PosSale, ThermalReceipt } from '@/types/pos';
import { CameraBarcodeScanner } from './CameraBarcodeScanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { PdvProductGridSkeleton } from '@/components/ui/skeleton';
import {
  Camera,
  Search,
  ShoppingCart,
  Trash2,
  CreditCard,
  Plus,
  Printer,
  CheckCircle2,
  X,
  AlertCircle,
  BookOpen,
} from 'lucide-react';

interface PdvTerminalTabProps {
  companyId: string;
  companyName: string;
  companyCnpj?: string;
  operatorId: string;
  isOnline: boolean;
  isEventLocation: boolean;
  catalogItems: LocalCatalogItem[];
  isLoadingCatalog?: boolean;
  catalogFailed?: boolean;
  currentShift: CashShift | null;
  onSaleCompleted: () => void;
  onError: (msg: string) => void;
}

interface CartLine {
  skuId: string;
  skuCode: string;
  title: string;
  quantity: number;
  unitPrice: number;
  maxStock: number;
  coverUrl?: string;
  isEventPrice?: boolean;
  catalogPrice?: number;
  promotionalPrice?: number;
  promoSource?: 'EVENT' | 'SITE';
}

const PAYMENT_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'PIX', label: 'PIX' },
  { value: 'DINHEIRO', label: 'Dinheiro' },
  { value: 'CARTAO_CREDITO', label: 'Cartão de Crédito' },
  { value: 'CARTAO_DEBITO', label: 'Cartão de Débito' },
  { value: 'OUTRO', label: 'Outros / Convênio' },
];

export function PdvTerminalTab({
  companyId,
  companyName,
  companyCnpj,
  operatorId,
  isOnline,
  isEventLocation,
  catalogItems,
  isLoadingCatalog = false,
  catalogFailed = false,
  currentShift,
  onSaleCompleted,
  onError,
}: PdvTerminalTabProps) {
  const searchRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Payment Modal
  const [isPayOpen, setIsPayOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerDoc, setCustomerDoc] = useState('');
  const [payments, setPayments] = useState<Array<{ method: PaymentMethod; amount: number }>>([]);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('PIX');
  const [payAmount, setPayAmount] = useState(0);
  const [payError, setPayError] = useState<string | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);

  // Completed Sale Receipt Preview
  const [completedReceipt, setCompletedReceipt] = useState<{
    receipt: ThermalReceipt;
    isOffline: boolean;
  } | null>(null);

  const subtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
    [cart]
  );
  const total = Math.max(0, subtotal - discount);
  const totalPaid = useMemo(
    () => payments.reduce((acc, p) => acc + p.amount, 0),
    [payments]
  );
  const remaining = Math.max(0, total - totalPaid);
  const changeAmount = Math.max(0, totalPaid - total);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalogItems.filter((item) => {
      if (!q) return item.stock > 0;
      return (
        item.title.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.ean || '').toLowerCase().includes(q) ||
        (item.isbn || '').toLowerCase().includes(q)
      );
    });
  }, [catalogItems, query]);

  const {
    page: pdvPage,
    setPage: setPdvPage,
    pageSize: pdvPageSize,
    setPageSize: setPdvPageSize,
    totalItems: pdvTotalItems,
    totalPages: pdvTotalPages,
    paginatedItems: paginatedCatalog,
  } = usePagination(filteredCatalog, 12);

  const addToCart = (item: LocalCatalogItem) => {
    if (item.inactive) {
      sound.playError();
      onError(`"${item.title}" está desativado: aparece só para consulta e não pode ser vendido.`);
      return;
    }
    if (item.stock <= 0) {
      sound.playError();
      onError(`SKU ${item.sku} está sem estoque disponível nesta unidade.`);
      return;
    }

    const existing = cart.find((c) => c.skuId === item.id);
    if (existing && existing.quantity >= item.stock) {
      sound.playError();
      onError(`Limite de estoque atingido para ${item.sku} (${item.stock} un).`);
      return;
    }

    sound.playSuccess();
    setCart((prev) => {
      const found = prev.find((c) => c.skuId === item.id);
      if (found) {
        return prev.map((c) =>
          c.skuId === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          skuId: item.id,
          skuCode: item.sku,
          title: item.title,
          quantity: 1,
          unitPrice: item.price,
          maxStock: item.stock,
          coverUrl: item.coverUrl,
          isEventPrice: item.isEventPrice,
          catalogPrice: item.catalogPrice,
          promotionalPrice: item.promotionalPrice,
          promoSource: item.promoSource,
        },
      ];
    });
  };

  const handleBarcodeMatch = (rawCode: string) => {
    const clean = rawCode.trim().toLowerCase();
    if (!clean) return;
    const exact = catalogItems.find(
      (i) =>
        i.sku.toLowerCase() === clean ||
        (i.ean || '').toLowerCase() === clean ||
        (i.isbn || '').toLowerCase() === clean
    );
    if (exact) {
      addToCart(exact);
      setQuery('');
      return;
    }
    // Vale o que dá para vender; sem saldo ou desativado só respondem quando não há outro
    const inStock = filteredCatalog.filter((i) => i.stock > 0);
    const active = filteredCatalog.filter((i) => !i.inactive);
    const matches = [inStock, active].find((list) => list.length > 0) ?? filteredCatalog;
    if (matches.length === 1) {
      addToCart(matches[0]);
      setQuery('');
      return;
    }
    sound.playError();
    if (matches.length > 1) {
      onError(`Mais de um livro encontrado para "${rawCode.trim()}": escolha na lista.`);
      return;
    }
    onError(`Código "${rawCode}" não localizado no catálogo sincronizado.`);
  };

  const openPaymentModal = () => {
    if (cart.length === 0) return;
    setCustomerName('');
    setCustomerDoc('');
    setPayError(null);
    setPayMethod('PIX');
    setPayAmount(total);
    setPayments(total === 0 ? [{ method: 'DINHEIRO', amount: 0 }] : []);
    setIsPayOpen(true);
  };

  // Global keyboard shortcuts: F2 focus search, F4 payment, ESC close modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (cart.length > 0 && !isPayOpen && !completedReceipt) {
          openPaymentModal();
        }
      } else if (e.key === 'Escape') {
        if (isScannerOpen) setIsScannerOpen(false);
        else if (isPayOpen) setIsPayOpen(false);
        else if (completedReceipt) setCompletedReceipt(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleAddPaymentLine = () => {
    if (payAmount <= 0 && total > 0) return;
    const nextPayments = [...payments, { method: payMethod, amount: payAmount }];
    setPayments(nextPayments);
    const nextPaid = nextPayments.reduce((acc, p) => acc + p.amount, 0);
    setPayAmount(Math.max(0, total - nextPaid));
    setPayError(null);
  };

  const handleFinishSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError(null);

    const effectivePayments =
      payments.length > 0
        ? payments
        : [{ method: payMethod, amount: payAmount > 0 ? payAmount : total }];
    const effectivePaid = effectivePayments.reduce((acc, p) => acc + p.amount, 0);

    if (effectivePaid + 0.001 < total) {
      setPayError(
        `Valor informado (${formatCurrencyBRL(effectivePaid)}) é menor que o total (${formatCurrencyBRL(total)}).`
      );
      return;
    }

    const clientUuid = generateUUID();
    setIsFinalizing(true);

    const requestPayload = {
      companyId,
      shiftId: currentShift?.id,
      clientUuid,
      customerName: customerName.trim() || undefined,
      customerCpfCnpj: customerDoc.trim() || undefined,
      discount,
      items: cart.map((i) => ({
        skuId: i.skuId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discount: 0,
      })),
      payments: effectivePayments.map((p) => ({
        paymentMethod: p.method,
        amount: p.amount,
      })),
    };

    try {
      let sale: PosSale | null = null;
      if (isOnline) {
        sale = await posApi.createSale(requestPayload);
      }

      if (sale) {
        let receipt: ThermalReceipt;
        try {
          receipt = await posApi.getThermalReceipt(sale.id);
        } catch {
          receipt = {
            saleNumber: sale.saleNumber,
            companyName,
            companyCnpj,
            address: companyName,
            emissionDate: sale.createdAt,
            items: sale.items.map((i) => ({
              skuCode: i.skuCode,
              title: i.title,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              subtotal: i.subtotal,
            })),
            subtotal: sale.subtotal,
            discount: sale.discount,
            total: sale.total,
            payments: sale.payments.map((p) => ({
              paymentMethod: p.paymentMethod,
              amount: p.amount,
            })),
            changeAmount: sale.changeAmount,
            nfceKey: sale.nfceKey,
            operatorName: currentShift?.cashierName || 'Operador',
          };
        }
        await deductLocalStock();
        setCompletedReceipt({ receipt, isOffline: false });
      } else {
        throw new Error('OFFLINE_MODE');
      }
    } catch (err) {
      // Business errors from server (400/422) shouldn't be queued offline
      const isHttpBusinessError =
        err &&
        typeof err === 'object' &&
        'response' in err &&
        Boolean((err as { response?: { status?: number } }).response?.status);

      if (isHttpBusinessError) {
        const msg =
          (err as { response?: { data?: { message?: string } } }).response?.data?.message ||
          'Erro ao finalizar venda.';
        setPayError(msg);
        setIsFinalizing(false);
        return;
      }

      // Offline / network fallback -> persist locally in Dexie with clientUuid
      const offlineNumber = `OFF-${clientUuid.slice(0, 6).toUpperCase()}`;
      const localSale: LocalOfflineSale = {
        id: clientUuid,
        clientUuid,
        companyId,
        shiftId: currentShift?.id || 'OFFLINE_SHIFT',
        operatorId: operatorId || 'OFFLINE_OP',
        saleNumber: offlineNumber,
        customerName: customerName.trim() || undefined,
        customerCpfCnpj: customerDoc.trim() || undefined,
        discount,
        createdAt: new Date().toISOString(),
        items: cart.map((i) => ({
          skuId: i.skuId,
          skuCode: i.skuCode,
          title: i.title,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          totalPrice: i.unitPrice * i.quantity,
        })),
        payments: effectivePayments,
        totalAmount: total,
        changeAmount: Math.max(0, effectivePaid - total),
        synced: false,
      };
      await pdvDb.offlineSales.put(localSale);
      await deductLocalStock();
      setCompletedReceipt({
        isOffline: true,
        receipt: {
          saleNumber: offlineNumber,
          companyName,
          companyCnpj,
          address: 'Venda Registrada Offline',
          emissionDate: localSale.createdAt,
          items: localSale.items.map((i) => ({
            skuCode: i.skuCode,
            title: i.title,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            subtotal: i.totalPrice,
          })),
          subtotal,
          discount,
          total,
          payments: effectivePayments.map((p) => ({
            paymentMethod: p.method,
            amount: p.amount,
          })),
          changeAmount: localSale.changeAmount ?? 0,
          nfceKey: null,
          operatorName: currentShift?.cashierName || 'Operador Offline',
        },
      });
    } finally {
      setIsFinalizing(false);
    }

    setCart([]);
    setDiscount(0);
    setIsPayOpen(false);
    onSaleCompleted();
  };

  const deductLocalStock = async () => {
    for (const line of cart) {
      const existing = await pdvDb.catalog.get(line.skuId);
      if (existing) {
        await pdvDb.catalog.update(line.skuId, {
          stock: Math.max(0, existing.stock - line.quantity),
        });
      }
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Scanner + Catalog Grid */}
      <div className="lg:col-span-7 space-y-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-3 text-slate-600 dark:text-slate-400" />
              <Input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleBarcodeMatch(query);
                  }
                }}
                placeholder="Bipar ISBN / EAN / SKU ou buscar título (F2)..."
                className="pl-9 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white h-10 text-sm"
                autoFocus
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              className="bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-900 dark:text-white h-10"
              onClick={() => setIsScannerOpen(true)}
            >
              <Camera className="w-4 h-4 mr-1.5 text-emerald-700 dark:text-emerald-400" />
              Câmera
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <span>Atalhos: F2 Buscar/Bipar • F4 Finalizar Pagamento • ESC Fechar</span>
            {isEventLocation && (
              <Badge className="bg-blue-500/20 text-blue-800 dark:text-blue-300 border-blue-500/30 text-[10px]">
                Preços Exclusivos do Evento Aplicados
              </Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[560px] overflow-y-auto pr-1">
          {isLoadingCatalog && catalogItems.length === 0 ? (
            <PdvProductGridSkeleton count={6} />
          ) : filteredCatalog.length === 0 ? (
            <div className="sm:col-span-2 p-8 text-center rounded-2xl bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 text-xs">
              {catalogFailed && catalogItems.length === 0
                ? 'Os produtos desta unidade não foram carregados.'
                : query.trim()
                  ? 'Nenhum produto encontrado para esta busca.'
                  : 'Nenhum produto com saldo nesta unidade.'}
            </div>
          ) : (
            paginatedCatalog.map((item) => {
              const basePrice = item.catalogPrice ?? item.price;
              const hasPromo = basePrice > 0 ? item.price !== basePrice : item.price > 0 && item.catalogPrice !== undefined;
              const discountPct =
                hasPromo && basePrice > 0 && item.price < basePrice
                  ? Math.round(((basePrice - item.price) / basePrice) * 100)
                  : 0;
              const promoSource =
                item.promoSource || (item.isEventPrice ? 'EVENT' : undefined);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addToCart(item)}
                  className={`text-left p-3 rounded-xl border transition flex gap-3 items-stretch ${
                    item.inactive
                      ? 'bg-slate-100 dark:bg-slate-900/60 border-dashed border-slate-300 dark:border-slate-600'
                      : 'bg-white dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-emerald-500/50'
                  }`}
                >
                  {item.coverUrl ? (
                    <div className="w-14 h-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  ) : (
                    <div className="w-14 h-20 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900/70 flex items-center justify-center text-slate-600 dark:text-slate-500 shrink-0">
                      <BookOpen className="w-5 h-5 opacity-50" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400 font-semibold truncate">
                          {item.sku}
                        </span>
                        <Badge
                          variant="outline"
                          className={`text-[10px] shrink-0 ${
                            item.stock > 0
                              ? 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300'
                              : 'border-red-500/40 text-red-700 dark:text-red-400'
                          }`}
                        >
                          Est: {item.inactive ? (item.physicalStock ?? 0) : item.stock}
                        </Badge>
                      </div>
                      <p className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2 mt-1">
                        {item.title}
                      </p>
                      {item.inactive && (
                        <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 mt-1">
                          Desativado: só para consulta
                        </p>
                      )}
                    </div>

                    <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700/60 space-y-1">
                      {hasPromo ? (
                        <>
                          <div className="flex items-center justify-between gap-1 flex-wrap">
                            <span className="text-[11px] text-slate-600 dark:text-slate-400 line-through">
                              Preço de Capa: {formatCurrencyBRL(basePrice)}
                            </span>
                            <Badge
                              variant="outline"
                              className={`text-[9px] py-0 px-1.5 ${
                                promoSource === 'EVENT'
                                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-800 dark:text-blue-300'
                                  : 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {promoSource === 'EVENT' ? 'Preço Evento' : 'Preço Promocional'}
                              {discountPct > 0 ? ` -${discountPct}%` : ''}
                            </Badge>
                          </div>
                          <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrencyBRL(item.price)}
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-600 dark:text-slate-400">Preço de Capa</span>
                          <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrencyBRL(item.price)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {filteredCatalog.length > 0 && (
          <div className="rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <Pagination
              variant="pdv"
              page={pdvPage}
              totalPages={pdvTotalPages}
              totalItems={pdvTotalItems}
              pageSize={pdvPageSize}
              onPageChange={setPdvPage}
              onPageSizeChange={setPdvPageSize}
              pageSizeOptions={[12, 24, 36]}
              className="border-t-0"
            />
          </div>
        )}
      </div>

      {/* Right: Active Cart & Checkout */}
      <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Cupom Atual ({cart.reduce((a, b) => a + b.quantity, 0)} un)
          </h2>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCart([]);
                setDiscount(0);
              }}
              className="text-xs text-red-700 dark:text-red-400 hover:underline"
            >
              Limpar
            </button>
          )}
        </div>

        {cart.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-600 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
            Bipe um livro ou clique em um produto ao lado para iniciar a venda.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
            {cart.map((line) => {
              const hasLinePromo =
                line.catalogPrice !== undefined && line.unitPrice !== line.catalogPrice;
              const linePromoSource =
                line.promoSource || (line.isEventPrice ? 'EVENT' : undefined);
              return (
              <div
                key={line.skuId}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 space-y-2"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {line.coverUrl ? (
                      <div className="w-9 h-12 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 overflow-hidden shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={line.coverUrl}
                          alt={line.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-9 h-12 rounded border border-dashed border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950/60 flex items-center justify-center text-slate-600 dark:text-slate-500 shrink-0">
                        <BookOpen className="w-3.5 h-3.5 opacity-50" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400">{line.skuCode}</span>
                        {hasLinePromo && (
                          <Badge
                            variant="outline"
                            className={`text-[9px] py-0 px-1 ${
                              linePromoSource === 'EVENT'
                                ? 'border-blue-500/40 text-blue-800 dark:text-blue-300'
                                : 'border-amber-500/40 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {linePromoSource === 'EVENT' ? 'Preço Evento' : 'Preço Promocional'}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{line.title}</p>
                      {hasLinePromo && line.catalogPrice !== undefined && (
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 line-through">
                          Preço de Capa: {formatCurrencyBRL(line.catalogPrice)}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((c) => c.skuId !== line.skuId))}
                    className="text-red-700 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((c) =>
                            c.skuId === line.skuId
                              ? { ...c, quantity: Math.max(1, c.quantity - 1) }
                              : c
                          )
                        )
                      }
                    >
                      -
                    </Button>
                    <span className="w-8 text-center text-xs font-bold">{line.quantity}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 w-7 p-0 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((c) =>
                            c.skuId === line.skuId
                              ? { ...c, quantity: Math.min(c.maxStock, c.quantity + 1) }
                              : c
                          )
                        )
                      }
                    >
                      +
                    </Button>
                  </div>

                  <CurrencyInput
                    value={line.unitPrice}
                    onValueChange={(val) =>
                      setCart((prev) =>
                        prev.map((c) => (c.skuId === line.skuId ? { ...c, unitPrice: val } : c))
                      )
                    }
                    className="w-28 h-7 text-right text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />

                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 w-20 text-right">
                    {formatCurrencyBRL(line.unitPrice * line.quantity)}
                  </span>
                </div>
              </div>
              );
            })}
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-400">Subtotal</span>
            <span className="font-semibold text-slate-900 dark:text-white">{formatCurrencyBRL(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-400">Desconto</span>
            <CurrencyInput
              value={discount}
              onValueChange={(v) => setDiscount(Math.min(subtotal, v))}
              className="w-28 h-8 text-right text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-base font-bold">
            <span>TOTAL</span>
            <span className="text-emerald-700 dark:text-emerald-400">{formatCurrencyBRL(total)}</span>
          </div>

          <Button
            type="button"
            disabled={cart.length === 0}
            onClick={openPaymentModal}
            className="w-full h-11 bg-emerald-700 dark:bg-emerald-600 hover:bg-emerald-800 dark:hover:bg-emerald-500 text-white font-bold disabled:bg-slate-200 disabled:text-slate-600 disabled:opacity-100 dark:disabled:bg-emerald-600 dark:disabled:text-white dark:disabled:opacity-50"
          >
            <CreditCard className="w-4 h-4 mr-2" />
            Pagamento e Finalizar (F4)
          </Button>
        </div>
      </div>

      {/* Camera Scanner */}
      {isScannerOpen && (
        <CameraBarcodeScanner
          onDetected={handleBarcodeMatch}
          onClose={() => setIsScannerOpen(false)}
        />
      )}

      {/* Split Payment Modal */}
      {isPayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pagamento Múltiplo / Finalizar</h3>
              <button type="button" onClick={() => setIsPayOpen(false)} className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFinishSale} className="p-5 space-y-4 text-xs">
              {payError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-800 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{payError}</span>
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block">Total da Venda</span>
                  <strong className="text-lg text-slate-900 dark:text-white">{formatCurrencyBRL(total)}</strong>
                </div>
                <div className="text-right">
                  {remaining > 0 ? (
                    <>
                      <span className="text-amber-700 dark:text-amber-400 block">Falta Informar</span>
                      <strong className="text-base text-amber-700 dark:text-amber-400">
                        {formatCurrencyBRL(remaining)}
                      </strong>
                    </>
                  ) : (
                    <>
                      <span className="text-emerald-700 dark:text-emerald-400 block">Troco</span>
                      <strong className="text-base text-emerald-700 dark:text-emerald-400">
                        {formatCurrencyBRL(changeAmount)}
                      </strong>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <div className="space-y-1">
                  <Label className="text-xs text-slate-700 dark:text-slate-300">Forma</Label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-900 dark:text-white"
                  >
                    {PAYMENT_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-700 dark:text-slate-300">Valor</Label>
                  <CurrencyInput
                    value={payAmount}
                    onValueChange={setPayAmount}
                    className="h-9 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <Button type="button" variant="secondary" className="h-9 border border-slate-300 dark:border-transparent" onClick={handleAddPaymentLine}>
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Adicionar
                </Button>
              </div>

              {payments.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                  {payments.map((p, idx) => (
                    <div key={`${p.method}-${idx}`} className="flex items-center justify-between px-3 py-2">
                      <span>{PAYMENT_OPTIONS.find((o) => o.value === p.method)?.label || p.method}</span>
                      <div className="flex items-center gap-2">
                        <strong>{formatCurrencyBRL(p.amount)}</strong>
                        <button
                          type="button"
                          onClick={() =>
                            setPayments((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-700 dark:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs text-slate-700 dark:text-slate-300">Cliente (Opcional)</Label>
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="h-9 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-700 dark:text-slate-300">CPF / CNPJ na Nota</Label>
                  <Input
                    value={customerDoc}
                    onChange={(e) => setCustomerDoc(e.target.value)}
                    className="h-9 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <Button type="button" variant="ghost" onClick={() => setIsPayOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  isLoading={isFinalizing}
                  className="bg-emerald-700 dark:bg-emerald-600 hover:bg-emerald-800 dark:hover:bg-emerald-500 text-white font-bold"
                >
                  Confirmar Venda {isOnline ? '' : '(Offline)'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Completed Sale Receipt Modal */}
      {completedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-md rounded-2xl p-6 space-y-4 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Venda Concluída — {completedReceipt.receipt.saleNumber}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {completedReceipt.isOffline
                  ? 'Salva localmente na fila offline para sincronização automática.'
                  : 'Baixa no estoque e NFC-e emitida com sucesso.'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs flex justify-between">
              <span>Total</span>
              <strong className="text-emerald-700 dark:text-emerald-400">
                {formatCurrencyBRL(completedReceipt.receipt.total)}
              </strong>
            </div>
            <div className="flex justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                onClick={() => openPrintableThermalReceipt(completedReceipt.receipt)}
              >
                <Printer className="w-4 h-4 mr-1.5" />
                Imprimir Cupom 80mm
              </Button>
              <Button type="button" onClick={() => setCompletedReceipt(null)}>
                Nova Venda
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
