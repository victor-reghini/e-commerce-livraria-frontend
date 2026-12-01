export type CompanyType = 'STORE' | 'WAREHOUSE' | 'EVENT_STAND' | 'HEADQUARTERS';

export interface Company {
  id: string;
  tenantId: string;
  name: string;
  tradeName?: string;
  cnpj: string;
  ie?: string;
  type: CompanyType;
  isHeadquarters: boolean;
  address?: string;
  active: boolean;
}

export type TransferStatus =
  | 'DRAFT'
  | 'RESERVED'
  | 'DISPATCHED'
  | 'RECEIVED'
  | 'DIVERGENT'
  | 'CANCELLED';

export interface TransferItem {
  skuId: string;
  skuCode: string;
  title: string;
  isbn?: string;
  requestedQuantity: number;
  dispatchedQuantity?: number;
  receivedQuantity?: number;
  divergence?: number;
}

export interface StockTransfer {
  id: string;
  code: string;
  originCompanyId: string;
  originCompanyName?: string;
  destinationCompanyId: string;
  destinationCompanyName?: string;
  status: TransferStatus;
  items: TransferItem[];
  createdAt: string;
  dispatchedAt?: string;
  receivedAt?: string;
  notes?: string;
}

export interface Romaneio {
  transferId: string;
  transferCode: string;
  originBranch: string;
  originCnpj: string;
  destinationBranch: string;
  destinationCnpj: string;
  carrierName: string;
  totalItems: number;
  totalWeightKg: number;
  cubageM3: number;
  fiscalVolumeNumber: string;
  items: Array<{
    skuCode: string;
    title: string;
    quantity: number;
    weightKg: number;
  }>;
  issuedAt: string;
}

export type AuditStatus = 'OPEN' | 'SCANNING' | 'RECONCILED' | 'CANCELLED';

export interface BlindAuditItem {
  skuCode: string;
  title: string;
  expectedQuantity: number;
  countedQuantity: number;
  difference: number;
}

export interface BlindAudit {
  id: string;
  companyId: string;
  companyName?: string;
  title: string;
  status: AuditStatus;
  totalScannedCount: number;
  createdAt: string;
  reconciledAt?: string;
  items?: BlindAuditItem[];
}

export interface AuditScanResult {
  auditId: string;
  barcode: string;
  skuCode: string;
  title: string;
  currentCount: number;
  isNew: boolean;
}

export type StockMovementType =
  | 'PURCHASE'
  | 'SALE'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'ADJUSTMENT'
  | 'AUDIT_RECONCILIATION';

export interface StockMovement {
  id: string;
  companyId: string;
  companyName?: string;
  skuId: string;
  skuCode: string;
  title: string;
  movementType: StockMovementType;
  quantity: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId?: string;
  createdAt: string;
  userEmail: string;
}

export interface EventDashboardSummary {
  companyId: string;
  standName: string;
  eventName: string;
  totalRevenue: number;
  salesCount: number;
  avgTicket: number;
  topSellingProducts: Array<{
    skuCode: string;
    title: string;
    quantitySold: number;
    revenue: number;
  }>;
  lowStockAlerts: Array<{
    skuCode: string;
    title: string;
    currentStock: number;
    minStock: number;
  }>;
}
