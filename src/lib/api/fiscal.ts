import { apiClient } from './client';
import type { Order } from '@/types/ecommerce';
import type { FiscalInvoice, FiscalModel, FiscalStatus, SefazStatus } from '@/types/fiscal';
import type { HistoryPage, Period } from '@/types/history';

export const fiscalApi = {
  async consultSefazStatus(uf = 'SP'): Promise<SefazStatus> {
    const response = await apiClient.get<SefazStatus>('/api/v1/fiscal/status-sefaz', {
      params: { uf },
    });
    return response.data;
  },

  async searchInvoices(
    filter: Period & { model?: FiscalModel; status?: FiscalStatus },
    page: number,
    size: number
  ): Promise<HistoryPage<FiscalInvoice, FiscalStatus>> {
    const { data } = await apiClient.get<HistoryPage<FiscalInvoice, FiscalStatus>>('/api/v1/fiscal/invoices/search', {
      params: { ...filter, page, size },
    });
    return data;
  },

  /** Pedidos não cancelados sem nota ativa, em todo o histórico. */
  async listPendingOrders(page: number, size: number): Promise<HistoryPage<Order>> {
    const { data } = await apiClient.get<HistoryPage<Order>>('/api/v1/fiscal/pending-orders', {
      params: { page, size },
    });
    return data;
  },

  async getInvoiceById(id: string): Promise<FiscalInvoice> {
    const response = await apiClient.get<FiscalInvoice>(`/api/v1/fiscal/invoices/${id}`);
    return response.data;
  },

  async getInvoiceByAccessKey(accessKey: string): Promise<FiscalInvoice> {
    const cleanKey = accessKey.replace(/\D/g, '');
    const response = await apiClient.get<FiscalInvoice>(`/api/v1/fiscal/invoices/key/${cleanKey}`);
    return response.data;
  },

  async emitNfeForOrder(
    orderId: string,
    payload?: { series?: number; natureOfOperation?: string }
  ): Promise<FiscalInvoice> {
    const response = await apiClient.post<FiscalInvoice>(
      `/api/v1/fiscal/invoices/nfe/order/${orderId}`,
      payload ?? {}
    );
    return response.data;
  },

  async emitNfceForSale(saleId: string, payload?: { series?: number }): Promise<FiscalInvoice> {
    const response = await apiClient.post<FiscalInvoice>(
      `/api/v1/fiscal/invoices/nfce/sale/${saleId}`,
      payload ?? {}
    );
    return response.data;
  },

  async cancelInvoice(id: string, reason: string): Promise<FiscalInvoice> {
    const response = await apiClient.post<FiscalInvoice>(`/api/v1/fiscal/invoices/${id}/cancel`, {
      reason,
    });
    return response.data;
  },

  async getInvoiceXml(id: string): Promise<string> {
    const response = await apiClient.get<string>(`/api/v1/fiscal/invoices/${id}/xml`, {
      responseType: 'text',
      headers: { Accept: 'application/xml' },
    });
    return response.data;
  },

  async getDanfeHtml(id: string): Promise<string> {
    const response = await apiClient.get<string>(`/api/v1/fiscal/invoices/${id}/danfe`, {
      responseType: 'text',
      headers: { Accept: 'text/html' },
    });
    return response.data;
  },
};
