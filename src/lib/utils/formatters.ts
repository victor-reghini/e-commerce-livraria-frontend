/**
 * Format currency to Brazilian Real (BRL)
 */
export function formatCurrencyBRL(value: number | string): string {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(num);
}

/**
 * Format CPF: 000.000.000-00
 */
export function formatCPF(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

/**
 * Format CNPJ: 00.000.000/0000-00
 */
export function formatCNPJ(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 14);
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

/** CPF ou CNPJ, conforme a quantidade de dígitos */
export function formatDocument(value: string): string {
  return value.replace(/\D/g, '').length > 11 ? formatCNPJ(value) : formatCPF(value);
}

/** Data local daqui a `days` dias, no formato AAAA-MM-DD */
export function datePlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, days));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Format CEP: 00000-000
 */
export function formatCEP(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits.replace(/(\d{5})(\d)/, '$1-$2');
}

/**
 * Format date to pt-BR (DD/MM/YYYY or DD/MM/YYYY HH:mm)
 */
export function formatDate(dateString: string | Date, includeTime = false): string {
  if (!dateString) return '';
  // Data sem hora ("2026-12-31") é do calendário local; o Date a leria em UTC e mostraria o dia anterior no Brasil
  const isDateOnly = typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString);
  const date =
    typeof dateString === 'string' ? new Date(isDateOnly ? `${dateString}T00:00:00` : dateString) : dateString;
  if (isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : {}),
  }).format(date);
}

/**
 * Mask sensitive data (LGPD / PCI-DSS)
 * CPF: ***.456.789-**
 * Card: 4111********1111
 */
export function maskCPF(cpf: string): string {
  const clean = cpf.replace(/\D/g, '');
  if (clean.length !== 11) return cpf;
  return `***.${clean.slice(3, 6)}.${clean.slice(6, 9)}-**`;
}

export function maskCreditCard(cardNumber: string): string {
  const clean = cardNumber.replace(/\D/g, '');
  if (clean.length < 8) return clean;
  return `${clean.slice(0, 4)}********${clean.slice(-4)}`;
}

/**
 * Generate a unique correlation or client UUID (v4)
 */
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

