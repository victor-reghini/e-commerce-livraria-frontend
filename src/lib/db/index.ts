import Dexie, { type EntityTable } from 'dexie';
import type { PaymentMethod } from '@/types/pos';

export interface LocalCatalogItem {
  id: string; // skuId
  companyId?: string;
  productId: string;
  title: string;
  sku: string;
  ean?: string;
  isbn?: string;
  price: number;
  catalogPrice?: number;
  /** Preço Promocional em vigor hoje. */
  promotionalPrice?: number;
  /** Promoção cadastrada, mesmo agendada: o preço do dia é recalculado sem internet (ver withPriceOfDay). */
  registeredPromotionalPrice?: number;
  promotionStartsOn?: string;
  promotionEndsOn?: string;
  eventPrice?: number;
  isEventPrice?: boolean;
  promoSource?: 'EVENT' | 'SITE';
  /** Disponível para venda: zero quando o item está desativado. */
  stock: number;
  /** Desativado no Catálogo: aparece na busca só para consulta. */
  inactive?: boolean;
  /** Unidades que o sistema registra na filial, mesmo desativado. */
  physicalStock?: number;
  coverUrl?: string;
  updatedAt: string;
}

export interface LocalCashShift {
  id: string;
  companyId: string;
  operatorId: string;
  operatorName: string;
  openedAt: string;
  closedAt?: string;
  initialCash: number;
  currentCash: number;
  status: 'OPEN' | 'CLOSED';
}

export interface LocalOfflineSale {
  id: string;
  clientUuid: string; // UUID v4 único para idempotência
  companyId: string;
  shiftId: string;
  operatorId: string;
  saleNumber?: string;
  customerName?: string;
  customerCpfCnpj?: string;
  discount?: number;
  createdAt: string;
  items: Array<{
    skuId: string;
    skuCode: string;
    title: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  payments: Array<{
    method: PaymentMethod;
    amount: number;
  }>;
  totalAmount: number;
  changeAmount?: number;
  synced: boolean;
  syncedAt?: string;
  syncError?: string;
}

export interface LocalSyncQueueItem {
  id?: number;
  type: 'SALE' | 'SUPPLY' | 'BLEED' | 'AUDIT_SCAN';
  payload: Record<string, unknown>;
  createdAt: string;
  retries: number;
  lastError?: string;
  status: 'PENDING' | 'SYNCING' | 'FAILED' | 'COMPLETED';
}

export interface LocalEventPrice {
  id: string; // `${companyId}:${skuId}`
  companyId: string;
  skuId: string;
  skuCode: string;
  title: string;
  catalogPrice: number;
  eventPrice: number;
  updatedAt: string;
}

class PdvDatabase extends Dexie {
  catalog!: EntityTable<LocalCatalogItem, 'id'>;
  cashShifts!: EntityTable<LocalCashShift, 'id'>;
  offlineSales!: EntityTable<LocalOfflineSale, 'id'>;
  syncQueue!: EntityTable<LocalSyncQueueItem, 'id'>;
  eventPrices!: EntityTable<LocalEventPrice, 'id'>;

  constructor() {
    super('PdvOfflineDb');
    this.version(1).stores({
      catalog: 'id, sku, ean, isbn, title, updatedAt',
      cashShifts: 'id, companyId, operatorId, status, openedAt',
      offlineSales: 'id, clientUuid, companyId, shiftId, synced, createdAt',
      syncQueue: '++id, type, status, createdAt',
    });
    this.version(2).stores({
      catalog: 'id, sku, ean, isbn, title, updatedAt',
      cashShifts: 'id, companyId, operatorId, status, openedAt',
      offlineSales: 'id, clientUuid, companyId, shiftId, synced, createdAt',
      syncQueue: '++id, type, status, createdAt',
      eventPrices: 'id, companyId, skuId, updatedAt',
    });
    this.version(3).stores({
      catalog: 'id, companyId, sku, ean, isbn, title, updatedAt',
      cashShifts: 'id, companyId, operatorId, status, openedAt',
      offlineSales: 'id, clientUuid, companyId, shiftId, synced, createdAt',
      syncQueue: '++id, type, status, createdAt',
      eventPrices: 'id, companyId, skuId, updatedAt',
    });
  }
}

export const pdvDb = new PdvDatabase();
