'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/stores/authStore';
import { useTenantStore } from '@/lib/stores/tenantStore';
import { EmailResultDialog } from '@/components/orders/EmailResultDialog';
import { printAddressLabel } from '@/lib/utils/addressLabel';
import { canOperateBranch } from '@/lib/utils/branches';
import { ecommerceApi } from '@/lib/api/ecommerce';
import { budgetsApi } from '@/lib/api/budgets';
import { fairEventsApi } from '@/lib/api/events';
import { posApi } from '@/lib/api/pos';
import { authApi } from '@/lib/api/auth';
import { fiscalApi } from '@/lib/api/fiscal';
import { datePlusDays, formatCurrencyBRL, formatDate } from '@/lib/utils/formatters';
import type { CorporateBudget, EmailResult, Order, OrderPayment } from '@/types/ecommerce';
import type { FairEventDetail } from '@/types/events';
import type { PosSale } from '@/types/pos';
import type { FiscalInvoice } from '@/types/fiscal';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { apiErrorStatus } from '@/lib/utils/apiError';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { TableCardSkeleton } from '@/components/ui/skeleton';
import {
  AlertTriangle,
  Ban,
  Barcode,
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Globe,
  Mail,
  Package,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Store,
  Truck,
  X,
} from 'lucide-react';

type OrderChannelType = 'ONLINE' | 'BALCAO' | 'EVENTO_FEIRA' | 'REPRESENTANTE_COMERCIAL';

type ShippingLifecycleStatus =
  | 'ORCAMENTO'
  | 'AGUARDANDO_APROVACAO'
  | 'APROVADO_A_FATURAR'
  | 'AGUARDANDO_ENVIO'
  | 'ENVIADO'
  | 'ENTREGUE'
  | 'RETIRADO_BALCAO'
  | 'ENTREGUE_EVENTO'
  | 'CANCELADO';

type FinancialPaymentStatus =
  | 'AGUARDANDO_FATURAMENTO'
  | 'PENDENTE'
  | 'VENCIDO'
  | 'PAGO'
  | 'CANCELADO';

interface UnifiedOrderRecord {
  uid: string;
  channel: OrderChannelType;
  code: string;
  createdAt: string;
  customerName: string;
  customerSubtitle: string;
  totalAmount: number;
  shippingStatus: ShippingLifecycleStatus;
  paymentStatus: FinancialPaymentStatus;
  paymentMethodLabel: string;
  dueDate?: string | null;
  trackingCode?: string | null;
  sourceLabel?: string;
  itemsSummary: Array<{
    title: string;
    skuCode: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  orderRef?: Order;
  budgetRef?: CorporateBudget;
  posSaleRef?: PosSale;
  eventRef?: { id: string; name: string; code: string };
}

const CHANNEL_LABELS: Record<OrderChannelType, string> = {
  ONLINE: 'Online',
  BALCAO: 'Balcão (PDV)',
  EVENTO_FEIRA: 'Evento / Feira',
  REPRESENTANTE_COMERCIAL: 'Representante Comercial',
};

const SHIPPING_LABELS: Record<ShippingLifecycleStatus, string> = {
  ORCAMENTO: 'Orçamento',
  AGUARDANDO_APROVACAO: 'Aguardando Aprovação',
  APROVADO_A_FATURAR: 'Aprovado (Faturar)',
  AGUARDANDO_ENVIO: 'Aguardando Envio',
  ENVIADO: 'Enviado',
  ENTREGUE: 'Entregue',
  RETIRADO_BALCAO: 'Retirado no Balcão',
  ENTREGUE_EVENTO: 'Entregue no Evento',
  CANCELADO: 'Cancelado / Rejeitado',
};

const PAYMENT_LABELS: Record<FinancialPaymentStatus, string> = {
  AGUARDANDO_FATURAMENTO: 'Aguardando Faturamento',
  PENDENTE: 'Pendente',
  VENCIDO: 'Vencido',
  PAGO: 'Pago',
  CANCELADO: 'Cancelado',
};

function getChannelBadge(channel: OrderChannelType) {
  switch (channel) {
    case 'ONLINE':
      return (
        <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[10px] gap-1">
          <Globe className="w-3 h-3" />
          Online
        </Badge>
      );
    case 'BALCAO':
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] gap-1">
          <Store className="w-3 h-3" />
          Balcão
        </Badge>
      );
    case 'EVENTO_FEIRA':
      return (
        <Badge className="bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30 text-[10px] gap-1">
          <CalendarCheck className="w-3 h-3" />
          Evento / Feira
        </Badge>
      );
    case 'REPRESENTANTE_COMERCIAL':
      return (
        <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[10px] gap-1">
          <Briefcase className="w-3 h-3" />
          Representante Comercial
        </Badge>
      );
  }
}

function getShippingBadge(status: ShippingLifecycleStatus) {
  switch (status) {
    case 'ENTREGUE':
    case 'RETIRADO_BALCAO':
    case 'ENTREGUE_EVENTO':
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
          {SHIPPING_LABELS[status]}
        </Badge>
      );
    case 'ENVIADO':
      return (
        <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[10px]">
          {SHIPPING_LABELS[status]}
        </Badge>
      );
    case 'APROVADO_A_FATURAR':
    case 'AGUARDANDO_APROVACAO':
    case 'AGUARDANDO_ENVIO':
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]">
          {SHIPPING_LABELS[status]}
        </Badge>
      );
    case 'CANCELADO':
      return (
        <Badge variant="destructive" className="text-[10px]">
          {SHIPPING_LABELS[status]}
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="text-[10px]">
          {SHIPPING_LABELS[status]}
        </Badge>
      );
  }
}

function getPaymentBadge(status: FinancialPaymentStatus) {
  switch (status) {
    case 'PAGO':
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
          Pago
        </Badge>
      );
    case 'VENCIDO':
      return (
        <Badge variant="destructive" className="text-[10px]">
          Boleto Vencido
        </Badge>
      );
    case 'PENDENTE':
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]">
          Pendente
        </Badge>
      );
    case 'CANCELADO':
      return (
        <Badge variant="destructive" className="text-[10px]">
          Cancelado
        </Badge>
      );
    default:
      return (
        <Badge variant="secondary" className="text-[10px]">
          {PAYMENT_LABELS[status]}
        </Badge>
      );
  }
}

