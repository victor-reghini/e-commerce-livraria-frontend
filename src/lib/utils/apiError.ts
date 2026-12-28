type ApiErrorShape = { response?: { status?: number; data?: { message?: string } } };

export function apiErrorStatus(err: unknown): number | undefined {
  return (err as ApiErrorShape | null)?.response?.status;
}

/** Mensagem que a API mandou ou, se não houver, o texto da tela. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  return (err as ApiErrorShape | null)?.response?.data?.message || fallback;
}

/** O registro não existe. A busca de livro pelo endereço responde 400 nesse caso; o resto da API, 404. */
export function isNotFound(err: unknown): boolean {
  const status = apiErrorStatus(err);
  return status === 404 || status === 400;
}
