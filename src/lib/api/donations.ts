import { apiClient } from './client';
import type { DonationRequest, DonationStatus, ShippingQuote } from '@/types/ecommerce';

export interface CreateDonationPayload {
  skuId: string;
  quantity: number;
  customerName: string;
  customerDocument: string;
  customerPhone?: string;
  message?: string;
  shippingAddress?: {
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
    zipCode: string;
  };
  shippingCarrier?: string;
  shippingService?: string;
}

const BASE = '/api/v1/donations';

export const donationsApi = {
  async quote(skuId: string, quantity: number, zipCode: string): Promise<ShippingQuote[]> {
    return (await apiClient.post<ShippingQuote[]>(`${BASE}/quote`, { skuId, quantity, zipCode })).data;
  },

  async create(payload: CreateDonationPayload): Promise<DonationRequest> {
    return (await apiClient.post<DonationRequest>(BASE, payload)).data;
  },

  async listMine(): Promise<DonationRequest[]> {
    return (await apiClient.get<DonationRequest[]>(`${BASE}/mine`)).data;
  },

  async list(status?: DonationStatus): Promise<DonationRequest[]> {
    return (await apiClient.get<DonationRequest[]>(BASE, { params: { status } })).data;
  },

  async approve(id: string, storePaysShipping: boolean): Promise<DonationRequest> {
    return (await apiClient.post<DonationRequest>(`${BASE}/${id}/approve`, { storePaysShipping })).data;
  },

  async reject(id: string, reason: string): Promise<DonationRequest> {
    return (await apiClient.post<DonationRequest>(`${BASE}/${id}/reject`, { reason })).data;
  },
};