function resolveOrderPaymentState(order: Order): {
  status: FinancialPaymentStatus;
  dueDate?: string | null;
  primaryPayment?: OrderPayment;
  methodLabel: string;
} {
  const primary = order.payments?.[0];
  if (order.status === 'CANCELADO') {
    return {
      status: 'CANCELADO',
      dueDate: primary?.boletoDueDate,
      primaryPayment: primary,
      methodLabel: primary?.paymentMethod || '-',
    };
  }
  const hasPaid =
    order.status === 'PAGO' ||
    Boolean(order.paidAt) ||
    (order.payments || []).some((p) => p.status === 'PAGO');
  if (hasPaid) {
    return {
      status: 'PAGO',
      dueDate: primary?.boletoDueDate,
      primaryPayment: primary,
      methodLabel: primary?.paymentMethod || 'Confirmado',
    };
  }
  const dueStr = primary?.boletoDueDate;
  if (dueStr) {
    const dueMs = new Date(`${dueStr.slice(0, 10)}T23:59:59`).getTime();
    if (!Number.isNaN(dueMs) && dueMs < Date.now()) {
      return {
        status: 'VENCIDO',
        dueDate: dueStr,
        primaryPayment: primary,
        methodLabel: primary?.paymentMethod || 'BOLETO',
      };
    }
  }
  return {
    status: 'PENDENTE',
    dueDate: dueStr,
    primaryPayment: primary,
    methodLabel: primary?.paymentMethod || 'Aguardando pagamento',
  };
}

function resolveOrderShippingState(order: Order): ShippingLifecycleStatus {
  switch (order.status) {
    case 'ENTREGUE':
      return 'ENTREGUE';
    case 'ENVIADO':
      return 'ENVIADO';
    case 'CANCELADO':
      return 'CANCELADO';
    default:
      return 'AGUARDANDO_ENVIO';
  }
}

