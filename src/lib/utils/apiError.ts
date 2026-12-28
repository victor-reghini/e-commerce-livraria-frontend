type ApiErrorShape = { response?: { status?: number; data?: { message?: string } } };

export function apiErrorStatus(err: unknown): number | undefined {
  return (err as ApiErrorShape | null)?.response?.status;
}

/** Mensagem que a API mandou ou, se não houver, o texto da tela. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  return (err as ApiErrorShape | null)?.response?.data?.message || fallback;
}
