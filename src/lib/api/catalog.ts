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
  SkuDistribution,
  KitVirtualStock,
  FiscalDecomposition,
  ImportSpreadsheetResult,
  PresignedUrlResponse,
} from '@/types/catalog';
import {
  isDigitalSku,
  appendEbookComplementKeys,
  removeEbookComplementKey,
  removePreviewUrl,
} from '@/lib/utils/catalogHelpers';

function buildCreateSkuPayload(tenantId: string, sku: Partial<Sku>) {
  const digital = isDigitalSku(sku);
  return {
    tenantId,
    skuCode: (sku.skuCode || '').trim().toUpperCase(),
    barcode: (sku.barcode || sku.ean13)?.trim() || undefined,
    isbn: sku.isbn?.trim() || undefined,
    bindingType: sku.bindingType || 'BROCHURA',
    editionYear: sku.editionYear,
    volume: sku.volume,
    pages: sku.pages,
    catalogingSheetText: sku.catalogingSheetText,
    weightGrams: digital ? 0 : Math.max(0, Math.round(sku.weightGrams ?? 0)),
    height: digital ? 0 : (sku.dimensions?.heightMm ? sku.dimensions.heightMm / 10 : 0),
    width: digital ? 0 : (sku.dimensions?.widthMm ? sku.dimensions.widthMm / 10 : 0),
    depth: digital ? 0 : (sku.dimensions?.lengthMm ? sku.dimensions.lengthMm / 10 : 0),
    price: Number(sku.price ?? 0),
    promotionalPrice: sku.promotionalPrice,
    costPrice: Number(sku.costPrice ?? 0),
    ncm: sku.ncm || '4901.99.00',
    cfop: sku.cfop || '5102',
  };
}

