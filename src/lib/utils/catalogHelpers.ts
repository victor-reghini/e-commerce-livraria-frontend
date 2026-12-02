import type { Product, Sku } from '@/types/catalog';

const RAW_FILE_LINE_PATTERNS = [
  /^sum[aá]rio\s*\/\s*pr[eé]via\s*\(pdf\)\s*:/i,
  /^arquivos?\s+complementares?\s*\(e-?book\)\s*:/i,
];

const RAW_FILE_PATH_OR_URL_REGEX = /(?:https?:\/\/|s3:\/\/|tenants\/)/i;

/**
 * Remove linhas com URLs de arquivos ou caminhos internos de storage da ficha catalográfica
 * para que URLs nunca apareçam como texto bruto na interface.
 */
export function sanitizeCatalogingSheetText(text?: string | null): string {
  if (!text) return '';
  return text
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (RAW_FILE_LINE_PATTERNS.some((pattern) => pattern.test(trimmed))) {
        return false;
      }
      if (RAW_FILE_PATH_OR_URL_REGEX.test(trimmed)) {
        return false;
      }
      return true;
    })
    .join('\n')
    .trim();
}

/**
 * Extrai links de prévia/sumário em PDF presentes em fichas catalográficas legadas
 * para mantê-los acessíveis exclusivamente dentro de botões ou links clicáveis.
 */
export function extractPreviewLinksFromCatalogingSheet(
  text?: string | null
): Array<{ label: string; url: string }> {
  if (!text) return [];
  const results: Array<{ label: string; url: string }> = [];
  const seen = new Set<string>();

  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!/^sum[aá]rio\s*\/\s*pr[eé]via\s*\(pdf\)\s*:/i.test(trimmed)) {
      continue;
    }
    const urlMatch = trimmed.match(/https?:\/\/\S+/i);
    if (urlMatch && !seen.has(urlMatch[0])) {
      seen.add(urlMatch[0]);
      results.push({
        label: 'Sumário / Prévia (PDF)',
        url: urlMatch[0],
      });
    }
  }

  return results;
}

/**
 * Resolve o estoque disponível de um SKU.
 * Para kits sem saldo próprio definido, calcula a quantidade disponível pelo
 * mínimo de kits montáveis a partir do estoque dos itens constituintes.
 */
export function resolveSkuAvailableStock(
  sku: Sku,
  stockMap?: Record<string, number>,
  allProducts?: Product[]
): number {
  const hasDirectInMap = Boolean(
    stockMap && Object.prototype.hasOwnProperty.call(stockMap, sku.id)
  );
  const directStock = hasDirectInMap
    ? stockMap![sku.id]
    : (sku.availableStock ?? sku.stockQuantity);

  const isKit =
    Boolean(sku.isBundle || sku.isKit) &&
    Boolean(sku.bundleItems && sku.bundleItems.length > 0);

  if (!isKit) {
    return Math.max(0, directStock ?? 0);
  }

  if (directStock !== undefined && directStock !== null && directStock > 0) {
    return directStock;
  }

  let minKits = Infinity;
  for (const item of sku.bundleItems || []) {
    let componentStock = 0;
    if (stockMap && Object.prototype.hasOwnProperty.call(stockMap, item.itemSkuId)) {
      componentStock = stockMap[item.itemSkuId];
    } else if (allProducts) {
      for (const p of allProducts) {
        const matched = p.skus?.find((s) => s.id === item.itemSkuId);
        if (matched) {
          componentStock = matched.availableStock ?? matched.stockQuantity ?? 0;
          break;
        }
      }
    }
    const possible = Math.floor(Math.max(0, componentStock) / Math.max(1, item.quantity));
    if (possible < minKits) {
      minKits = possible;
    }
  }

  return minKits === Infinity ? 0 : Math.max(0, minKits);
}

/**
 * Preenche no mapa de estoque por empresa a disponibilidade virtual de kits
 * que não possuem saldo próprio positivo cadastrado.
 */
export function enrichStockMapWithBundles(
  stockMap: Record<string, number>,
  products: Product[]
): Record<string, number> {
  const enriched: Record<string, number> = { ...stockMap };
  for (const p of products) {
    for (const s of p.skus || []) {
      const isKit =
        Boolean(s.isBundle || s.isKit) &&
        Boolean(s.bundleItems && s.bundleItems.length > 0);
      if (isKit && (enriched[s.id] ?? 0) <= 0) {
        enriched[s.id] = resolveSkuAvailableStock(s, stockMap, products);
      }
    }
  }
  return enriched;
}
