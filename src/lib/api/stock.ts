import { apiClient } from './client';
import type {
  Company,
  CreateCompanyRequest,
  UpdateCompanyRequest,
  StockTransfer,
  CreateTransferRequest,
  RomaneioDocument,
  BlindAudit,
  StockMovement,
  EventDashboard,
} from '@/types/stock';

export const stockApi = {
  // --- Empresas e Filiais ---
  async listCompanies(): Promise<Company[]> {
    const response = await apiClient.get<Company[]>('/api/v1/companies');
    return response.data;
  },

  async createCompany(data: CreateCompanyRequest): Promise<Company> {
    const response = await apiClient.post<Company>('/api/v1/companies', data);
    return response.data;
  },

  async updateCompany(id: string, data: UpdateCompanyRequest): Promise<Company> {
    const response = await apiClient.put<Company>(`/api/v1/companies/${id}`, data);
    return response.data;
  },

  async toggleCompanyStatus(id: string, active: boolean): Promise<void> {
    await apiClient.patch(`/api/v1/companies/${id}/status`, null, {
      params: { active },
    });
  },

  // --- Transferências & Remessas ---
  async listTransfers(companyId?: string): Promise<StockTransfer[]> {
    const response = await apiClient.get<StockTransfer[]>('/api/v1/transfers', {
      params: companyId ? { companyId } : {},
    });
    return response.data;
  },

  async getTransferById(id: string): Promise<StockTransfer> {
    const response = await apiClient.get<StockTransfer>(`/api/v1/transfers/${id}`);
    return response.data;
  },

  async createTransfer(data: CreateTransferRequest): Promise<StockTransfer> {
    const response = await apiClient.post<StockTransfer>('/api/v1/transfers', data);
    return response.data;
  },

  async dispatchTransfer(id: string): Promise<StockTransfer> {
    const response = await apiClient.post<StockTransfer>(`/api/v1/transfers/${id}/dispatch`);
    return response.data;
  },

  async getRomaneio(id: string): Promise<RomaneioDocument> {
    const response = await apiClient.get<RomaneioDocument>(`/api/v1/transfers/${id}/romaneio`);
    return response.data;
  },

  async receiveTransfer(
    id: string,
    receivedQuantities: Record<string, number>
  ): Promise<StockTransfer> {
    const response = await apiClient.post<StockTransfer>(`/api/v1/transfers/${id}/receive`, {
      receivedQuantities,
    });
    return response.data;
  },

  // --- Conferência Cega Pós-Feira ---
  async listAudits(companyId: string): Promise<BlindAudit[]> {
    const response = await apiClient.get<BlindAudit[]>('/api/v1/audits', {
      params: { companyId },
    });
    return response.data;
  },

  async getAuditById(id: string): Promise<BlindAudit> {
    const response = await apiClient.get<BlindAudit>(`/api/v1/audits/${id}`);
    return response.data;
  },

  async createAudit(data: {
    companyId: string;
    transferId?: string;
    notes?: string;
  }): Promise<BlindAudit> {
    const response = await apiClient.post<BlindAudit>('/api/v1/audits', data);
    return response.data;
  },

  async scanAuditBarcode(
    auditId: string,
    barcode: string,
    quantity = 1
  ): Promise<BlindAudit> {
    const response = await apiClient.post<BlindAudit>(`/api/v1/audits/${auditId}/scan`, {
      barcode,
      quantity,
    });
    return response.data;
  },

  async finalizeAudit(auditId: string): Promise<BlindAudit> {
    const response = await apiClient.post<BlindAudit>(`/api/v1/audits/${auditId}/finalize`);
    return response.data;
  },

  async reconcileAudit(auditId: string): Promise<BlindAudit> {
    const response = await apiClient.post<BlindAudit>(`/api/v1/audits/${auditId}/reconcile`);
    return response.data;
  },

  // --- Dashboard de Feiras ---
  async getEventDashboard(companyId: string): Promise<EventDashboard> {
    const response = await apiClient.get<EventDashboard>(
      `/api/v1/events/${companyId}/dashboard`
    );
    return response.data;
  },

  // --- Estoque por SKU / Unidade ---
  async getSkuStock(skuId: string, companyId: string): Promise<number> {
    const response = await apiClient.get<number | { availableVirtualStock?: number }>(
      `/api/v1/products/skus/${skuId}/stock`,
      { params: { companyId } }
    );
    if (typeof response.data === 'number') return response.data;
    return response.data?.availableVirtualStock ?? 0;
  },

  async getCompanyAvailableStock(companyId: string): Promise<Record<string, number>> {
    const response = await apiClient.get<Record<string, number>>('/api/v1/stock/available', {
      params: { companyId },
    });
    return response.data || {};
  },

  // --- Ledger Contábil de Estoque ---
  async listStockMovements(params: {
    companyId: string;
    page?: number;
    size?: number;
  }): Promise<StockMovement[]> {
    const response = await apiClient.get<StockMovement[]>('/api/v1/stock/movements', {
      params,
    });
    return response.data;
  },
};
