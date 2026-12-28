import type { LocalCatalogItem } from '@/lib/db';

/** Dia de hoje (AAAA-MM-DD) no horário de Brasília, o mesmo que a API usa para começar e terminar promoções. */
export function storeToday(at: Date | number = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(at);
}

/**
 * Preço do item no caixa hoje. Nas outras telas a API já devolve só a promoção em vigor; aqui o catálogo fica guardado
 * no aparelho e a promoção precisa começar e terminar mesmo sem internet (regra igual à de Promotion.java).
 * O preço do evento, quando existe, vale mais que o da loja.
 */
export function withPriceOfDay(item: LocalCatalogItem, today = storeToday()): LocalCatalogItem {
  const catalogPrice = item.catalogPrice ?? item.price;
  // Itens guardados por uma versão anterior do PDV só têm promotionalPrice
  const promo = item.registeredPromotionalPrice ?? item.promotionalPrice;
  const sitePromo =
    promo !== undefined &&
    promo > 0 &&
    promo < catalogPrice &&
    (!item.promotionStartsOn || today >= item.promotionStartsOn) &&
    (!item.promotionEndsOn || today <= item.promotionEndsOn)
      ? promo
      : undefined;
  const hasEventPrice = item.eventPrice !== undefined && item.eventPrice !== null;
  const isEventPrice = hasEventPrice && item.eventPrice !== catalogPrice;

  return {
    ...item,
    catalogPrice,
    promotionalPrice: sitePromo,
    price: hasEventPrice ? item.eventPrice! : (sitePromo ?? catalogPrice),
    isEventPrice,
    promoSource: isEventPrice ? 'EVENT' : !hasEventPrice && sitePromo !== undefined ? 'SITE' : undefined,
  };
}
