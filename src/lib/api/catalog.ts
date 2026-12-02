import axios from 'axios';
import { apiClient } from './client';
import { getStoredTenantId } from './tokens';
import type {
  Product,
  ProductImage,
  ProductType,
  BundleType,
  EbookMetadata,
  Sku,
  KitVirtualStock,
  FiscalDecomposition,
  ImportSpreadsheetResult,
  PresignedUrlResponse,
} from '@/types/catalog';

function deriveS3KeyFromUrl(imageUrl: string, fallbackKey: string): string {
  try {
    const pathname = new URL(imageUrl).pathname.replace(/^\/+/, '');
    return pathname || fallbackKey;
  } catch {
    return fallbackKey;
  }
}

export const catalogApi = {
  // --- Produtos ---
  async listProducts(params?: {
    search?: string;
    query?: string;
    categoryId?: string;
    active?: boolean;
    page?: number;
    size?: number;
  }): Promise<Product[]> {
    const response = await apiClient.get<Product[]>('/api/v1/products', {
      params: {
        query: params?.query ?? params?.search ?? '',
        ...(params?.categoryId ? { categoryId: params.categoryId } : {}),
        ...(params?.active !== undefined ? { active: params.active } : {}),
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

  // --- Presigned URLs e Registro de Mídias/E-books no S3/MinIO ---
  async getCoverUploadUrl(
    productId: string,
    fileName: string,
    contentType = 'image/jpeg'
  ): Promise<PresignedUrlResponse> {
    const response = await apiClient.post<PresignedUrlResponse>(
      `/api/v1/products/${productId}/upload-cover-url`,
      null,
      { params: { fileName, contentType } }
    );
    return response.data;
  },

  async registerProductImage(
    productId: string,
    payload: { skuId?: string; s3Key: string; imageUrl?: string; primary?: boolean }
  ): Promise<ProductImage> {
    const response = await apiClient.post<ProductImage>(
      `/api/v1/products/${productId}/images`,
      payload
    );
    return response.data;
  },

  async deleteProductImage(productId: string, imageId: string): Promise<void> {
    await apiClient.delete(`/api/v1/products/${productId}/images/${imageId}`);
  },

  async getEbookUploadUrl(
    skuId: string,
    fileName: string,
    contentType = 'application/epub+zip'
  ): Promise<PresignedUrlResponse> {
    const response = await apiClient.post<PresignedUrlResponse>(
      `/api/v1/products/skus/${skuId}/upload-ebook-url`,
      null,
      { params: { fileName, contentType } }
    );
    return response.data;
  },

  async registerSkuEbook(
    skuId: string,
    payload: { fileS3Key: string; fileFormat: string; fileSizeBytes: number; drmEnabled?: boolean }
  ): Promise<EbookMetadata> {
    const response = await apiClient.post<EbookMetadata>(
      `/api/v1/products/skus/${skuId}/ebook`,
      payload
    );
    return response.data;
  },

  async getEbookDownloadUrl(skuId: string, s3Key?: string): Promise<string> {
    const response = await apiClient.get<string>(
      `/api/v1/products/skus/${skuId}/download-ebook-url`,
      { params: s3Key ? { s3Key } : {} }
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
    title: string;
    skuCode: string;
    isbn?: string;
    barcode?: string;
    categoryId?: string;
    synopsis?: string;
    price: number;
    costPrice?: number;
    weightGrams?: number;
    items: Array<{
      itemSkuId: string;
      quantity: number;
      bundleType?: BundleType;
      discountPercentage?: number;
    }>;
    images?: Array<{ imageUrl: string; s3Key?: string }>;
  }): Promise<Product> {
    const tenantId = getStoredTenantId();
    const response = await apiClient.post<Product>('/api/v1/products', {
      tenantId,
      title: data.title.trim(),
      synopsis: data.synopsis?.trim() || undefined,
      categoryId: data.categoryId || undefined,
      productType: 'BUNDLE' as ProductType,
      authors: [],
      initialSkus: [
        {
          tenantId,
          skuCode: data.skuCode.trim().toUpperCase(),
          barcode: data.barcode?.trim() || undefined,
          isbn: data.isbn?.trim() || undefined,
          bindingType: 'OUTRO',
          weightGrams: Math.max(0, Math.round(data.weightGrams ?? 0)),
          price: data.price,
          costPrice: data.costPrice ?? 0,
          ncm: '4901.99.00',
          cfop: '5102',
          bundleItems: data.items.map((it) => ({
            itemSkuId: it.itemSkuId,
            quantity: Math.max(1, Math.round(it.quantity)),
            bundleType: it.bundleType ?? 'DYNAMIC_VIRTUAL',
            discountPercentage: it.discountPercentage ?? 0,
          })),
        },
      ],
    });

    const created = response.data;
    const seenUrls = new Set<string>();
    const uniqueImages = (data.images || []).filter((img) => {
      const url = img.imageUrl?.trim();
      if (!url || seenUrls.has(url)) return false;
      seenUrls.add(url);
      return true;
    });

    if (uniqueImages.length > 0) {
      const kitSkuId = created.skus?.[0]?.id;
      let registeredAny = false;
      for (let idx = 0; idx < uniqueImages.length; idx++) {
        const img = uniqueImages[idx];
        const imageUrl = img.imageUrl.trim();
        try {
          await this.registerProductImage(created.id, {
            skuId: kitSkuId,
            s3Key:
              img.s3Key?.trim() ||
              deriveS3KeyFromUrl(imageUrl, `kits/${created.id}/item-${idx + 1}.jpg`),
            imageUrl,
            primary: idx === 0,
          });
          registeredAny = true;
        } catch {
          // Não bloqueia a criação do kit se alguma imagem falhar ao vincular
        }
      }

      if (registeredAny) {
        try {
          return await this.getProductById(created.id);
        } catch {
          return created;
        }
      }
    }

    return created;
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
