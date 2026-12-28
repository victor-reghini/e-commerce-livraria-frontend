import { apiClient } from './client';
import type { CorporateBudget, CreateBudgetRequest, CreditStatus, EmailResult } from '@/types/ecommerce';

export const budgetsApi = {
  async listBudgets(page = 0, size = 50): Promise<CorporateBudget[]> {
    const response = await apiClient.get<CorporateBudget[]>('/api/v1/budgets', {
      params: { page, size },
    });
    return response.data;
  },

  async getBudget(id: string): Promise<CorporateBudget> {
    const response = await apiClient.get<CorporateBudget>(`/api/v1/budgets/${id}`);
    return response.data;
  },

  async createBudget(payload: CreateBudgetRequest): Promise<CorporateBudget> {
    const response = await apiClient.post<CorporateBudget>('/api/v1/budgets', payload);
    return response.data;
  },

  async creditStatus(document: string): Promise<CreditStatus> {
    const response = await apiClient.get<CreditStatus>('/api/v1/budgets/credit-status', {
      params: { document },
    });
    return response.data;
  },

  async releaseLock(id: string, reason: string): Promise<CorporateBudget> {
    const response = await apiClient.post<CorporateBudget>(`/api/v1/budgets/${id}/release-lock`, {
      reason,
    });
    return response.data;
  },

  async sendMirror(id: string): Promise<EmailResult> {
    const response = await apiClient.post<EmailResult>(`/api/v1/budgets/${id}/send-mirror`);
    return response.data;
  },

  async submitBudget(id: string): Promise<CorporateBudget> {
    const response = await apiClient.post<CorporateBudget>(`/api/v1/budgets/${id}/submit`);
    return response.data;
  },

  async approveBudget(id: string): Promise<CorporateBudget> {
    const response = await apiClient.post<CorporateBudget>(`/api/v1/budgets/${id}/approve`);
    return response.data;
  },

  async rejectBudget(id: string, reason: string): Promise<CorporateBudget> {
    const response = await apiClient.post<CorporateBudget>(`/api/v1/budgets/${id}/reject`, {
      reason,
    });
    return response.data;
  },

  async invoiceBudget(
    id: string,
    payload?: { dueDays?: number; dueDate?: string }
  ): Promise<CorporateBudget> {
    const response = await apiClient.post<CorporateBudget>(
      `/api/v1/budgets/${id}/invoice`,
      payload ?? {}
    );
    return response.data;
  },
};
