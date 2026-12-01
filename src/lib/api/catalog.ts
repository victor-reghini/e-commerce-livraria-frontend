import axios from 'axios';
import { apiClient } from './client';
import type {
  Product,
  Sku,
  KitVirtualStock,
  FiscalDecomposition,
  ImportSpreadsheetResult,
  PresignedUrlResponse,
} from '@/types/catalog';

export const catalogApi = {
  // --- Produtos ---
  async listProducts(params?: {
    search?: string;
    query?: string;
    categoryId?: string;
    page?: number;
    size?: number;
  }): Promise<Product[]> {
    const response = await apiClient.get<Product[]>('/api/v1/products', {
      params: {
        query: params?.query ?? params?.search ?? '',
        ...(params?.categoryId ? { categoryId: params.categoryId } : {}),
        ...(params?.page !== undefined ? { page: params.page } : {}),
        size: params?.size ?? 500,
      },
    });
    return response.data;
  },

  async getProductById(id: string): Promise<Product> {
    const response = await apiClient.get<Product>(`/api/v1/products/${id}`);
    return response.data;
  },

  async createProduct(data: {
    title: string;
    slug?: string;
    synopsis?: string;
    categoryId?: string;
    authorIds?: string[];
    publisherId?: string;
    skus?: Partial<Sku>[];
  }): Promise<Product> {
    const response = await apiClient.post<Product>('/api/v1/products', data);
    return response.data;
  },

  async updateProduct(id: string, data: Partial<Product>): Promise<Product> {
    const response = await apiClient.put<Product>(`/api/v1/products/${id}`, data);
    return response.data;
  },

  async deleteProduct(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/products/${id}`);
  },

  // --- SKUs ---
  async createSku(productId: string, data: Partial<Sku>): Promise<Sku> {
    const response = await apiClient.post<Sku>(`/api/v1/products/${productId}/skus`, data);
    return response.data;
  },

  async updateSku(skuId: string, data: Partial<Sku>): Promise<Sku> {
    const response = await apiClient.put<Sku>(`/api/v1/products/skus/${skuId}`, data);
    return response.data;
  },

  async deleteSku(skuId: string): Promise<void> {
    await apiClient.delete(`/api/v1/products/skus/${skuId}`);
  },

  // --- Presigned URLs para S3/MinIO ---
  async getCoverUploadUrl(
    productId: string,
    filename: string,
    contentType = 'image/jpeg'
  ): Promise<PresignedUrlResponse> {
    const response = await apiClient.post<PresignedUrlResponse>(
      `/api/v1/products/${productId}/upload-cover-url`,
      { filename, contentType }
    );
    return response.data;
  },

  async getEbookUploadUrl(
    productId: string,
    filename: string,
    contentType = 'application/epub+zip'
  ): Promise<PresignedUrlResponse> {
    const response = await apiClient.post<PresignedUrlResponse>(
      `/api/v1/products/${productId}/upload-ebook-url`,
      { filename, contentType }
    );
    return response.data;
  },

  /**
   * Upload binário PUT diretamente para a nuvem S3/MinIO sem sobrecarregar o backend
   */
  async uploadBinaryToPresignedUrl(
    uploadUrl: string,
    file: File | Blob,
    contentType: string,
    onProgress?: (percent: number) => void
  ): Promise<void> {
    await axios.put(uploadUrl, file, {
      headers: {
        'Content-Type': contentType,
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total && onProgress) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      },
    });
  },

  // --- Kits Virtuais ---
  async getSkuStock(skuId: string, companyId?: string): Promise<KitVirtualStock> {
    const response = await apiClient.get<KitVirtualStock>(
      `/api/v1/products/skus/${skuId}/stock`,
      { params: companyId ? { companyId } : {} }
    );
    return response.data;
  },

  async getFiscalDecomposition(
    skuId: string,
    invoicedTotal: number
  ): Promise<FiscalDecomposition> {
    const response = await apiClient.get<FiscalDecomposition>(
      `/api/v1/products/skus/${skuId}/fiscal-decomposition`,
      { params: { invoicedTotal } }
    );
    return response.data;
  },

  async createKit(data: {
    productId: string;
    skuCode: string;
    isbn: string;
    price: number;
    costPrice: number;
    items: Array<{ skuId: string; quantity: number }>;
  }): Promise<Sku> {
    const response = await apiClient.post<Sku>('/api/v1/products/kits', data);
    return response.data;
  },

  // --- Importação em Lote de Planilhas (Streaming XLSX/CSV) ---
  async importSpreadsheet(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<ImportSpreadsheetResult> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await apiClient.post<ImportSpreadsheetResult>(
      '/api/v1/products/import',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total && onProgress) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(percent);
          }
        },
      }
    );
    return response.data;
  },
};
