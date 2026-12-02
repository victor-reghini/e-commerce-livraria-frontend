export type FiscalModel = 'NFE_55' | 'NFCE_65';

export type FiscalStatus =
  | 'EMITIDA'
  | 'AUTORIZADA'
  | 'CANCELADA'
  | 'CONTINGENCIA'
  | 'REJEITADA';

export interface FiscalInvoice {
  id: string;
  tenantId: string;
  companyId: string;
  orderId?: string | null;
  saleId?: string | null;
  model: FiscalModel;
  modelDescription?: string | null;
  series: number;
  invoiceNumber: number;
  accessKey: string;
  status: FiscalStatus;
  statusDescription?: string | null;
  natureOfOperation?: string | null;
  totalAmount: number;
  totalDiscount: number;
  totalTaxIcms: number;
  totalTaxPis: number;
  totalTaxCofins: number;
  protocolNumber?: string | null;
  danfeUrl?: string | null;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  createdAt: string;
  authorizedAt?: string | null;
  canceledAt?: string | null;
}

export interface SefazStatus {
  operational: boolean;
  statusCode: number;
  statusMessage: string;
  uf: string;
  environment: string;
  averageResponseTimeMs: number;
  checkedAt: string;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  userId?: string | null;
  userEmail?: string | null;
  userRole?: string | null;
  clientIp?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  detailsJson?: string | null;
  createdAt: string;
}

export interface AuditLogPage {
  logs: AuditLog[];
  totalElements: number;
  page: number;
  size: number;
}

export interface ObservabilitySummary {
  orders_created: number;
  orders_paid: number;
  pos_sales_completed: number;
  fiscal_invoices_canceled: number;
  telemetry_endpoints?: {
    prometheus_metrics?: string;
    health_check?: string;
    api_health?: string;
  };
}

export interface ApiHealthInfo {
  status: string;
  application: string;
  environment: string;
  virtualThreadsActive: boolean;
  currentTenantId: string;
  timestamp: string;
}

export interface ActuatorHealthInfo {
  status: string;
  components?: Record<string, { status: string }>;
}

export interface PrometheusMetricsSnapshot {
  jvmHeapUsedBytes: number;
  jvmHeapMaxBytes: number;
  jvmThreadsLive: number;
  jvmThreadsPeak: number;
  jvmThreadsDaemon: number;
  processCpuUsage: number;
  systemCpuUsage: number;
  hikariActive: number;
  hikariIdle: number;
  hikariPending: number;
  httpRequestsCount: number;
  httpAvgLatencyMs: number;
  totalSeriesCount: number;
}
