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
