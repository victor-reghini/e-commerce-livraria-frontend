/** Endereço da API do Pagar.me. Só muda em teste local, para apontar para um servidor falso. */
const PAGARME_API_URL =
  process.env.NEXT_PUBLIC_PAGARME_API_URL || 'https://api.pagar.me/core/v5';

export interface CardData {
  number: string;
  holderName: string;
  /** MM/AA */
  expiry: string;
  cvv: string;
}

/**
 * Troca os dados do cartão por um token de uso único, direto do navegador para o Pagar.me: o número do cartão nunca
 * passa pela nossa API. Por isso não usa o apiClient, que mandaria também o login do cliente.
 */
export async function createCardToken(publicKey: string, card: CardData): Promise<string> {
  const [month, year] = card.expiry.split('/').map(Number);
  let response: Response;
  try {
    response = await fetch(`${PAGARME_API_URL}/tokens?appId=${encodeURIComponent(publicKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'card',
        card: {
          number: card.number,
          holder_name: card.holderName,
          exp_month: month,
          exp_year: year,
          cvv: card.cvv,
        },
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('Não foi possível falar com o Pagar.me. Nada foi cobrado; tente de novo.');
  }
  const data = await response.json().catch(() => null);
  if (response.ok && typeof data?.id === 'string') return data.id;
  if (response.status === 400 || response.status === 422) {
    throw new Error('O Pagar.me não aceitou os dados do cartão. Confira número, validade, CVV e nome.');
  }
  throw new Error('O pagamento com cartão está indisponível no momento. Escolha outra forma de pagamento.');
}
