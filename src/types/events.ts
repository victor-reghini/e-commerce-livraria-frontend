export type FairEventStatus = 'PREPARACAO' | 'ATIVO' | 'FECHAMENTO' | 'FINALIZADO';

export type PaymentMethod =
  | 'PIX'
  | 'DINHEIRO'
  | 'CARTAO_DEBITO'
  | 'CARTAO_CREDITO'
  | 'OUTRO';

export type SaleStatus = 'CONCLUIDA' | 'CANCELADA';

export type FinancialEntryType = 'INCOME' | 'EXPENSE';

export interface EventProductItemInput {
  skuId: string;
  quantity: number;
  eventPrice?: number;
}

export interface CreateFairEventRequest {
  code: string;
  name: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  notes?: string;
  originCompanyId?: string;
  items?: EventProductItemInput[];
}

export interface UpdateFairEventRequest {
  name: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  notes?: string;
}

export interface EventProduct {
  id: string;
  skuId: string;
  skuCode: string;
  title: string;
  bindingType?: string | null;
  isbn?: string | null;
  initialQuantity: number;
  currentStock: number;
  returnedQuantity: number;
  originAvailableStock: number;
  coverPrice: number;
  eventPrice: number;
  soldQuantity: number;
  donatedQuantity: number;
  deviationQuantity: number;
  salesTotalAmount: number;
}

export interface EventSaleItem {
  skuId: string;
  skuCode: string;
  title: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  subtotal: number;
}

export interface EventSalePayment {
  paymentMethod: PaymentMethod;
  amount: number;
}

export interface EventSale {
  id: string;
  saleNumber: string;
  status: SaleStatus;
  customerName?: string | null;
  customerCpfCnpj?: string | null;
  subtotal: number;
  discount: number;
  total: number;
  totalUnits: number;
  items: EventSaleItem[];
  payments: EventSalePayment[];
  createdAt: string;
}

export interface EventDeviation {
  id: string;
  skuId: string;
  skuCode: string;
  title: string;
  quantity: number;
  description: string;
  createdAt: string;
}

export interface EventFinancialEntry {
  id: string;
  entryType: FinancialEntryType;
  paymentMethod?: string | null;
  description: string;
  value: number;
  verifiedValue?: number | null;
  createdAt: string;
}

export interface PaymentMethodSummary {
  paymentMethod: PaymentMethod;
  label: string;
  salesCount: number;
  systemTotal: number;
  verifiedTotal: number;
  difference: number;
}

export interface EventMetricsSummary {
  productCount: number;
  totalInitialQuantity: number;
  totalCurrentStock: number;
  totalReturnedQuantity: number;
  totalSoldQuantity: number;
  totalDonatedQuantity: number;
  totalDonationStockAllocated: number;
  totalDeviationQuantity: number;
  totalSalesCount: number;
  totalSalesRevenue: number;
  totalInitialCatalogValue: number;
  pctSold: number;
  pctDonated: number;
  pctReturned: number;
  pctDeviated: number;
  totalIncomes: number;
  totalExpenses: number;
  netBalance: number;
}

export interface FairEventSummary {
  id: string;
  companyId: string;
  companyCode: string;
  originCompanyId?: string | null;
  originCompanyName?: string | null;
  name: string;
  location?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  notes?: string | null;
  status: FairEventStatus;
  companyActive: boolean;
  productCount: number;
  totalInitialQuantity: number;
  totalCurrentStock: number;
  totalSoldQuantity: number;
  totalDonatedQuantity: number;
  totalSalesRevenue: number;
  finishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FairEventDetail {
  id: string;
  tenantId: string;
  companyId: string;
  companyCode: string;
  originCompanyId?: string | null;
  originCompanyName?: string | null;
  name: string;
  location?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  notes?: string | null;
  status: FairEventStatus;
  companyActive: boolean;
  finishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  products: EventProduct[];
  sales: EventSale[];
  deviations: EventDeviation[];
  financialEntries: EventFinancialEntry[];
  paymentBreakdown: PaymentMethodSummary[];
  summary: EventMetricsSummary;
}

export interface UpsertEventSaleRequest {
  customerName?: string;
  customerCpfCnpj?: string;
  discount?: number;
  items: Array<{
    skuId: string;
    quantity: number;
    unitPrice?: number;
    discount?: number;
  }>;
  payments: Array<{
    paymentMethod: PaymentMethod;
    amount: number;
  }>;
}

export interface UpsertFinancialEntryRequest {
  entryType: FinancialEntryType;
  paymentMethod?: string | null;
  description: string;
  value: number;
  verifiedValue?: number | null;
}
