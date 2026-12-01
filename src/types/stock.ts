export type TaxRegime = 'SIMPLES_NACIONAL' | 'LUCRO_PRESUMIDO' | 'LUCRO_REAL' | 'MEI';

export interface CompanyAddress {
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zipCode?: string;
}

export interface Company {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  tradeName?: string;
  cnpj?: string;
  stateRegistration?: string;
  municipalRegistration?: string;
  taxRegime?: TaxRegime;
  headquarters: boolean;
  active: boolean;
  address?: CompanyAddress;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateCompanyRequest {
  code: string;
  name: string;
  tradeName?: string;
  cnpj?: string;
  stateRegistration?: string;
  municipalRegistration?: string;
  taxRegime?: TaxRegime;
  headquarters?: boolean;
  address?: CompanyAddress;
}

export type UpdateCompanyRequest = Omit<CreateCompanyRequest, 'code'>;

export type TransferStatus =
  | 'CRIADO'
  | 'RESERVADO'
  | 'EM_TRANSITO'
  | 'RECEBIDO'
  | 'CANCELADO'
  | 'DIVERGENCIA';

export type TransferType =
  | 'REMESSA_EVENTO'
  | 'RETORNO_EVENTO'
  | 'TRANSFERENCIA_ENTRE_FILIAIS'
  | 'AJUSTE';

export interface StockTransferItem {
  id: string;
  skuId: string;
  skuCode: string;
  title: string;
  quantityRequested: number;
  quantityDispatched: number;
  quantityReceived: number;
  divergence: number;
  unitCost?: number;
  unitPrice?: number;
}

export interface StockTransfer {
  id: string;
  tenantId: string;
  transferNumber: string;
  originCompanyId: string;
  originCompanyName?: string;
  destinationCompanyId: string;
  destinationCompanyName?: string;
  status: TransferStatus;
  transferType: TransferType;
  notes?: string;
  items: StockTransferItem[];
  totalItems: number;
  totalValue: number;
  dispatchedAt?: string;
  receivedAt?: string;
  createdBy?: string;
  receivedBy?: string;
  createdAt: string;
}

export interface CreateTransferRequest {
  originCompanyId: string;
  destinationCompanyId: string;
  transferType?: TransferType;
  notes?: string;
  items: Array<{
    skuId: string;
    quantity: number;
    unitPrice?: number;
  }>;
}

export interface RomaneioItem {
  skuCode: string;
  isbn?: string;
  titulo: string;
  quantidade: number;
  pesoUnitarioGramas: number;
  precoUnitario: number;
  subtotal: number;
}

export interface RomaneioDocument {
  transferNumber: string;
  emitente: string;
  destinatario: string;
  transferType: TransferType;
  dataEmissao: string;
  itens: RomaneioItem[];
  quantidadeTotalLivros: number;
  pesoTotalGramas: number;
  valorTotalCarga: number;
  observacoes?: string;
}

export type AuditStatus = 'ABERTA' | 'EM_BIPAGEM' | 'FINALIZADA' | 'CONCILIADA';

export interface BlindAuditItem {
  id: string;
  skuId: string;
  skuCode: string;
  title: string;
  quantityScanned: number;
  quantityExpected: number;
  divergence: number;
  lastScannedAt?: string;
}

export interface BlindAudit {
  id: string;
  tenantId: string;
  companyId: string;
  companyName?: string;
  transferId?: string;
  code: string;
  status: AuditStatus;
  auditorId?: string;
  notes?: string;
  items: BlindAuditItem[];
  totalScanned: number;
  totalExpected: number;
  totalDivergence: number;
  createdAt: string;
  completedAt?: string;
}

export type StockMovementType =
  | 'ENTRADA_AVULSA'
  | 'SAIDA_AVULSA'
  | 'SAIDA_TRANSFERENCIA'
  | 'ENTRADA_TRANSFERENCIA'
  | 'TRANSFERENCIA_SAIDA'
  | 'TRANSFERENCIA_ENTRADA'
  | 'VENDA_PDV'
  | 'VENDA_ECOMMERCE'
  | 'AJUSTE_CONFERENCIA_CEGA'
  | 'AJUSTE_AUDITORIA'
  | 'RESERVA'
  | 'CANCELAMENTO_RESERVA'
  | 'LIBERACAO_RESERVA';

export interface StockMovement {
  id: string;
  tenantId: string;
  companyId: string;
  skuId: string;
  movementType: StockMovementType;
  quantityChange: number;
  balanceAfter: number;
  referenceId?: string;
  reason?: string;
  createdBy?: string;
  createdAt: string;
}

export interface TopSellingItem {
  skuId: string;
  skuCode: string;
  title: string;
  quantitySold: number;
  revenue: number;
}

export interface StockAlertItem {
  skuId: string;
  skuCode: string;
  title: string;
  currentStock: number;
  minThreshold: number;
}

export interface EventDashboard {
  companyId: string;
  companyName: string;
  totalItemsDispatched: number;
  totalValueDispatched: number;
  totalItemsSold: number;
  totalRevenue: number;
  currentPhysicalStock: number;
  activeAlertsCount: number;
  topSellingItems: TopSellingItem[];
  lowStockAlerts: StockAlertItem[];
}
