import { apiClient } from './client';
import { storeToday } from '@/lib/utils/promotion';
import type {
  PromotionChange,
  PromotionFilter,
  PromotionImportPreview,
  PromotionPage,
} from '@/types/promotions';

const BASE = '/api/v1/promotions';

export const promotionsApi = {
  async list(filter: PromotionFilter, page: number, size: number): Promise<PromotionPage> {
    const response = await apiClient.get<PromotionPage>(BASE, { params: { ...filter, page, size } });
    return response.data;
  },

  /** Todas as variações do filtro, para ações em lote além da página na tela. */
  async listIds(filter: PromotionFilter): Promise<string[]> {
    const response = await apiClient.get<string[]>(`${BASE}/ids`, { params: filter });
    return response.data;
  },

  /** Tudo ou nada: com erro em algum item, a API responde 422 e não grava nenhum. */
  async update(items: PromotionChange[]): Promise<{ updated: number; unchanged: number }> {
    const response = await apiClient.put<{ updated: number; unchanged: number }>(
      BASE,
      { items },
      { timeout: 120000 }
    );
    return response.data;
  },

  async downloadSpreadsheet(filter: PromotionFilter, format: 'xlsx' | 'csv'): Promise<void> {
    const response = await apiClient.get<Blob>(`${BASE}/export`, {
      params: { ...filter, format },
      responseType: 'blob',
      timeout: 120000,
    });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `promocoes-${storeToday()}.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  /** Confere a planilha sem gravar. */
  async previewImport(file: File): Promise<PromotionImportPreview> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post<PromotionImportPreview>(`${BASE}/import/preview`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return response.data;
  },
};
