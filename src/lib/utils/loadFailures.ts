import { apiErrorStatus } from './apiError';

/**
 * Consultas em paralelo em que uma pode falhar sem derrubar as outras. O que falhou entra no aviso:
 * a tela nunca deve mostrar "vazio" ou 0 no lugar de uma consulta que não respondeu.
 */
export function trackLoadFailures() {
  const failed = new Set<string>();
  return {
    orElse: <T, F>(label: string, request: Promise<T>, fallback: F): Promise<T | F> =>
      request.catch((err: unknown) => {
        // 403: a pessoa não tem acesso a essa parte; não é falha
        if (apiErrorStatus(err) !== 403) failed.add(label);
        return fallback;
      }),
    /** Aviso para a tela, ou null se tudo respondeu. */
    message: (consequence = ''): string | null =>
      failed.size > 0 ? `Não foi possível carregar: ${[...failed].join(', ')}. ${consequence}`.trim() : null,
  };
}

/** Situação de uma consulta: só 'ok' autoriza mostrar o valor (ou o vazio) como verdadeiro. */
export type QueryState = 'loading' | 'ok' | 'failed';

export function stockQtyLabel(query: QueryState, quantity: number | undefined): string {
  if (query === 'loading') return 'consultando...';
  if (query === 'failed') return 'não consultado';
  return `${quantity ?? 0} un`;
}

/** Motivo para não aceitar quantidades agora, ou null se o saldo é conhecido. */
export function stockQueryBlock(query: QueryState): string | null {
  if (query === 'loading') return 'Aguarde a consulta do estoque da origem.';
  if (query === 'failed') return 'O estoque da origem não foi consultado. Tente novamente antes de incluir.';
  return null;
}
