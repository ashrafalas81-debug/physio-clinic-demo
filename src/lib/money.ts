import type { NumericValue, PaymentMethod } from '../types/database';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'نقدي',
  transfer: 'تحويل بنكي',
  card: 'بطاقة',
};

function normalizeDigits(raw: string): string {
  return raw
    .trim()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/,/g, '');
}

/**
 * Validates a user-entered EGP amount and returns an exact numeric(10,2) string
 * without performing floating-point arithmetic.
 */
export function parseDecimalEgpInput(
  raw: string,
  options: { allowZero?: boolean } = {},
): string | null {
  const cleaned = normalizeDigits(raw);
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }

  const [intPartRaw, fracPartRaw = ''] = cleaned.split('.');
  const intPart = (intPartRaw ?? '0').replace(/^0+(?=\d)/, '');
  if (intPart.length > 8) {
    return null;
  }

  const fracPart = fracPartRaw.padEnd(2, '0');
  const isZero = intPart === '0' && fracPart === '00';
  if (isZero && !options.allowZero) {
    return null;
  }

  return `${intPart}.${fracPart}`;
}

/**
 * Formats a Postgres numeric(10,2) value as EGP with exactly two decimal places
 * and thousands separators, using string manipulation only (no float arithmetic).
 */
export function formatEgp(value: NumericValue | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '0.00 ج.م';
  }

  const raw = String(value).trim();
  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const [intRaw = '0', fracRaw = ''] = unsigned.split('.');

  const intDigits = intRaw.replace(/\D/g, '') || '0';
  const groupedInt = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fracDigits = fracRaw.replace(/\D/g, '').slice(0, 2).padEnd(2, '0');

  return `${isNegative ? '-' : ''}${groupedInt}.${fracDigits} ج.م`;
}
