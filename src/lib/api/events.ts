import { apiClient } from './client';
import type {
  CloseEventDayRequest,
  CreateFairEventRequest,
  EventDayDetail,
  EventDaysOverview,
  EventProductItemInput,
  FairEventDetail,
  FairEventStatus,
  FairEventSummary,
  UpdateFairEventRequest,
  UpsertEventSaleRequest,
  UpsertFinancialEntryRequest,
} from '@/types/events';

export const fairEventsApi = {
  async listEvents(): Promise<FairEventSummary[]> {
    const response = await apiClient.get<FairEventSummary[]>('/api/v1/fair-events');
    return Array.isArray(response.data) ? response.data : [];
  },

  async createEvent(data: CreateFairEventRequest): Promise<FairEventDetail> {
    const response = await apiClient.post<FairEventDetail>('/api/v1/fair-events', data);
    return response.data;
  },

  async getEventDetail(id: string): Promise<FairEventDetail> {
    const response = await apiClient.get<FairEventDetail>(`/api/v1/fair-events/${id}`);
    return response.data;
  },

  async updateEvent(id: string, data: UpdateFairEventRequest): Promise<FairEventDetail> {
    const response = await apiClient.put<FairEventDetail>(`/api/v1/fair-events/${id}`, data);
    return response.data;
  },

  async updateStatus(id: string, status: FairEventStatus): Promise<FairEventDetail> {
    const response = await apiClient.patch<FairEventDetail>(`/api/v1/fair-events/${id}/status`, {
      status,
    });
    return response.data;
  },

  async addProducts(
    id: string,
    items: EventProductItemInput[],
    originCompanyId?: string
  ): Promise<FairEventDetail> {
    const response = await apiClient.post<FairEventDetail>(`/api/v1/fair-events/${id}/products`, {
      originCompanyId,
      items,
    });
    return response.data;
  },

  async updateProduct(
    id: string,
    skuId: string,
    data: { eventPrice?: number; stockDelta?: number; originCompanyId?: string }
  ): Promise<FairEventDetail> {
    const response = await apiClient.put<FairEventDetail>(
      `/api/v1/fair-events/${id}/products/${skuId}`,
      data
    );
    return response.data;
  },

  async removeProduct(id: string, skuId: string): Promise<FairEventDetail> {
    const response = await apiClient.delete<FairEventDetail>(
      `/api/v1/fair-events/${id}/products/${skuId}`
    );
    return response.data;
  },

  async addDeviation(
    id: string,
    data: { skuId: string; quantity: number; description: string }
  ): Promise<FairEventDetail> {
    const response = await apiClient.post<FairEventDetail>(
      `/api/v1/fair-events/${id}/deviations`,
      data
    );
    return response.data;
  },

  async deleteDeviation(id: string, deviationId: string): Promise<FairEventDetail> {
    const response = await apiClient.delete<FairEventDetail>(
      `/api/v1/fair-events/${id}/deviations/${deviationId}`
    );
    return response.data;
  },

  async createSale(id: string, data: UpsertEventSaleRequest): Promise<FairEventDetail> {
    const response = await apiClient.post<FairEventDetail>(
      `/api/v1/fair-events/${id}/sales`,
      data
    );
    return response.data;
  },

  async updateSale(
    id: string,
    saleId: string,
    data: UpsertEventSaleRequest
  ): Promise<FairEventDetail> {
    const response = await apiClient.put<FairEventDetail>(
      `/api/v1/fair-events/${id}/sales/${saleId}`,
      data
    );
    return response.data;
  },

  async cancelSale(id: string, saleId: string, reason?: string): Promise<FairEventDetail> {
    const response = await apiClient.post<FairEventDetail>(
      `/api/v1/fair-events/${id}/sales/${saleId}/cancel`,
      null,
      { params: reason ? { reason } : {} }
    );
    return response.data;
  },

  async createFinancialEntry(
    id: string,
    data: UpsertFinancialEntryRequest
  ): Promise<FairEventDetail> {
    const response = await apiClient.post<FairEventDetail>(
      `/api/v1/fair-events/${id}/financial`,
      data
    );
    return response.data;
  },

  async updateFinancialEntry(
    id: string,
    entryId: string,
    data: UpsertFinancialEntryRequest
  ): Promise<FairEventDetail> {
    const response = await apiClient.put<FairEventDetail>(
      `/api/v1/fair-events/${id}/financial/${entryId}`,
      data
    );
    return response.data;
  },

  async deleteFinancialEntry(id: string, entryId: string): Promise<FairEventDetail> {
    const response = await apiClient.delete<FairEventDetail>(
      `/api/v1/fair-events/${id}/financial/${entryId}`
    );
    return response.data;
  },

  async finalizeEvent(
    id: string,
    returnDestinationCompanyId?: string
  ): Promise<FairEventDetail> {
    const response = await apiClient.post<FairEventDetail>(`/api/v1/fair-events/${id}/finalize`, {
      returnDestinationCompanyId: returnDestinationCompanyId || null,
    });
    return response.data;
  },

  async listDays(id: string): Promise<EventDaysOverview> {
    const response = await apiClient.get<EventDaysOverview>(`/api/v1/fair-events/${id}/days`);
    return response.data;
  },

  async getDay(id: string, date: string): Promise<EventDayDetail> {
    const response = await apiClient.get<EventDayDetail>(`/api/v1/fair-events/${id}/days/${date}`);
    return response.data;
  },

  async closeDay(id: string, date: string, data: CloseEventDayRequest): Promise<EventDayDetail> {
    const response = await apiClient.post<EventDayDetail>(
      `/api/v1/fair-events/${id}/days/${date}/close`,
      data
    );
    return response.data;
  },

  async reopenDay(id: string, date: string, reason: string): Promise<EventDayDetail> {
    const response = await apiClient.post<EventDayDetail>(
      `/api/v1/fair-events/${id}/days/${date}/reopen`,
      { reason }
    );
    return response.data;
  },
};
