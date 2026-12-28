export type CardBrand = 'VISA' | 'MASTERCARD' | 'ELO' | 'AMEX' | 'HIPERCARD' | 'DESCONHECIDA';

export function isValidLuhn(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = parseInt(digits.charAt(i), 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(cardNumber: string): CardBrand {
  const digits = cardNumber.replace(/\D/g, '');
  if (!digits) return 'DESCONHECIDA';

  if (/^(401178|401179|431274|438935|451416|457393|457631|457632|504175|627780|636297|636368|650|6516|6550)/.test(digits)) {
    return 'ELO';
  }
  if (/^3[47]/.test(digits)) return 'AMEX';
  if (/^(606282|3841)/.test(digits)) return 'HIPERCARD';
  if (/^4/.test(digits)) return 'VISA';
  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(digits)) return 'MASTERCARD';
  return 'DESCONHECIDA';
}

export function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

/** Token de mentira do modo simulado. No modo real quem gera é o Pagar.me (lib/api/pagarme.ts). */
export function generateSimulatedCardToken(cardNumber: string): string {
  const digits = cardNumber.replace(/\D/g, '');
  const brand = detectCardBrand(digits).toLowerCase();
  const suffix = digits.slice(-4) || '0000';
  return `tok_${brand}_${suffix}_${Date.now().toString(36)}`;
}
