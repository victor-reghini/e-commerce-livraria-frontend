export type PromotionStatus = 'SEM_PROMOCAO' | 'AGENDADA' | 'EM_VIGOR' | 'ENCERRADA' | 'SEM_EFEITO';

export interface PromotionItem {
  skuId: string;
  productId: string;
  title: string;
  skuCode: string;
  isbn: string | null;
  bindingType: string | null;
  volume: string | null;
  categoryName: string | null;
  publisherName: string | null;
  price: number;
  promotionalPrice: number | null;
  discountPercentage: number | null;
  startsOn: string | null;
  endsOn: string | null;
  status: PromotionStatus;
  forSale: boolean;
}

export interface PromotionPage {
  items: PromotionItem[];
  totalItems: number;
  page: number;
  size: number;
  counts: Partial<Record<PromotionStatus, number>>;
}

export interface PromotionFilter {
  query?: string;
  status?: PromotionStatus;
  categoryId?: string;
  publisherId?: string;
}

/** Sem preço e sem desconto, encerra a promoção. */
export interface PromotionChange {
  skuId: string;
  promotionalPrice?: number | null;
  discountPercentage?: number;
  startsOn?: string | null;
  endsOn?: string | null;
}

export interface PromotionImportRow {
  line: number;
  skuId: string | null;
  code: string | null;
  title: string | null;
  price: number | null;
  currentPromotionalPrice: number | null;
  currentStartsOn: string | null;
  currentEndsOn: string | null;
  promotionalPrice: number | null;
  startsOn: string | null;
  endsOn: string | null;
  action: 'SEM_MUDANCA' | 'DEFINIR' | 'ENCERRAR' | null;
  warning: string | null;
  error: string | null;
}

export interface PromotionImportPreview {
  totalRows: number;
  changes: number;
  unchanged: number;
  errors: number;
  rows: PromotionImportRow[];
}
