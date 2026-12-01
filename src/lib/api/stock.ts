import { apiClient } from './client';
import type {
  Company,
  StockTransfer,
  Romaneio,
  BlindAudit,
  AuditScanResult,
  StockMovement,
  EventDashboardSummary,
} from '@/types/stock';

export const stockApi = {
  // --- Empresas e Filiais ---
  async listCompanies(): Promise<Company[]> {
    const response = await apiClient.get<Company[]>('/api/v1/companies');
    return response.data;
  },

  async createCompany(data: Partial<Company>): Promise<Company> {
    const response = await apiClient.post<Company>('/api/v1/companies', data);
    return response.data;
  },

  // --- Transferências & Remessas ---
  async listTransfers(params?: { status?: string }): Promise<StockTransfer[]> {
    const response = await apiClient.get<StockTransfer[]>('/api/v1/transfers', { params });
    return response.data;
  },

  async createTransfer(data: {
    originCompanyId: string;
    destinationCompanyId: string;
    items: Array<{ skuId: string; requestedQuantity: number }>;
    notes?: string;
  }): Promise<StockTransfer> {
    const response = await apiClient.post<StockTransfer>('/api/v1/transfers', data);
    return response.data;
  },

  async dispatchTransfer(id: string): Promise<StockTransfer> {
    const response = await apiClient.post<StockTransfer>(`/api/v1/transfers/${id}/dispatch`);
    return response.data;
  },

  async getRomaneio(transferId: string): Promise<Romaneio> {
    const response = await apiClient.get<Romaneio>(`/api/v1/transfers/${transferId}/romaneio`);
    return response.data;
  },

  async receiveTransfer(
    id: string,
    receivedItems: Array<{ skuId: string; receivedQuantity: number }>
  ): Promise<StockTransfer> {
    const response = await apiClient.post<StockTransfer>(`/api/v1/transfers/${id}/receive`, {
      items: receivedItems,
    });
    return response.data;
  },

  // --- Conferência Cega Pós-Feira ---
  async createAudit(companyId: string, title: string): Promise<BlindAudit> {
    const response = await apiClient.post<BlindAudit>('/api/v1/audits', {
      companyId,
      title,
    });
    return response.data;
  },

  async listAudits(): Promise<BlindAudit[]> {
    const response = await apiClient.get<BlindAudit[]>('/api/v1/audits');
    return response.data;
  },

  async scanAuditBarcode(auditId: string, barcode: string): Promise<AuditScanResult> {
    const response = await apiClient.post<AuditScanResult>(`/api/v1/audits/${auditId}/scan`, {
      barcode,
    });
    return response.data;
  },

  async reconcileAudit(auditId: string): Promise<BlindAudit> {
    const response = await apiClient.post<BlindAudit>(`/api/v1/audits/${auditId}/reconcile`);
    return response.data;
  },

  // --- Dashboard de Feiras ---
  async getEventDashboard(companyId: string): Promise<EventDashboardSummary> {
    const response = await apiClient.get<EventDashboardSummary>(
      `/api/v1/events/${companyId}/dashboard`
    );
    return response.data;
  },

  // --- Ledger Contábil de Estoque ---
  async listStockMovements(params?: {
    companyId?: string;
    skuId?: string;
    movementType?: string;
  }): Promise<StockMovement[]> {
    const response = await apiClient.get<StockMovement[]>('/api/v1/stock/movements', {
      params,
    });
    return response.data;
  },
};
