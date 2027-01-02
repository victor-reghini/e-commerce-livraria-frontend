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

const EBOOK_COMPLEMENT_PREFIX = 'Arquivos Complementares (E-book):';
const EBOOK_COMPLEMENT_LINE_REGEX = /^arquivos?\s+complementares?\s*\(e-?book\)\s*:/i;

const SKU_FORMAT_LABELS: Record<string, string> = {
  BROCHURA: 'Impresso (brochura)',
  CAPA_DURA: 'Impresso (capa dura)',
  ESPIRAL: 'Impresso (espiral)',
  DIGITAL_EBOOK: 'E-book',
  EBOOK: 'E-book',
};

/** Nome do formato para o cliente. */
export function skuFormatLabel(sku?: { bindingType?: string | null } | null): string {
  return SKU_FORMAT_LABELS[sku?.bindingType || ''] || 'Impresso';
}

/**
 * Livro digital: sem peso, estoque nem envio. Vale a encadernação, e não a existência de arquivo, porque um livro
 * impresso também pode ter arquivos (amostra, sumário, material extra).
 */
export function isDigitalSku(sku?: { bindingType?: string | null } | null): boolean {
  return sku?.bindingType === 'DIGITAL_EBOOK' || sku?.bindingType === 'EBOOK';
}

/**
 * Acrescenta chaves S3 complementares de e-book em catalogingSheetText preservando demais linhas.
 */
export function appendEbookComplementKeys(
  sheetText: string | undefined | null,
  newKeys: string[]
): string {
  const existingKeys: string[] = [];
  const otherLines: string[] = [];

  for (const rawLine of (sheetText || '').split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (EBOOK_COMPLEMENT_LINE_REGEX.test(trimmed)) {
      const colonIdx = trimmed.indexOf(':');
      const keysRaw = colonIdx >= 0 ? trimmed.slice(colonIdx + 1) : '';
      for (const part of keysRaw.split(',')) {
        const key = part.trim();
        if (key && !existingKeys.includes(key)) {
          existingKeys.push(key);
        }
      }
    } else {
      otherLines.push(trimmed);
    }
  }

  for (const rawKey of newKeys) {
    const key = rawKey.trim();
    if (key && !existingKeys.includes(key)) {
      existingKeys.push(key);
    }
  }

  if (existingKeys.length > 0) {
    otherLines.push(`${EBOOK_COMPLEMENT_PREFIX} ${existingKeys.join(', ')}`);
  }

  return otherLines.join('\n');
}

/**
 * Remove uma chave S3 complementar de e-book de catalogingSheetText preservando demais linhas.
 */
export function removeEbookComplementKey(
  sheetText: string | undefined | null,
  keyToRemove: string
): string {
  const target = keyToRemove.trim();
  const remainingKeys: string[] = [];
  const otherLines: string[] = [];

  for (const rawLine of (sheetText || '').split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (EBOOK_COMPLEMENT_LINE_REGEX.test(trimmed)) {
      const colonIdx = trimmed.indexOf(':');
      const keysRaw = colonIdx >= 0 ? trimmed.slice(colonIdx + 1) : '';
      for (const part of keysRaw.split(',')) {
        const key = part.trim();
        if (key && key !== target && !remainingKeys.includes(key)) {
          remainingKeys.push(key);
        }
      }
    } else {
      otherLines.push(trimmed);
    }
  }

  if (remainingKeys.length > 0) {
    otherLines.push(`${EBOOK_COMPLEMENT_PREFIX} ${remainingKeys.join(', ')}`);
  }

  return otherLines.join('\n');
}

/** Tira da ficha a linha de uma amostra ou sumário publicado. */
export function removePreviewUrl(sheetText: string | undefined | null, url: string): string {
  return (sheetText || '')
    .split(/\r?\n/)
    .filter((line) => !(RAW_FILE_LINE_PATTERNS[0].test(line.trim()) && line.trim().endsWith(url)))
    .join('\n');
}

/** Arquivos do livro digital, na ordem de leitura: o principal e os demais (um livro pode vir dividido em capítulos). */
export function ebookFiles(sku: Pick<Sku, 'ebookMetadata' | 'attachments'>): { s3Key: string; name: string }[] {
  const files = (sku.attachments || []).flatMap((a) =>
    a.kind === 'EBOOK_COMPLEMENT' && a.s3Key ? [{ s3Key: a.s3Key, name: ebookFileLabel(a.s3Key) }] : []
  );
  const main = sku.ebookMetadata?.fileS3Key;
  return main ? [{ s3Key: main, name: ebookFileLabel(main) }, ...files] : files;
}

/** Nome legível de uma amostra: "Sumario-do-livro.pdf" vira "Sumario do livro". */
export function previewName(fileName: string): string {
  return ebookFileLabel(fileName).replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim();
}

/** Tira o identificador que o envio põe na frente do nome ("<uuid>-Capitulo-1.pdf"). */
function ebookFileLabel(s3Key: string): string {
  return s3Key.slice(s3Key.lastIndexOf('/') + 1).replace(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-/i, '');
}

/** Etiqueta da variação que não é vendida: para doação ou para download gratuito. */
export function distributionLabel(sku?: Pick<Sku, 'distribution'> | null): string | null {
  if (sku?.distribution === 'DOACAO') return 'Para doação';
  if (sku?.distribution === 'DOWNLOAD_GRATUITO') return 'Download gratuito';
  return null;
}

/**
 * Formatos que a loja oferece, na ordem em que aparecem: impressos com estoque, e-book e impressos esgotados.
 * O impresso esgotado some quando existe e-book para baixar, e volta sozinho se entrar estoque.
 */
export function offeredSkus(product: Pick<Product, 'skus'>): Sku[] {
  const active = (product.skus || []).filter((s) => s.active !== false);
  const printed = active.filter((s) => !isDigitalSku(s));
  const inStock = printed.filter((s) => resolveSkuAvailableStock(s) > 0);
  const ebooks = active.filter(isDigitalSku);
  const soldOut = ebooks.some((s) => s.ebookMetadata) ? [] : printed.filter((s) => !inStock.includes(s));
  return [...inStock, ...ebooks, ...soldOut];
}

/** Variação mostrada por padrão na loja (ou a primeira cadastrada, se nenhuma estiver à venda). */
export function defaultSku(product: Pick<Product, 'skus'>): Sku | undefined {
  return offeredSkus(product)[0] ?? product.skus?.[0];
}
