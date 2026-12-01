/**
 * Validação algorítmica em tempo real de ISBN-10 e ISBN-13
 */

export function cleanISBN(isbn: string): string {
  return isbn.replace(/[-\s]/g, '').toUpperCase();
}

/**
 * Valida se a string é um ISBN-10 válido usando cálculo ponderado mod 11
 */
export function isValidISBN10(isbn: string): boolean {
  const clean = cleanISBN(isbn);
  if (!/^\d{9}[\dX]$/.test(clean)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(clean[i], 10) * (10 - i);
  }

  const checksum = clean[9] === 'X' ? 10 : parseInt(clean[9], 10);
  sum += checksum;

  return sum % 11 === 0;
}

/**
 * Valida se a string é um ISBN-13 válido usando pesos alternados (1 e 3) mod 10
 */
export function isValidISBN13(isbn: string): boolean {
  const clean = cleanISBN(isbn);
  if (!/^\d{13}$/.test(clean)) return false;

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(clean[i], 10);
    sum += i % 2 === 0 ? digit : digit * 3;
  }

  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === parseInt(clean[12], 10);
}

/**
 * Validação geral de ISBN (aceita tanto formato 10 quanto 13)
 */
export function validateISBN(isbn: string): {
  isValid: boolean;
  type: 'ISBN-10' | 'ISBN-13' | 'INVALID';
  message: string;
} {
  const clean = cleanISBN(isbn);

  if (!clean) {
    return { isValid: false, type: 'INVALID', message: 'ISBN não informado' };
  }

  if (clean.length === 10) {
    const valid = isValidISBN10(clean);
    return {
      isValid: valid,
      type: valid ? 'ISBN-10' : 'INVALID',
      message: valid ? 'ISBN-10 válido' : 'Dígito verificador do ISBN-10 inválido',
    };
  }

  if (clean.length === 13) {
    const valid = isValidISBN13(clean);
    return {
      isValid: valid,
      type: valid ? 'ISBN-13' : 'INVALID',
      message: valid ? 'ISBN-13 válido' : 'Dígito verificador do ISBN-13 inválido',
    };
  }

  return {
    isValid: false,
    type: 'INVALID',
    message: 'O ISBN deve conter 10 ou 13 dígitos numéricos',
  };
}

/**
 * Formata um ISBN-13 para o padrão legível com hífens (Ex: 978-65-5555-001-2)
 */
export function formatISBN(isbn: string): string {
  const clean = cleanISBN(isbn);
  if (clean.length === 13) {
    return `${clean.slice(0, 3)}-${clean.slice(3, 5)}-${clean.slice(5, 9)}-${clean.slice(9, 12)}-${clean.slice(12)}`;
  }
  if (clean.length === 10) {
    return `${clean.slice(0, 2)}-${clean.slice(2, 6)}-${clean.slice(6, 9)}-${clean.slice(9)}`;
  }
  return isbn;
}
