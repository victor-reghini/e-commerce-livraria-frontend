export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  active: boolean;
  createdAt?: string;
}

export interface Author {
  id: string;
  name: string;
  biography?: string;
  nationality?: string;
  active: boolean;
  createdAt?: string;
}

export interface Publisher {
  id: string;
  name: string;
  cnpj?: string;
  website?: string;
  active: boolean;
  createdAt?: string;
}

export type BindingType = 'BROCHURA' | 'CAPA_DURA' | 'ESPIRAL' | 'EBOOK' | 'OUTRO';

export interface SkuDimensions {
  heightMm: number;
  widthMm: number;
  lengthMm: number;
}

export interface Sku {
  id: string;
  productId: string;
  skuCode: string;
  ean13?: string;
  isbn: string;
  bindingType: BindingType;
  price: number;
  costPrice: number;
  weightGrams: number;
  dimensions?: SkuDimensions;
  stockQuantity: number;
  coverUrl?: string;
  ebookUrl?: string;
  isKit: boolean;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  synopsis?: string;
  categoryId?: string;
  category?: Category;
  authorIds: string[];
  authors?: Author[];
  publisherId?: string;
  publisher?: Publisher;
  skus: Sku[];
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface KitConstituentItem {
  skuId: string;
  skuCode: string;
  title: string;
  quantity: number;
  unitPrice: number;
}

export interface KitVirtualStock {
  skuId: string;
  skuCode: string;
  availableVirtualStock: number;
  limitingSkuId?: string;
  limitingSkuCode?: string;
  limitingItemStock?: number;
}

export interface FiscalDecompositionItem {
  skuId: string;
  skuCode: string;
  title: string;
  ncm: string;
  origin: string;
  quantity: number;
  unitProportion: number;
  calculatedTotal: number;
  roundingAdjustmentCents: number;
}

export interface FiscalDecomposition {
  kitSkuId: string;
  invoicedTotal: number;
  items: FiscalDecompositionItem[];
  totalRoundingAdjustmentCents: number;
}

export interface ImportErrorDetail {
  rowNumber: number;
  skuOrTitle: string;
  field: string;
  invalidData: string;
  reason: string;
}

export interface ImportSpreadsheetResult {
  totalRows: number;
  successCount: number;
  failureCount: number;
  errors: ImportErrorDetail[];
}

export interface PresignedUrlResponse {
  uploadUrl: string;
  fileKey: string;
  publicUrl: string;
  expiresInSeconds: number;
}
