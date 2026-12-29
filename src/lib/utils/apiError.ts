type ApiErrorShape = { response?: { status?: number; data?: { message?: string; validationErrors?: Record<string, string[]> | null } } };

export function apiErrorStatus(err: unknown): number | undefined {
  return (err as ApiErrorShape | null)?.response?.status;
}

/** O que corrigir nos campos ou, se não for isso, a mensagem que a API mandou ou o texto da tela. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const data = (err as ApiErrorShape | null)?.response?.data;
  return Object.values(data?.validationErrors || {}).flat().join(' ') || data?.message || fallback;
}

/** O registro não existe. A busca de livro pelo endereço responde 400 nesse caso; o resto da API, 404. */
export function isNotFound(err: unknown): boolean {
  const status = apiErrorStatus(err);
  return status === 404 || status === 400;
}
