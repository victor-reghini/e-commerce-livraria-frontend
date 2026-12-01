import { pdvDb, type LocalEventPrice } from '@/lib/db';
import type { StockTransfer } from '@/types/stock';

export interface EventPriceInput {
  skuId: string;
  skuCode: string;
  title: string;
  catalogPrice: number;
  eventPrice: number;
}

/**
 * Persiste preços personalizados de evento localmente no Dexie.js (PDV offline-first).
 * Não altera os preços do catálogo da loja online.
 */
export async function saveEventPrices(
  companyId: string,
  items: EventPriceInput[]
): Promise<void> {
  if (typeof window === 'undefined' || !companyId || items.length === 0) return;
  const now = new Date().toISOString();
  const records: LocalEventPrice[] = items.map((item) => ({
    id: `${companyId}:${item.skuId}`,
    companyId,
    skuId: item.skuId,
    skuCode: item.skuCode,
    title: item.title,
    catalogPrice: item.catalogPrice,
    eventPrice: item.eventPrice,
    updatedAt: now,
  }));
  await pdvDb.eventPrices.bulkPut(records);
}

/**
 * Sincroniza preços personalizados a partir das remessas REMESSA_EVENTO do evento
 * e retorna o mapa { skuId: eventPrice } para consumo no PDV.
 */
export async function syncEventPricesFromTransfers(
  companyId: string,
  transfers: StockTransfer[]
): Promise<Record<string, number>> {
  const priceMap = await getEventPriceMap(companyId);
  if (typeof window === 'undefined' || !companyId) return priceMap;

  const remessas = [...transfers]
    .filter((t) => t.transferType === 'REMESSA_EVENTO' && t.destinationCompanyId === companyId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const toPersist: EventPriceInput[] = [];
  for (const tr of remessas) {
    for (const item of tr.items || []) {
      if (typeof item.unitPrice === 'number' && item.unitPrice >= 0) {
        priceMap[item.skuId] = item.unitPrice;
        toPersist.push({
          skuId: item.skuId,
          skuCode: item.skuCode,
          title: item.title,
          catalogPrice: item.unitPrice,
          eventPrice: item.unitPrice,
        });
      }
    }
  }

  if (toPersist.length > 0) {
    await saveEventPrices(companyId, toPersist);
  }
  return priceMap;
}

/**
 * Consulta o mapa de preços personalizados do evento em cache local (offline-ready).
 */
export async function getEventPriceMap(companyId: string): Promise<Record<string, number>> {
  if (typeof window === 'undefined' || !companyId) return {};
  const entries = await pdvDb.eventPrices.where('companyId').equals(companyId).toArray();
  const map: Record<string, number> = {};
  for (const entry of entries) {
    map[entry.skuId] = entry.eventPrice;
  }
  return map;
}
