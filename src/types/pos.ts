export type PaymentMethod =
  | 'DINHEIRO'
  | 'PIX'
  | 'CARTAO_DEBITO'
  | 'CARTAO_CREDITO'
  | 'OUTRO';

export type ShiftStatus = 'ABERTO' | 'FECHADO';

export type CashMovementType = 'SUPRIMENTO' | 'SANGRIA' | 'VENDA' | 'ESTORNO';

export type SaleStatus = 'CONCLUIDA' | 'CANCELADA';

export type NfceStatus = 'EMITIDA' | 'AUTORIZADA' | 'CONTINGENCIA' | 'CANCELADA';

export interface CashMovement {
  id: string;
  shiftId: string;
  movementType: CashMovementType;
  amount: number;
  paymentMethod?: PaymentMethod | null;
  reason?: string | null;
  operatorId: string;
  createdAt: string;
}

export interface CashShift {
  id: string;
  tenantId: string;
  companyId: string;
  cashierId: string;
  cashierName: string;
  shiftNumber: string;
  status: ShiftStatus;
  openingBalance: number;
  /** Só vem depois do fechamento: a contagem é às cegas. */
  expectedBalance?: number | null;
  actualBalance?: number | null;
  divergence?: number | null;
  notes?: string | null;
  movements: CashMovement[];
  totalDinheiro: number;
  totalPix: number;
  totalCartaoDebito: number;
  totalCartaoCredito: number;
  openedAt: string;
  closedAt?: string | null;
}

export interface PosSaleItem {
  id: string;
  skuId: string;
  skuCode: string;
  title: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  subtotal: number;
}

export interface PosSalePayment {
  id: string;
  paymentMethod: PaymentMethod;
  amount: number;
}

export interface PosSale {
  id: string;
  tenantId: string;
  companyId: string;
  shiftId: string;
  saleNumber: string;
  clientUuid?: string | null;
  customerName?: string | null;
  customerCpfCnpj?: string | null;
  subtotal: number;
  discount: number;
  total: number;
  totalPaid: number;
  changeAmount: number;
  status: SaleStatus;
  nfceKey?: string | null;
  nfceStatus: NfceStatus;
  items: PosSaleItem[];
  payments: PosSalePayment[];
  createdBy: string;
  createdAt: string;
}

export interface CreateSaleRequest {
  companyId: string;
  shiftId?: string;
  clientUuid?: string;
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

export interface OfflineCatalogItem {
  skuId: string;
  productId: string;
  skuCode: string;
  barcode?: string | null;
  isbn?: string | null;
  title: string;
  price: number;
  promotionalPrice?: number | null;
  registeredPromotionalPrice?: number | null;
  promotionStartsOn?: string | null;
  promotionEndsOn?: string | null;
  catalogPrice?: number;
  eventPrice?: number | null;
  coverUrl?: string | null;
  physicalStock: number;
  /** Zero para item desativado. */
  availableStock: number;
  /** false: desativado no Catálogo, aparece só para consulta. */
  active?: boolean;
}

export interface OfflineCatalogSyncResponse {
  companyId: string;
  synchronizedAt: string;
  totalItems: number;
  items: OfflineCatalogItem[];
}

export interface OfflineBatchSyncResult {
  totalReceived: number;
  successfullyProcessed: number;
  alreadyProcessedDuplicates: number;
  failures: number;
  processedSales: PosSale[];
  failureReasons?: string[];
}

export interface ThermalReceipt {
  saleNumber: string;
  companyName: string;
  companyCnpj?: string;
  address: string;
  emissionDate: string;
  items: Array<{
    skuCode: string;
    title: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
  subtotal: number;
  discount: number;
  total: number;
  payments: Array<{
    paymentMethod: PaymentMethod;
    amount: number;
  }>;
  changeAmount: number;
  nfceKey?: string | null;
  qrCodeUrl?: string | null;
  operatorName: string;
}
