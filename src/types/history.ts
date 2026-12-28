import type { CorporateBudget, Order } from './ecommerce';
import type { FiscalInvoice } from './fiscal';
import type { PosSale } from './pos';

/** Período em dias (AAAA-MM-DD) no horário de Brasília, com o último dia incluído. Sem data, fica aberto. */
export interface Period {
  from?: string;
  to?: string;
}

export interface Totals {
  count: number;
  amount: number;
}

/** Página de um histórico. `totals` é de todo o período, por situação, sem os demais filtros. */
export interface HistoryPage<T, S extends string = string> {
  items: T[];
  totalItems: number;
  page: number;
  size: number;
  totals: Partial<Record<S, Totals>>;
}

export type OrderChannelType = 'ONLINE' | 'BALCAO' | 'EVENTO_FEIRA' | 'REPRESENTANTE_COMERCIAL';

export type ShippingLifecycleStatus =
  | 'ORCAMENTO'
  | 'AGUARDANDO_APROVACAO'
  | 'APROVADO_A_FATURAR'
  | 'AGUARDANDO_ENVIO'
  | 'ENVIADO'
  | 'ENTREGUE'
  | 'RETIRADO_BALCAO'
  | 'ENTREGUE_EVENTO'
  | 'CANCELADO';

export type FinancialPaymentStatus =
  | 'AGUARDANDO_FATURAMENTO'
  | 'PENDENTE'
  | 'VENCIDO'
  | 'PAGO'
  | 'CANCELADO';

/** Venda de qualquer canal. O registro completo vem no campo do seu tipo. */
export interface SalesHistoryItem {
  kind: 'PEDIDO' | 'ORCAMENTO' | 'VENDA_PDV';
  id: string;
  channel: OrderChannelType;
  shippingStatus: ShippingLifecycleStatus;
  paymentStatus: FinancialPaymentStatus;
  dueDate?: string | null;
  companyName?: string | null;
  companyCode?: string | null;
  eventId?: string | null;
  eventName?: string | null;
  order?: Order | null;
  /** No pedido faturado, o orçamento que deu origem a ele. */
  budget?: CorporateBudget | null;
  sale?: PosSale | null;
  invoice?: FiscalInvoice | null;
}

export interface SalesHistoryPage {
  items: SalesHistoryItem[];
  totalItems: number;
  page: number;
  size: number;
  /** De todo o período, sem os filtros de canal, situação e texto. */
  summary: {
    total: number;
    channelCounts: Record<OrderChannelType, number>;
    pendingShipping: number;
    pendingPayments: number;
    paidRevenue: number;
  };
}