function resolveEbookFileMetadata(file: File): {
  safeName: string;
  format: string;
  contentType: string;
} {
  const safeName = file.name.replace(/,/g, '_');
  const lowerName = safeName.toLowerCase();
  if (lowerName.endsWith('.epub')) {
    return {
      safeName,
      format: 'EPUB',
      contentType: file.type || 'application/epub+zip',
    };
  }
  if (lowerName.endsWith('.mobi')) {
    return {
      safeName,
      format: 'MOBI',
      contentType: file.type || 'application/x-mobipocket-ebook',
    };
  }
  if (lowerName.endsWith('.azw3')) {
    return {
      safeName,
      format: 'AZW3',
      contentType: file.type || 'application/vnd.amazon.ebook',
    };
  }
  return {
    safeName,
    format: 'PDF',
    contentType: file.type || 'application/pdf',
  };
}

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
  /** Todos os produtos: busca página por página até a última. */
  async listAllProducts(params?: { active?: boolean }): Promise<Product[]> {
    const size = 500;
    const byId = new Map<string, Product>(); // um título alterado durante a busca pode repetir o produto em duas páginas
    for (let page = 0; ; page += 1) {
      const { data } = await apiClient.get<Product[]>('/api/v1/products', {
        params: { ...params, page, size },
      });
      data.forEach((p) => byId.set(p.id, p));
      if (data.length < size) return [...byId.values()];
    }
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
    const tenantId = getStoredTenantId();
    const response = await apiClient.post<Product>('/api/v1/products', {
      tenantId,
      title: data.title.trim(),
      slug: data.slug?.trim() || undefined,
      synopsis: data.synopsis?.trim() || undefined,
      categoryId: data.categoryId || undefined,
      publisherId: data.publisherId || undefined,
      productType: 'BOOK' as ProductType,
      authors: (data.authorIds || []).filter(Boolean).map((authorId, idx) => ({
        authorId,
        role: 'AUTHOR',
        displayOrder: idx,
      })),
      initialSkus: (data.skus || []).map((sku) => buildCreateSkuPayload(tenantId, sku)),
    });
    return response.data;
  },

  /** Sem `authorIds`, os autores do produto são mantidos. */
  async updateProduct(id: string, data: Partial<Product> & Pick<Product, 'active'>): Promise<Product> {
    const payload: Record<string, unknown> = {
      title: data.title?.trim(),
      subtitle: data.subtitle,
      slug: data.slug?.trim() || undefined,
      synopsis: data.synopsis?.trim() || undefined,
      categoryId: data.categoryId || undefined,
      publisherId: data.publisherId || undefined,
      productType: data.productType,
      // Obrigatório: a API trata ausência como "desativado", e um valor fixo reativaria o produto sem avisar
      active: data.active,
    };
    if (data.authorIds) {
      payload.authors = data.authorIds.filter(Boolean).map((authorId, idx) => ({
        authorId,
        role: 'AUTHOR',
        displayOrder: idx,
      }));
    }
    const response = await apiClient.put<Product>(`/api/v1/products/${id}`, payload);
    return response.data;
  },

  /** Coloca ou tira o produto de venda na loja. Num kit, a variação acompanha. */
  async setProductActive(id: string, active: boolean): Promise<void> {
    await apiClient.patch(`/api/v1/products/${id}/status`, null, { params: { active } });
  },

  async deleteProduct(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/products/${id}`);
  },

  // --- SKUs ---
  async getSkuById(skuId: string): Promise<Sku> {
    const response = await apiClient.get<Sku>(`/api/v1/products/skus/${skuId}`);
    return response.data;
  },

  async createSku(productId: string, data: Partial<Sku>): Promise<Sku> {
    const tenantId = getStoredTenantId();
    const response = await apiClient.post<Sku>(
      `/api/v1/products/${productId}/skus`,
      buildCreateSkuPayload(tenantId, data)
    );
    return response.data;
  },

  async updateSku(skuId: string, data: Partial<Sku>): Promise<Sku> {
    const digital = isDigitalSku(data);
    const response = await apiClient.put<Sku>(`/api/v1/products/skus/${skuId}`, {
      barcode: (data.barcode || data.ean13)?.trim() || undefined,
      isbn: data.isbn?.trim() || undefined,
      bindingType: data.bindingType,
      editionYear: data.editionYear,
      volume: data.volume,
      pages: data.pages,
      catalogingSheetText: data.catalogingSheetText,
      weightGrams: digital ? 0 : Math.max(0, Math.round(data.weightGrams ?? 0)),
      height: digital ? 0 : (data.dimensions?.heightMm ? data.dimensions.heightMm / 10 : undefined),
      width: digital ? 0 : (data.dimensions?.widthMm ? data.dimensions.widthMm / 10 : undefined),
      depth: digital ? 0 : (data.dimensions?.lengthMm ? data.dimensions.lengthMm / 10 : undefined),
      price: Number(data.price ?? 0),
      promotionalPrice: data.promotionalPrice,
      costPrice: Number(data.costPrice ?? 0),
      ncm: data.ncm || '4901.99.00',
      cfop: data.cfop || '5102',
      active: data.active ?? true,
    });
    return response.data;
  },

  /** Coloca ou tira a variação de venda, na loja e no PDV. */
  async setSkuActive(skuId: string, active: boolean): Promise<void> {
    await apiClient.patch(`/api/v1/products/skus/${skuId}/status`, null, { params: { active } });
  },

  async setSkuDistribution(skuId: string, value: SkuDistribution): Promise<void> {
    await apiClient.patch(`/api/v1/products/skus/${skuId}/distribution`, null, { params: { value } });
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

  /** Se quem está logado pode baixar: comprou (avulso ou em kit), é gratuito ou é da equipe. */
  async canDownloadEbook(skuId: string): Promise<boolean> {
    const response = await apiClient.get<{ canDownload: boolean }>(`/api/v1/products/skus/${skuId}/ebook-access`);
    return response.data.canDownload;
  },

  async getEbookDownloadUrl(skuId: string, s3Key?: string): Promise<string> {
    const response = await apiClient.get<string>(
      `/api/v1/products/skus/${skuId}/download-ebook-url`,
      { params: s3Key ? { s3Key } : {} }
    );
    return response.data;
  },

  async uploadSkuEbookFiles(
    sku: Sku,
    files: File[],
    options?: { replacePrimary?: boolean; onProgress?: (percent: number) => void }
  ): Promise<void> {
    if (!files || files.length === 0) return;
    const complementKeys: string[] = [];
    // Escolhidos juntos, entram na ordem do nome: "Capítulo 2" antes de "Capítulo 10"
    const ordered = [...files].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));

    for (let i = 0; i < ordered.length; i++) {
      const file = ordered[i];
      const { safeName, format, contentType } = resolveEbookFileMetadata(file);
      const presigned = await this.getEbookUploadUrl(sku.id, safeName, contentType);
      await this.uploadBinaryToPresignedUrl(presigned.uploadUrl, file, contentType, (pct) => {
        if (options?.onProgress) {
          options.onProgress(Math.round(((i + pct / 100) / files.length) * 100));
        }
      });

      if (i === 0 && (!sku.ebookMetadata || options?.replacePrimary)) {
        await this.registerSkuEbook(sku.id, {
          fileS3Key: presigned.s3Key,
          fileFormat: format,
          fileSizeBytes: file.size,
          drmEnabled: false,
        });
      } else {
        complementKeys.push(presigned.s3Key);
      }
    }

    if (complementKeys.length > 0) {
      const nextSheet = appendEbookComplementKeys(sku.catalogingSheetText, complementKeys);
      await this.updateSku(sku.id, {
        ...sku,
        catalogingSheetText: nextSheet,
        weightGrams: isDigitalSku(sku) ? 0 : sku.weightGrams,
      });
    }
  },

  /** Cria a variação e-book do mesmo livro com os arquivos que estavam na variação impressa. */
  async createEbookVersion(skuId: string, data: { price: number; isbn?: string }): Promise<Sku> {
    const response = await apiClient.post<Sku>(`/api/v1/products/skus/${skuId}/ebook-version`, data);
    return response.data;
  },

  /** Publica um arquivo da variação como amostra ou sumário, aberto a qualquer visitante. */
  async publishSample(skuId: string, s3Key: string): Promise<Sku> {
    const response = await apiClient.post<Sku>(`/api/v1/products/skus/${skuId}/samples`, { s3Key });
    return response.data;
  },

  async uploadSample(skuId: string, file: File): Promise<Sku> {
    const { safeName } = resolveEbookFileMetadata(file);
    const presigned = await this.getEbookUploadUrl(skuId, safeName, 'application/pdf');
    await this.uploadBinaryToPresignedUrl(presigned.uploadUrl, file, 'application/pdf');
    return this.publishSample(skuId, presigned.s3Key);
  },

  async removeSkuPreview(sku: Sku, url: string): Promise<Sku> {
    return this.updateSku(sku.id, { ...sku, catalogingSheetText: removePreviewUrl(sku.catalogingSheetText, url) });
  },

  /** Passa a variação para a ficha de outro livro. */
  async moveSku(skuId: string, productId: string): Promise<Sku> {
    const response = await apiClient.patch<Sku>(`/api/v1/products/skus/${skuId}/product`, { productId });
    return response.data;
  },

  async removeSkuEbookComplement(sku: Sku, s3Key: string): Promise<Sku> {
    const nextSheet = removeEbookComplementKey(sku.catalogingSheetText, s3Key);
    return this.updateSku(sku.id, {
      ...sku,
      catalogingSheetText: nextSheet,
      weightGrams: isDigitalSku(sku) ? 0 : sku.weightGrams,
    });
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
      fiscalAllocationPercentage?: number;
      fiscalAllocatedAmount?: number;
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
            fiscalAllocationPercentage: it.fiscalAllocationPercentage,
            fiscalAllocatedAmount: it.fiscalAllocatedAmount,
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

  async updateKit(
    productId: string,
    skuId: string,
    data: {
      title: string;
      subtitle?: string;
      slug?: string;
      synopsis?: string;
      categoryId?: string;
      publisherId?: string;
      active?: boolean;
      isbn?: string;
      barcode?: string;
      bindingType?: Sku['bindingType'];
      price: number;
      costPrice?: number;
      weightGrams?: number;
      ncm?: string;
      cfop?: string;
      items: Array<{
        itemSkuId: string;
        quantity: number;
        bundleType?: BundleType;
        discountPercentage?: number;
        fiscalAllocationPercentage?: number;
        fiscalAllocatedAmount?: number;
      }>;
      syncImagesIfEmpty?: Array<{ imageUrl: string; s3Key?: string }>;
    }
  ): Promise<Product> {
    await apiClient.put<Product>(`/api/v1/products/${productId}`, {
      title: data.title.trim(),
      subtitle: data.subtitle,
      slug: data.slug || undefined,
      synopsis: data.synopsis?.trim() || undefined,
      categoryId: data.categoryId || undefined,
      publisherId: data.publisherId,
      productType: 'BUNDLE' as ProductType,
      active: data.active ?? true,
    });

    await apiClient.put<Sku>(`/api/v1/products/skus/${skuId}`, {
      barcode: data.barcode?.trim() || undefined,
      isbn: data.isbn?.trim() || undefined,
      bindingType: data.bindingType || 'OUTRO',
      weightGrams: Math.max(0, Math.round(data.weightGrams ?? 0)),
      price: data.price,
      costPrice: data.costPrice ?? 0,
      ncm: data.ncm || '4901.99.00',
      cfop: data.cfop || '5102',
      active: data.active ?? true,
      bundleItems: data.items.map((it) => ({
        itemSkuId: it.itemSkuId,
        quantity: Math.max(1, Math.round(it.quantity)),
        bundleType: it.bundleType ?? 'DYNAMIC_VIRTUAL',
        discountPercentage: it.discountPercentage ?? 0,
        fiscalAllocationPercentage: it.fiscalAllocationPercentage,
        fiscalAllocatedAmount: it.fiscalAllocatedAmount,
      })),
    });

    let refreshed = await this.getProductById(productId);
    if (
      (!refreshed.images || refreshed.images.length === 0) &&
      data.syncImagesIfEmpty &&
      data.syncImagesIfEmpty.length > 0
    ) {
      const seenUrls = new Set<string>();
      const uniqueImages = data.syncImagesIfEmpty.filter((img) => {
        const url = img.imageUrl?.trim();
        if (!url || seenUrls.has(url)) return false;
        seenUrls.add(url);
        return true;
      });

      let registeredAny = false;
      for (let idx = 0; idx < uniqueImages.length; idx++) {
        const img = uniqueImages[idx];
        const imageUrl = img.imageUrl.trim();
        try {
          await this.registerProductImage(productId, {
            skuId,
            s3Key:
              img.s3Key?.trim() ||
              deriveS3KeyFromUrl(imageUrl, `kits/${productId}/item-${idx + 1}.jpg`),
            imageUrl,
            primary: idx === 0,
          });
          registeredAny = true;
        } catch {
          // Não bloqueia a atualização do kit se alguma imagem falhar ao vincular
        }
      }

      if (registeredAny) {
        try {
          refreshed = await this.getProductById(productId);
        } catch {
          // mantém refreshed
        }
      }
    }

    return refreshed;
  },

  // --- Importação em Lote de Planilhas (Streaming XLSX/CSV) ---
  async importSpreadsheet(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<ImportSpreadsheetResult> {
    const formData = new FormData();
    formData.append('file', file);

    const { data } = await apiClient.post<{
      totalProcessed: number;
      successCount: number;
      failureCount: number;
      errors: Array<{ rowNumber: number; skuCode: string; title: string; errorMessage: string }>;
    }>(
      '/api/v1/products/import',
      formData,
      {
        // Planilha grande leva mais que os 30 s padrão
        timeout: 5 * 60 * 1000,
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
    return {
      totalRows: data.totalProcessed,
      successCount: data.successCount,
      failureCount: data.failureCount,
      errors: data.errors.map((e) => ({
        rowNumber: e.rowNumber,
        skuOrTitle: e.skuCode && e.skuCode !== 'N/A' ? e.skuCode : e.title,
        reason: e.errorMessage,
      })),
    };
  },
};