export default function UnifiedOrdersAdminPage() {
  const [records, setRecords] = useState<UnifiedOrderRecord[]>([]);
  const [invoices, setInvoices] = useState<FiscalInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [channelFilter, setChannelFilter] = useState<'ALL' | OrderChannelType>('ALL');
  const [shippingFilter, setShippingFilter] = useState<'ALL' | ShippingLifecycleStatus>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | FinancialPaymentStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Selected detail modal
  const [detailUid, setDetailUid] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Dispatch modal
  const [shipTarget, setShipTarget] = useState<Order | null>(null);
  const [trackingCode, setTrackingCode] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [shippingSubmitting, setShippingSubmitting] = useState(false);

  // Cancel order modal
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelingSubmitting, setCancelingSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [refundedOutside, setRefundedOutside] = useState(false);
  useEffect(() => {
    setCancelError(null);
    setRefundedOutside(false);
  }, [cancelTarget]);

  // Editable Boleto / Invoice modal
  const [boletoModal, setBoletoModal] = useState<
    | { mode: 'INVOICE_BUDGET'; budget: CorporateBudget }
    | { mode: 'ORDER_BOLETO'; order: Order }
    | null
  >(null);
  const [boletoDueDays, setBoletoDueDays] = useState(30);
  const [boletoDueDate, setBoletoDueDate] = useState(datePlusDays(30));
  const [boletoSubmitting, setBoletoSubmitting] = useState(false);

  const [emailResult, setEmailResult] = useState<EmailResult | null>(null);
  const storeName = useTenantStore((s) => s.tenantInfo?.name) ?? '';

  // Busy actions
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [emittingNfeOrderId, setEmittingNfeOrderId] = useState<string | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    const failed = new Set<string>();
    const orElse = <T, F>(label: string, request: Promise<T>, empty: F): Promise<T | F> =>
      request.catch((err: unknown) => {
        // 403: a pessoa não tem acesso a essa parte; não é falha
        if (apiErrorStatus(err) !== 403) failed.add(label);
        return empty;
      });
    try {
      const [orderList, budgetList, eventSummaries, companyList, invoiceList] = await Promise.all([
        orElse('pedidos da loja', ecommerceApi.listOrders(0, 200), [] as Order[]),
        orElse('orçamentos', budgetsApi.listBudgets(0, 100), [] as CorporateBudget[]),
        orElse('vendas dos eventos', fairEventsApi.listEvents(), []),
        orElse('vendas do balcão', authApi.getCompanies(), []),
        orElse('notas fiscais', fiscalApi.listInvoices(0, 100), [] as FiscalInvoice[]),
      ]);

      const safeOrders = Array.isArray(orderList) ? orderList : [];
      const safeBudgets = Array.isArray(budgetList) ? budgetList : [];
      const safeEvents = Array.isArray(eventSummaries) ? eventSummaries : [];
      const safeCompanies = Array.isArray(companyList) ? companyList : [];
      setInvoices(Array.isArray(invoiceList) ? invoiceList : []);

      // Load event details in parallel to collect all fair event sales
      const eventDetails = await Promise.all(
        safeEvents.map((ev) => orElse('vendas dos eventos', fairEventsApi.getEventDetail(ev.id), null))
      );

      const eventCompanyIds = new Set<string>(safeEvents.map((e) => e.companyId));
      const eventSaleNumbers = new Set<string>();
      const eventSaleIds = new Set<string>();
      const unified: UnifiedOrderRecord[] = [];

      // Map budgets by invoicedOrderId to correlate Commercial Rep orders cleanly
      const budgetByOrderId = new Map<string, CorporateBudget>();
      for (const b of safeBudgets) {
        if (b.invoicedOrderId) {
          budgetByOrderId.set(b.invoicedOrderId, b);
        }
      }

      // 1. Orders (Online + Representante Comercial faturados)
      for (const order of safeOrders) {
        const linkedBudget = budgetByOrderId.get(order.id);
        const isCommercialRep =
          Boolean(linkedBudget) ||
          order.orderNumber.startsWith('PED-FAT-') ||
          order.status === 'FATURADO_A_PRAZO' ||
          (order.payments || []).some((p) => p.paymentMethod === 'FATURAMENTO_A_PRAZO');

        const payState = resolveOrderPaymentState(order);
        const shipState = resolveOrderShippingState(order);

        unified.push({
          uid: `order-${order.id}`,
          channel: isCommercialRep ? 'REPRESENTANTE_COMERCIAL' : 'ONLINE',
          code: linkedBudget
            ? `${order.orderNumber} (${linkedBudget.budgetNumber})`
            : order.orderNumber,
          createdAt: order.createdAt,
          customerName: order.customerName,
          customerSubtitle: order.customerEmail || order.customerDocument,
          totalAmount: order.totalAmount,
          shippingStatus: shipState,
          paymentStatus: payState.status,
          paymentMethodLabel: payState.methodLabel,
          dueDate: payState.dueDate,
          trackingCode: order.trackingCode,
          sourceLabel: isCommercialRep
            ? order.orderType === 'CONSIGNADA'
              ? 'Venda consignada'
              : 'Venda a prazo'
            : order.orderType === 'DOACAO'
              ? 'Doação'
              : order.shippingService || 'Loja Virtual',
          itemsSummary: (order.items || []).map((it) => ({
            title: it.productTitle,
            skuCode: it.skuCode,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            total: it.total,
          })),
          orderRef: order,
          budgetRef: linkedBudget,
        });
      }

      // 2. Budgets not yet converted into orders in safeOrders (Orçamento / Aprovação / Rejeitado)
      const loadedOrderIds = new Set(safeOrders.map((o) => o.id));
      for (const b of safeBudgets) {
        if (b.invoicedOrderId && loadedOrderIds.has(b.invoicedOrderId)) {
          continue;
        }
        let shipStatus: ShippingLifecycleStatus = 'ORCAMENTO';
        let payStatus: FinancialPaymentStatus = 'AGUARDANDO_FATURAMENTO';
        if (b.status === 'AGUARDANDO_APROVACAO') shipStatus = 'AGUARDANDO_APROVACAO';
        else if (b.status === 'APROVADO') shipStatus = 'APROVADO_A_FATURAR';
        else if (b.status === 'REJEITADO' || b.status === 'CANCELADO') {
          shipStatus = 'CANCELADO';
          payStatus = 'CANCELADO';
        }

        unified.push({
          uid: `budget-${b.id}`,
          channel: 'REPRESENTANTE_COMERCIAL',
          code: b.budgetNumber,
          createdAt: b.createdAt,
          customerName: b.corporateName,
          customerSubtitle: `${b.contactName} • ${b.contactEmail}`,
          totalAmount: b.totalAmount,
          shippingStatus: shipStatus,
          paymentStatus: payStatus,
          paymentMethodLabel: `A prazo (${b.paymentTermsDays || 30}d)`,
          dueDate: b.dueDate,
          sourceLabel: b.saleType === 'CONSIGNADA' ? 'Orçamento de venda consignada' : 'Orçamento de venda a prazo',
          itemsSummary: (b.items || []).map((it) => ({
            title: it.productTitle,
            skuCode: it.skuCode,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            total: it.total,
          })),
          budgetRef: b,
        });
      }

      // 3. Fair / Event sales
      for (const evDetail of eventDetails) {
        if (!evDetail) continue;
        for (const sale of evDetail.sales || []) {
          eventSaleIds.add(sale.id);
          eventSaleNumbers.add(sale.saleNumber);
          const isCanceled = sale.status === 'CANCELADA';
          const methods = (sale.payments || []).map((p) => p.paymentMethod).join(' + ') || 'PDV';
          unified.push({
            uid: `event-sale-${sale.id}`,
            channel: 'EVENTO_FEIRA',
            code: sale.saleNumber,
            createdAt: sale.createdAt,
            customerName: sale.customerName || 'Cliente no Evento',
            customerSubtitle: sale.customerCpfCnpj || evDetail.name,
            totalAmount: sale.total,
            shippingStatus: isCanceled ? 'CANCELADO' : 'ENTREGUE_EVENTO',
            paymentStatus: isCanceled ? 'CANCELADO' : 'PAGO',
            paymentMethodLabel: methods,
            sourceLabel: `${evDetail.name} (${evDetail.companyCode})`,
            itemsSummary: (sale.items || []).map((it) => ({
              title: it.title,
              skuCode: it.skuCode,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              total: it.subtotal,
            })),
            eventRef: { id: evDetail.id, name: evDetail.name, code: evDetail.companyCode },
          });
        }
      }

      // 4. Counter POS sales (filiais físicas fora de stands de evento)
      const storeCompanies = safeCompanies.filter(
        (c) => !eventCompanyIds.has(c.id) && canOperateBranch(useAuthStore.getState().user, c.id)
      );
      const posLists = await Promise.all(
        storeCompanies.map((comp) =>
          orElse(
            'vendas do balcão',
            posApi.listSales({ companyId: comp.id, page: 0, size: 100 }),
            [] as PosSale[]
          )
        )
      );
      for (let i = 0; i < storeCompanies.length; i += 1) {
        const comp = storeCompanies[i];
        const sales = Array.isArray(posLists[i]) ? posLists[i] : [];
        for (const sale of sales) {
          if (eventSaleIds.has(sale.id) || eventSaleNumbers.has(sale.saleNumber)) continue;
          const isCanceled = sale.status === 'CANCELADA';
          const methods = (sale.payments || []).map((p) => p.paymentMethod).join(' + ') || 'PDV';
          unified.push({
            uid: `pos-sale-${sale.id}`,
            channel: 'BALCAO',
            code: sale.saleNumber,
            createdAt: sale.createdAt,
            customerName: sale.customerName || 'Consumidor Balcão',
            customerSubtitle: sale.customerCpfCnpj || comp.name,
            totalAmount: sale.total,
            shippingStatus: isCanceled ? 'CANCELADO' : 'RETIRADO_BALCAO',
            paymentStatus: isCanceled ? 'CANCELADO' : 'PAGO',
            paymentMethodLabel: methods,
            sourceLabel: comp.name,
            itemsSummary: (sale.items || []).map((it) => ({
              title: it.title,
              skuCode: it.skuCode,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              total: it.subtotal,
            })),
            posSaleRef: sale,
          });
        }
      }

      unified.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setRecords(unified);
    } finally {
      setLoadError(
        failed.size > 0
          ? `Não foi possível carregar: ${[...failed].join(', ')}. A lista e os totais abaixo estão incompletos.`
          : null
      );
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const invoiceByOrderId = useMemo(() => {
    const map = new Map<string, FiscalInvoice>();
    for (const inv of invoices) {
      if (inv.orderId && inv.status !== 'CANCELADA') {
        map.set(inv.orderId, inv);
      }
    }
    return map;
  }, [invoices]);

  const detailRecord = useMemo(
    () => (detailUid ? records.find((r) => r.uid === detailUid) || null : null),
    [records, detailUid]
  );

  const stats = useMemo(() => {
    const channelCounts: Record<OrderChannelType, number> = {
      ONLINE: 0,
      BALCAO: 0,
      EVENTO_FEIRA: 0,
      REPRESENTANTE_COMERCIAL: 0,
    };
    let pendingLogistics = 0;
    let pendingPayments = 0;
    let paidRevenue = 0;

    for (const r of records) {
      channelCounts[r.channel] += 1;
      if (
        r.shippingStatus === 'AGUARDANDO_ENVIO' ||
        r.shippingStatus === 'AGUARDANDO_APROVACAO' ||
        r.shippingStatus === 'APROVADO_A_FATURAR'
      ) {
        pendingLogistics += 1;
      }
      if (r.paymentStatus === 'PENDENTE' || r.paymentStatus === 'VENCIDO') {
        pendingPayments += 1;
      }
      if (r.paymentStatus === 'PAGO') {
        paidRevenue += r.totalAmount || 0;
      }
    }

    return {
      total: records.length,
      channelCounts,
      pendingLogistics,
      pendingPayments,
      paidRevenue,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((r) => {
      if (channelFilter !== 'ALL' && r.channel !== channelFilter) return false;
      if (shippingFilter !== 'ALL' && r.shippingStatus !== shippingFilter) return false;
      if (paymentFilter !== 'ALL' && r.paymentStatus !== paymentFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerSubtitle.toLowerCase().includes(q) ||
        (r.sourceLabel || '').toLowerCase().includes(q) ||
        (r.trackingCode || '').toLowerCase().includes(q)
      );
    });
  }, [records, channelFilter, shippingFilter, paymentFilter, searchTerm]);

  const {
    page: ordersPage,
    setPage: setOrdersPage,
    pageSize: ordersPageSize,
    setPageSize: setOrdersPageSize,
    totalItems: ordersTotalItems,
    totalPages: ordersTotalPages,
    paginatedItems: paginatedOrders,
  } = usePagination(filteredRecords, 20);

  const openBoletoForBudget = (b: CorporateBudget) => {
    const days = b.paymentTermsDays && b.paymentTermsDays > 0 ? b.paymentTermsDays : 30;
    const due = b.dueDate && b.dueDate.length >= 10 ? b.dueDate.slice(0, 10) : datePlusDays(days);
    setBoletoDueDays(days);
    setBoletoDueDate(due);
    setBoletoModal({ mode: 'INVOICE_BUDGET', budget: b });
  };

  const openBoletoForOrder = (order: Order) => {
    const currentDue = order.payments?.[0]?.boletoDueDate;
    setBoletoDueDays(30);
    setBoletoDueDate(
      currentDue && currentDue.length >= 10 ? currentDue.slice(0, 10) : datePlusDays(30)
    );
    setBoletoModal({ mode: 'ORDER_BOLETO', order });
  };

  const handleSubmitBoletoModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boletoModal) return;
    setBoletoSubmitting(true);
    setFeedback(null);
    try {
      if (boletoModal.mode === 'INVOICE_BUDGET') {
        await budgetsApi.invoiceBudget(boletoModal.budget.id, {
          dueDays: boletoDueDays,
          dueDate: boletoDueDate || undefined,
        });
        setFeedback({
          type: 'success',
          text: `Orçamento ${boletoModal.budget.budgetNumber} faturado! Pedido criado pronto para envio e boleto gerado com vencimento em ${formatDate(boletoDueDate)}.`,
        });
      } else {
        await ecommerceApi.generateOrderBoleto(boletoModal.order.id, {
          dueDays: boletoDueDays,
          dueDate: boletoDueDate || undefined,
        });
        setFeedback({
          type: 'success',
          text: `Boleto do pedido ${boletoModal.order.orderNumber} gerado com vencimento para ${formatDate(boletoDueDate)}.`,
        });
      }
      setBoletoModal(null);
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Erro ao gerar boleto.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setBoletoSubmitting(false);
    }
  };

  const handleBudgetSubmitApproval = async (b: CorporateBudget, uid: string) => {
    setBusyUid(uid);
    setFeedback(null);
    try {
      await budgetsApi.submitBudget(b.id);
      setFeedback({
        type: 'success',
        text: `Orçamento ${b.budgetNumber} enviado para aprovação.`,
      });
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Erro ao submeter orçamento.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setBusyUid(null);
    }
  };

  const handleBudgetApprove = async (b: CorporateBudget, uid: string) => {
    setBusyUid(uid);
    setFeedback(null);
    try {
      await budgetsApi.approveBudget(b.id);
      setFeedback({
        type: 'success',
        text: `Orçamento ${b.budgetNumber} aprovado! Agora gere o pedido & boleto para liberar o envio.`,
      });
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Não foi possível aprovar o orçamento (verifique pendências de inadimplência do CNPJ).';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmPayment = async (order: Order, uid: string) => {
    setBusyUid(uid);
    setFeedback(null);
    try {
      await ecommerceApi.confirmOrderPayment(order.id);
      setFeedback({
        type: 'success',
        text: `Pagamento do pedido ${order.orderNumber} confirmado (status de envio preservado).`,
      });
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Erro ao confirmar pagamento.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setBusyUid(null);
    }
  };

  const handleShipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shipTarget || !trackingCode.trim()) return;
    setShippingSubmitting(true);
    setFeedback(null);
    try {
      const updated = await ecommerceApi.shipOrder(shipTarget.id, {
        trackingCode: trackingCode.trim(),
        trackingUrl: trackingUrl.trim() || undefined,
      });
      setShipTarget(null);
      setTrackingCode('');
      setTrackingUrl('');
      if (updated.boletoEmail) setEmailResult(updated.boletoEmail);
      setFeedback({
        type: 'success',
        text: `Pedido ${updated.orderNumber} despachado com rastreio ${updated.trackingCode}.`,
      });
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Não foi possível despachar o pedido.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setShippingSubmitting(false);
    }
  };

  const handleSendBoletoEmail = async (order: Order, uid: string) => {
    setBusyUid(uid);
    setFeedback(null);
    try {
      setEmailResult(await ecommerceApi.sendBoletoEmail(order.id));
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Não foi possível preparar o e-mail do boleto.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeliverOrder = async (order: Order, uid: string) => {
    setBusyUid(uid);
    setFeedback(null);
    try {
      await ecommerceApi.deliverOrder(order.id);
      setFeedback({
        type: 'success',
        text: `Entrega do pedido ${order.orderNumber} confirmada.`,
      });
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Erro ao confirmar entrega.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setBusyUid(null);
    }
  };

  const handleCancelOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || !cancelReason.trim()) return;
    setCancelingSubmitting(true);
    setFeedback(null);
    setCancelError(null);
    try {
      const canceled = await ecommerceApi.cancelOrder(
        cancelTarget.id,
        cancelReason.trim(),
        refundedOutside
      );
      const refunded = canceled.payments.some((p) => p.status === 'ESTORNADO');
      const stillPaid = canceled.payments.some((p) => p.status === 'PAGO');
      setCancelTarget(null);
      setCancelReason('');
      setFeedback({
        type: 'success',
        text:
          `Pedido ${cancelTarget.orderNumber} cancelado e estoque devolvido.` +
          (refunded ? ' O valor foi estornado pelo Pagar.me.' : '') +
          (stillPaid && !refundedOutside
            ? ' O estorno não foi concluído automaticamente: confira no painel do Pagar.me se é preciso devolver o valor.'
            : ''),
      });
      await loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Erro ao cancelar pedido.';
      setCancelError(msg);
    } finally {
      setCancelingSubmitting(false);
    }
  };

  const handleEmitNfe = async (order: Order) => {
    setEmittingNfeOrderId(order.id);
    setFeedback(null);
    try {
      const created = await fiscalApi.emitNfeForOrder(order.id, { series: 1 });
      setInvoices((prev) => [created, ...prev]);
      setFeedback({
        type: 'success',
        text: `NF-e #${created.invoiceNumber} emitida para ${order.orderNumber}.`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Erro ao emitir NF-e.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setEmittingNfeOrderId(null);
    }
  };

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ShoppingBag className="w-7 h-7 text-primary" />
            Gestão Unificada de Pedidos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Loja Online, Balcão (PDV), Eventos / Feiras e Representante Comercial — com status de
            envio e pagamento independentes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/budgets">
            <Button variant="secondary" size="sm">
              <Plus className="w-4 h-4 mr-1.5" />
              Novo Orçamento Representante
            </Button>
          </Link>
          <Button variant="outline" size="sm" onClick={loadAll} isLoading={isLoading}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Atualizar
          </Button>
        </div>
      </div>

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
            <span className="text-xs text-muted-foreground">Total Consolidado</span>
            <div className="text-2xl font-extrabold text-foreground mt-1">{stats.total}</div>
            <span className="text-[11px] text-muted-foreground">
              {stats.channelCounts.ONLINE} Online • {stats.channelCounts.BALCAO} Balcão •{' '}
              {stats.channelCounts.EVENTO_FEIRA} Evento •{' '}
              {stats.channelCounts.REPRESENTANTE_COMERCIAL} Rep.
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Aguardando Envio / Fluxo</span>
            <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">
              {stats.pendingLogistics}
            </div>
            <span className="text-[11px] text-muted-foreground">
              Separação, aprovação ou despacho
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Pagamentos Pendentes</span>
            <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
              {stats.pendingPayments}
            </div>
            <span className="text-[11px] text-muted-foreground">
              Boletos a prazo, PIX ou aguardando
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-muted-foreground">Receita Paga Confirmada</span>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
              {formatCurrencyBRL(stats.paidRevenue)}
            </div>
            <span className="text-[11px] text-muted-foreground">
              Pedidos e vendas quitados
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Channel Tabs + Filters */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={channelFilter === 'ALL' ? 'default' : 'outline'}
              className="h-8 text-xs"
              onClick={() => setChannelFilter('ALL')}
            >
              Todos ({stats.total})
            </Button>
            {(['ONLINE', 'BALCAO', 'EVENTO_FEIRA', 'REPRESENTANTE_COMERCIAL'] as const).map(
              (ch) => (
                <Button
                  key={ch}
                  size="sm"
                  variant={channelFilter === ch ? 'default' : 'outline'}
                  className="h-8 text-xs"
                  onClick={() => setChannelFilter(ch)}
                >
                  {CHANNEL_LABELS[ch]} ({stats.channelCounts[ch]})
                </Button>
              )
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="relative md:col-span-6">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar pedido, orçamento, cliente, evento, documento ou rastreio..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <select
              value={shippingFilter}
              onChange={(e) =>
                setShippingFilter(e.target.value as 'ALL' | ShippingLifecycleStatus)
              }
              aria-label="Filtrar por status de envio"
              className="md:col-span-3 h-9 rounded-md border border-input bg-card px-2.5 text-xs"
            >
              <option value="ALL">Status Envio: Todos</option>
              {(Object.keys(SHIPPING_LABELS) as ShippingLifecycleStatus[]).map((st) => (
                <option key={st} value={st}>
                  {SHIPPING_LABELS[st]}
                </option>
              ))}
            </select>

            <select
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(e.target.value as 'ALL' | FinancialPaymentStatus)
              }
              aria-label="Filtrar por status de pagamento"
              className="md:col-span-3 h-9 rounded-md border border-input bg-card px-2.5 text-xs"
            >
              <option value="ALL">Status Pagamento: Todos</option>
              {(Object.keys(PAYMENT_LABELS) as FinancialPaymentStatus[]).map((st) => (
                <option key={st} value={st}>
                  {PAYMENT_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Unified Orders Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <TableCardSkeleton rows={8} columns={7} />
          ) : filteredRecords.length === 0 ? (
            <div className="p-12 text-center text-xs text-muted-foreground">
              Nenhum pedido encontrado para os filtros aplicados.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                  <th className="py-3 px-4 font-semibold">Pedido / Data</th>
                  <th className="py-3 px-4 font-semibold">Tipo de Pedido</th>
                  <th className="py-3 px-4 font-semibold">Cliente</th>
                  <th className="py-3 px-4 font-semibold">Total</th>
                  <th className="py-3 px-4 font-semibold">Status de Envio</th>
                  <th className="py-3 px-4 font-semibold">Status de Pagamento</th>
                  <th className="py-3 px-4 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedOrders.map((rec) => {
                  const ord = rec.orderRef;
                  const bud = rec.budgetRef;
                  const inv = ord ? invoiceByOrderId.get(ord.id) : undefined;
                  const isBusy = busyUid === rec.uid;

                  const canShip =
                    ord &&
                    (ord.status === 'PAGO' ||
                      ord.status === 'FATURADO_A_PRAZO' ||
                      ord.status === 'EM_SEPARACAO');
                  const canDeliver = ord && ord.status === 'ENVIADO';
                  const canManageBoleto =
                    ord &&
                    ord.status !== 'CANCELADO' &&
                    (rec.paymentStatus === 'PENDENTE' || rec.paymentStatus === 'VENCIDO') &&
                    (rec.channel === 'REPRESENTANTE_COMERCIAL' ||
                      ord.payments?.some(
                        (p) =>
                          p.paymentMethod === 'BOLETO' ||
                          p.paymentMethod === 'FATURAMENTO_A_PRAZO'
                      ));
                  const canConfirmPayment =
                    ord &&
                    ord.status !== 'CANCELADO' &&
                    (rec.paymentStatus === 'PENDENTE' || rec.paymentStatus === 'VENCIDO');

                  return (
                    <tr key={rec.uid} className="hover:bg-muted/20">
                      <td className="py-3 px-4 align-top">
                        <div className="font-mono font-bold text-foreground">{rec.code}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatDate(rec.createdAt, true)}
                        </div>
                        {inv && (
                          <Badge variant="outline" className="mt-1 text-[10px] font-mono">
                            NF-e #{inv.invoiceNumber}
                          </Badge>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top space-y-1">
                        <div>{getChannelBadge(rec.channel)}</div>
                        {rec.sourceLabel && (
                          <div className="text-[11px] text-muted-foreground truncate max-w-[190px]">
                            {rec.sourceLabel}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-foreground">{rec.customerName}</div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                          {rec.customerSubtitle}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top font-bold text-foreground whitespace-nowrap">
                        {formatCurrencyBRL(rec.totalAmount)}
                      </td>

                      <td className="py-3 px-4 align-top space-y-1">
                        <div>{getShippingBadge(rec.shippingStatus)}</div>
                        {rec.trackingCode && (
                          <div className="text-[11px] font-mono text-primary">
                            Rastreio: {rec.trackingCode}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top space-y-1">
                        <div>{getPaymentBadge(rec.paymentStatus)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {rec.paymentMethodLabel}
                        </div>
                        {rec.dueDate && (
                          <div
                            className={`text-[11px] font-mono ${
                              rec.paymentStatus === 'VENCIDO'
                                ? 'text-destructive font-semibold'
                                : 'text-muted-foreground'
                            }`}
                          >
                            Venc.: {formatDate(rec.dueDate)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => setDetailUid(rec.uid)}
                          >
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            Detalhes
                          </Button>

                          {/* Representante Comercial pre-order steps */}
                          {!ord && bud?.status === 'RASCUNHO' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              isLoading={isBusy}
                              onClick={() => handleBudgetSubmitApproval(bud, rec.uid)}
                            >
                              <Send className="w-3.5 h-3.5 mr-1" />
                              Submeter
                            </Button>
                          )}

                          {!ord && bud?.status === 'AGUARDANDO_APROVACAO' && (
                            <Button
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              isLoading={isBusy}
                              onClick={() => handleBudgetApprove(bud, rec.uid)}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                              Aprovar
                            </Button>
                          )}

                          {!ord && bud?.status === 'APROVADO' && (
                            <Button
                              size="sm"
                              className="h-7 px-2 text-[11px] bg-emerald-600 hover:bg-emerald-700"
                              onClick={() => openBoletoForBudget(bud)}
                            >
                              <Barcode className="w-3.5 h-3.5 mr-1" />
                              Gerar Boleto & Pedido
                            </Button>
                          )}

                          {/* Order shipping actions */}
                          {canShip && ord && (
                            <Button
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => {
                                setShipTarget(ord);
                                setTrackingCode(ord.trackingCode || '');
                                setTrackingUrl(ord.trackingUrl || '');
                              }}
                            >
                              <Truck className="w-3.5 h-3.5 mr-1" />
                              Despachar
                            </Button>
                          )}

                          {canDeliver && ord && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 px-2 text-[11px]"
                              isLoading={isBusy}
                              onClick={() => handleDeliverOrder(ord, rec.uid)}
                            >
                              <Package className="w-3.5 h-3.5 mr-1" />
                              Entregue
                            </Button>
                          )}

                          {/* Independent Boleto / Payment actions */}
                          {canManageBoleto && ord && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => openBoletoForOrder(ord)}
                            >
                              <Barcode className="w-3.5 h-3.5 mr-1" />
                              Boleto
                            </Button>
                          )}

                          {canConfirmPayment && ord && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px] border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                              isLoading={isBusy}
                              onClick={() => handleConfirmPayment(ord, rec.uid)}
                            >
                              <CreditCard className="w-3.5 h-3.5 mr-1" />
                              Quitar
                            </Button>
                          )}

                          {rec.eventRef && (
                            <Link href="/admin/events">
                              <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px]">
                                Ver Evento
                              </Button>
                            </Link>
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
          page={ordersPage}
          totalPages={ordersTotalPages}
          totalItems={ordersTotalItems}
          pageSize={ordersPageSize}
          onPageChange={setOrdersPage}
          onPageSizeChange={setOrdersPageSize}
          pageSizeOptions={[10, 20, 50, 100]}
        />
      </Card>

      {/* Unified Detail Modal */}
      {emailResult && <EmailResultDialog result={emailResult} onClose={() => setEmailResult(null)} />}
      {detailRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {getChannelBadge(detailRecord.channel)}
                  <h2 className="text-base font-bold text-foreground font-mono">
                    {detailRecord.code}
                  </h2>
                </div>
                <p className="text-xs text-muted-foreground">
                  {detailRecord.customerName} • {formatDate(detailRecord.createdAt, true)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailUid(null)}
                aria-label="Fechar detalhes"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {/* Separated Shipping vs Payment Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-border bg-muted/30 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-primary" />
                    Status de Envio / Logística
                  </div>
                  <div>{getShippingBadge(detailRecord.shippingStatus)}</div>
                  {detailRecord.trackingCode && (
                    <div className="font-mono text-[11px] text-primary">
                      Rastreio: {detailRecord.trackingCode}
                    </div>
                  )}
                  {detailRecord.orderRef?.shippingAddressFormatted && (
                    <>
                      <p className="text-[11px] text-muted-foreground">
                        {detailRecord.orderRef.shippingAddressFormatted}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => printAddressLabel(detailRecord.orderRef!, storeName)}
                      >
                        <Printer className="w-3 h-3 mr-1" />
                        Imprimir etiqueta de endereço
                      </Button>
                    </>
                  )}
                </div>

                <div className="p-3.5 rounded-xl border border-border bg-muted/30 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-emerald-500" />
                    Status de Pagamento / Financeiro
                  </div>
                  <div className="flex items-center gap-2">
                    {getPaymentBadge(detailRecord.paymentStatus)}
                    <span className="text-muted-foreground">{detailRecord.paymentMethodLabel}</span>
                  </div>
                  {detailRecord.dueDate && (
                    <div className="font-mono text-[11px]">
                      Vencimento do Boleto: <strong>{formatDate(detailRecord.dueDate)}</strong>
                    </div>
                  )}
                  {detailRecord.orderRef &&
                    (detailRecord.paymentStatus === 'PENDENTE' ||
                      detailRecord.paymentStatus === 'VENCIDO') && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => openBoletoForOrder(detailRecord.orderRef!)}
                        >
                          <Barcode className="w-3 h-3 mr-1" />
                          Editar Vencimento / Reemitir Boleto
                        </Button>
                        {detailRecord.orderRef.payments?.some(
                          (p) => p.paymentMethod === 'FATURAMENTO_A_PRAZO' && p.status === 'PENDENTE'
                        ) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            isLoading={busyUid === detailRecord.uid}
                            onClick={() => handleSendBoletoEmail(detailRecord.orderRef!, detailRecord.uid)}
                          >
                            <Mail className="w-3 h-3 mr-1" />
                            Enviar boleto por e-mail
                          </Button>
                        )}
                        <Button
                          size="sm"
                          className="h-7 text-[11px]"
                          isLoading={busyUid === detailRecord.uid}
                          onClick={() =>
                            handleConfirmPayment(detailRecord.orderRef!, detailRecord.uid)
                          }
                        >
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Confirmar Recebimento
                        </Button>
                      </div>
                    )}
                </div>
              </div>

              {/* Fluxo Representante Comercial */}
              {detailRecord.channel === 'REPRESENTANTE_COMERCIAL' && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-2">
                  <span className="font-semibold text-foreground block">
                    Fluxo Representante Comercial (Orçamento → Aprovação → Envio • Pagamento a
                    Prazo)
                  </span>
                  <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                    {[
                      {
                        label: '1. Orçamento',
                        done: true,
                      },
                      {
                        label: '2. Aprovação',
                        done:
                          detailRecord.shippingStatus !== 'ORCAMENTO' &&
                          detailRecord.shippingStatus !== 'AGUARDANDO_APROVACAO' &&
                          detailRecord.shippingStatus !== 'CANCELADO',
                      },
                      {
                        label: '3. Pedido & Envio',
                        done:
                          detailRecord.shippingStatus === 'ENVIADO' ||
                          detailRecord.shippingStatus === 'ENTREGUE',
                      },
                      {
                        label: '4. Quitação',
                        done: detailRecord.paymentStatus === 'PAGO',
                      },
                    ].map((step) => (
                      <div
                        key={step.label}
                        className={`p-2 rounded-lg border ${
                          step.done
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-semibold'
                            : 'bg-card border-border text-muted-foreground'
                        }`}
                      >
                        {step.label}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Boleto details when present (never render raw boletoUrl text) */}
              {detailRecord.orderRef?.payments?.[0]?.boletoBarcode && (
                <div className="p-3.5 rounded-xl border border-border space-y-2">
                  <span className="font-semibold text-foreground block">
                    Dados do Boleto Bancário
                  </span>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={detailRecord.orderRef.payments[0].boletoBarcode}
                      className="h-8 font-mono text-[11px]"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() =>
                        handleCopyText(
                          detailRecord.orderRef!.payments[0].boletoBarcode || '',
                          'boleto-barcode'
                        )
                      }
                    >
                      <Copy className="w-3.5 h-3.5 mr-1" />
                      {copiedKey === 'boleto-barcode' ? 'Copiado' : 'Copiar'}
                    </Button>
                    {detailRecord.orderRef.payments[0].boletoUrl && (
                      <a
                        href={detailRecord.orderRef.payments[0].boletoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2.5 h-8 text-[11px] font-medium hover:bg-secondary/80 shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Abrir Boleto
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Items */}
              <div>
                <h3 className="font-semibold text-foreground mb-2">
                  Itens ({detailRecord.itemsSummary.length})
                </h3>
                <div className="border border-border rounded-lg divide-y divide-border">
                  {detailRecord.itemsSummary.map((item, idx) => (
                    <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-foreground">{item.title}</div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          SKU: {item.skuCode} • {item.quantity} × {formatCurrencyBRL(item.unitPrice)}
                        </div>
                      </div>
                      <span className="font-bold text-foreground">
                        {formatCurrencyBRL(item.total)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Order Fiscal / Cancel footer actions */}
              {detailRecord.orderRef && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                  <div className="flex flex-wrap gap-2">
                    {!invoiceByOrderId.get(detailRecord.orderRef.id) &&
                      detailRecord.orderRef.status !== 'CANCELADO' && (
                        <Button
                          size="sm"
                          variant="outline"
                          isLoading={emittingNfeOrderId === detailRecord.orderRef.id}
                          onClick={() => handleEmitNfe(detailRecord.orderRef!)}
                        >
                          <Receipt className="w-3.5 h-3.5 mr-1.5" />
                          Emitir NF-e Modelo 55
                        </Button>
                      )}

                    {detailRecord.orderRef.status !== 'CANCELADO' &&
                      detailRecord.orderRef.status !== 'ENTREGUE' && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            setCancelTarget(detailRecord.orderRef!);
                            setCancelReason('');
                          }}
                        >
                          <Ban className="w-3.5 h-3.5 mr-1.5" />
                          Cancelar Pedido
                        </Button>
                      )}
                  </div>

                  <span className="text-sm font-extrabold text-primary">
                    Total: {formatCurrencyBRL(detailRecord.totalAmount)}
                  </span>
                </div>
              )}

              {detailRecord.budgetRef && !detailRecord.orderRef && (
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <Link href="/admin/budgets">
                    <Button size="sm" variant="outline">
                      <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
                      Abrir no Módulo de Orçamentos
                    </Button>
                  </Link>
                  <span className="text-sm font-extrabold text-primary">
                    Total: {formatCurrencyBRL(detailRecord.totalAmount)}
                  </span>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-border flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setDetailUid(null)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Editable Boleto Modal (Representative Commercial or Pending Order) */}
      {boletoModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitBoletoModal}
            className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  {boletoModal.mode === 'INVOICE_BUDGET'
                    ? `Faturar ${boletoModal.budget.budgetNumber} & Gerar Boleto`
                    : `Gerar / Editar Boleto — ${boletoModal.order.orderNumber}`}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Defina o prazo em dias ou a data de vencimento desejada para o boleto.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBoletoModal(null)}
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Prazos Rápidos</Label>
              <div className="flex flex-wrap gap-1.5">
                {[15, 30, 45, 60, 90].map((d) => (
                  <Button
                    key={d}
                    type="button"
                    size="sm"
                    variant={boletoDueDays === d ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() => {
                      setBoletoDueDays(d);
                      setBoletoDueDate(datePlusDays(d));
                    }}
                  >
                    {d} dias
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Prazo (dias)</Label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={boletoDueDays}
                  onChange={(e) => {
                    const days = Math.max(1, parseInt(e.target.value, 10) || 1);
                    setBoletoDueDays(days);
                    setBoletoDueDate(datePlusDays(days));
                  }}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Vencimento do Boleto *</Label>
                <Input
                  type="date"
                  required
                  value={boletoDueDate}
                  onChange={(e) => setBoletoDueDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setBoletoModal(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" isLoading={boletoSubmitting}>
                Gerar Boleto
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Ship Order Modal */}
      {shipTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleShipSubmit}
            className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Despachar Pedido {shipTarget.orderNumber}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Informe o código de rastreio (status financeiro permanece independente).
                </p>
              </div>
              <button type="button" onClick={() => setShipTarget(null)} aria-label="Fechar modal">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="ship-code" className="text-xs">
                  Código de Rastreio *
                </Label>
                <Input
                  id="ship-code"
                  required
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value.toUpperCase())}
                  placeholder="Ex.: AA123456789BR"
                  className="h-9 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="ship-url" className="text-xs">
                  Link de Rastreamento (opcional)
                </Label>
                <Input
                  id="ship-url"
                  value={trackingUrl}
                  onChange={(e) => setTrackingUrl(e.target.value)}
                  placeholder="Link de consulta na transportadora"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShipTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" size="sm" isLoading={shippingSubmitting}>
                Confirmar Despacho
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel Order Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCancelOrderSubmit}
            className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Cancelar Pedido {cancelTarget.orderNumber}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  O estoque volta automaticamente. O que foi pago pelo Pagar.me é estornado ao cliente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="space-y-1">
              <Label htmlFor="cancel-order-reason" className="text-xs">
                Motivo do Cancelamento *
              </Label>
              <textarea
                id="cancel-order-reason"
                required
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Descreva o motivo do cancelamento..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {cancelTarget.payments?.some((p) => p.status === 'PAGO') && (
              <label className="flex items-start gap-2 text-xs">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={refundedOutside}
                  onChange={(e) => setRefundedOutside(e.target.checked)}
                />
                Já devolvi o dinheiro de outra forma (não estornar no Pagar.me)
              </label>
            )}
            {cancelError && (
              <p role="alert" className="text-xs text-destructive">
                {cancelError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelTarget(null)}
              >
                Voltar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={!cancelReason.trim()}
                isLoading={cancelingSubmitting}
              >
                Confirmar Cancelamento
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
