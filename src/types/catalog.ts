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

export type ProductType = 'BOOK' | 'RETAIL' | 'BUNDLE';

export type BundleType = 'DYNAMIC_VIRTUAL' | 'PHYSICAL_PRE_ASSEMBLED';

export type BindingType = 'BROCHURA' | 'CAPA_DURA' | 'ESPIRAL' | 'DIGITAL_EBOOK' | 'EBOOK' | 'OUTRO';

export interface BundleItemResponse {
  itemSkuId: string;
  itemSkuCode: string;
  itemTitle: string;
  itemPrice: number;
  quantity: number;
  bundleType: BundleType;
  discountPercentage?: number;
  fiscalAllocationPercentage?: number;
  fiscalAllocatedAmount?: number;
  itemProductId?: string;
  itemProductSlug?: string;
  itemCoverUrl?: string;
  itemPromotionalPrice?: number;
}

export interface SkuDimensions {
  heightMm?: number;
  widthMm?: number;
  lengthMm?: number;
  height?: number;
  width?: number;
  depth?: number;
}

export interface ProductImage {
  id: string;
  skuId?: string;
  imageUrl: string;
  s3Key?: string;
  primary: boolean;
  displayOrder: number;
}

export interface EbookMetadata {
  id: string;
  fileS3Key: string;
  fileFormat: string;
  fileSizeBytes: number;
  drmEnabled: boolean;
  fileName?: string;
}

export interface ProductAttachment {
  label: string;
  kind: 'PREVIEW_PDF' | 'EBOOK_COMPLEMENT';
  url?: string;
  s3Key?: string;
  fileName: string;
}

/** Como a loja entrega a variação: vendida, doada mediante aprovação ou baixada de graça */
export type SkuDistribution = 'VENDA' | 'DOACAO' | 'DOWNLOAD_GRATUITO';

export interface Sku {
  id: string;
  productId: string;
  skuCode: string;
  barcode?: string;
  ean13?: string;
  isbn: string;
  bindingType: BindingType;
  editionYear?: number;
  volume?: string;
  pages?: number;
  catalogingSheetText?: string;
  price: number;
  promotionalPrice?: number;
  costPrice: number;
  ncm?: string;
  cfop?: string;
  weightGrams: number;
  dimensions?: SkuDimensions;
  stockQuantity?: number;
  availableStock?: number;
  coverUrl?: string;
  images?: ProductImage[];
  ebookMetadata?: EbookMetadata | null;
  attachments?: ProductAttachment[];
  ebookUrl?: string;
  isKit?: boolean;
  isBundle?: boolean;
  bundleItems?: BundleItemResponse[];
  isEbook?: boolean;
  distribution?: SkuDistribution;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  title: string;
  subtitle?: string;
  slug: string;
  synopsis?: string;
  categoryId?: string;
  categoryName?: string;
  category?: Category;
  authorIds?: string[];
  authors?: Array<Author & { authorId?: string; authorName?: string; role?: string }>;
  publisherId?: string;
  publisherName?: string;
  publisher?: Publisher;
  productType?: ProductType;
  skus: Sku[];
  coverUrl?: string;
  images?: ProductImage[];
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
  costPrice?: number;
  weightGrams?: number;
  ncm?: string;
  coverUrl?: string;
  images?: Array<{ imageUrl: string; s3Key?: string }>;
  fiscalAllocationPercentage?: number;
  fiscalAllocatedAmount?: number;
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
  s3Key: string;
  expiresInSeconds: number;
}
