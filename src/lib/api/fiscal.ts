import { apiClient } from './client';
import type { FiscalInvoice, SefazStatus } from '@/types/fiscal';

export const fiscalApi = {
  async consultSefazStatus(uf = 'SP'): Promise<SefazStatus> {
    const response = await apiClient.get<SefazStatus>('/api/v1/fiscal/status-sefaz', {
      params: { uf },
    });
    return response.data;
  },

  async listInvoices(page = 0, size = 50): Promise<FiscalInvoice[]> {
    const response = await apiClient.get<FiscalInvoice[]>('/api/v1/fiscal/invoices', {
      params: { page, size },
    });
    return response.data;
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
