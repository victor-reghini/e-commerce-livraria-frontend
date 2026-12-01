import { apiClient } from './client';
import type {
  CashShift,
  CreateSaleRequest,
  OfflineBatchSyncResult,
  OfflineCatalogSyncResponse,
  PosSale,
  ThermalReceipt,
} from '@/types/pos';

export const posApi = {
  async openShift(companyId: string, openingBalance: number): Promise<CashShift> {
    const response = await apiClient.post<CashShift>('/api/v1/pos/shifts/open', {
      companyId,
      openingBalance,
    });
    return response.data;
  },

  async supplyCash(shiftId: string, amount: number, reason?: string): Promise<CashShift> {
    const response = await apiClient.post<CashShift>(`/api/v1/pos/shifts/${shiftId}/supply`, {
      amount,
      reason,
    });
    return response.data;
  },

  async bleedCash(shiftId: string, amount: number, reason?: string): Promise<CashShift> {
    const response = await apiClient.post<CashShift>(`/api/v1/pos/shifts/${shiftId}/bleed`, {
      amount,
      reason,
    });
    return response.data;
  },

  async closeShift(shiftId: string, countedCash: number, notes?: string): Promise<CashShift> {
    const response = await apiClient.post<CashShift>(`/api/v1/pos/shifts/${shiftId}/close`, {
      countedCash,
      notes,
    });
    return response.data;
  },

  async getCurrentShift(companyId: string): Promise<CashShift | null> {
    const response = await apiClient.get<CashShift | undefined>('/api/v1/pos/shifts/current', {
      params: { companyId },
    });
    return response.status === 204 || !response.data ? null : response.data;
  },

  async listShifts(companyId: string, page = 0, size = 20): Promise<CashShift[]> {
    const response = await apiClient.get<CashShift[]>('/api/v1/pos/shifts', {
      params: { companyId, page, size },
    });
    return Array.isArray(response.data) ? response.data : [];
  },

  async createSale(data: CreateSaleRequest): Promise<PosSale> {
    const response = await apiClient.post<PosSale>('/api/v1/pos/sales', data);
    return response.data;
  },

  async getSaleById(saleId: string): Promise<PosSale> {
    const response = await apiClient.get<PosSale>(`/api/v1/pos/sales/${saleId}`);
    return response.data;
  },

  async cancelSale(saleId: string, reason?: string): Promise<PosSale> {
    const response = await apiClient.post<PosSale>(`/api/v1/pos/sales/${saleId}/cancel`, null, {
      params: reason ? { reason } : {},
    });
    return response.data;
  },

  async listSales(params: {
    shiftId?: string;
    companyId?: string;
    page?: number;
    size?: number;
  }): Promise<PosSale[]> {
    const response = await apiClient.get<PosSale[]>('/api/v1/pos/sales', { params });
    return Array.isArray(response.data) ? response.data : [];
  },

  async getThermalReceipt(saleId: string): Promise<ThermalReceipt> {
    const response = await apiClient.get<ThermalReceipt>(`/api/v1/pos/sales/${saleId}/receipt`);
    return response.data;
  },

  async syncCatalog(
    companyId: string,
    updatedSince?: string
  ): Promise<OfflineCatalogSyncResponse> {
    const response = await apiClient.get<OfflineCatalogSyncResponse>('/api/v1/pos/sync/catalog', {
      params: updatedSince ? { companyId, updatedSince } : { companyId },
    });
    return response.data;
  },

  async syncOfflineSales(sales: CreateSaleRequest[]): Promise<OfflineBatchSyncResult> {
    const response = await apiClient.post<OfflineBatchSyncResult>(
      '/api/v1/pos/sync/offline-sales',
      sales
    );
    return response.data;
  },
};
