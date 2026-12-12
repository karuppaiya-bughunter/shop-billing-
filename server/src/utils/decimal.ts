import mongoose from 'mongoose';

/**
 * Converts a string or number input to Mongoose Decimal128.
 * Returns null if input is null, undefined, or empty string (representing an unknown/unset price).
 * Never substitutes 0 for an unknown price.
 */
export function toDecimal128(
  value: string | number | mongoose.Types.Decimal128 | null | undefined
): mongoose.Types.Decimal128 | null {
  if (value === null || value === undefined) return null;
  if (value instanceof mongoose.Types.Decimal128) return value;

  const trimmed = String(value).trim();
  if (trimmed === '') return null;

  if (!/^\d+(\.\d{1,4})?$/.test(trimmed)) {
    throw new Error(`Invalid decimal price value: ${trimmed}`);
  }

  // Normalize to 2 decimal places using exact string arithmetic (no floating point)
  const [intPart, fracPart = ''] = trimmed.split('.');
  const normalized = `${intPart}.${(fracPart + '00').slice(0, 2)}`;
  return mongoose.Types.Decimal128.fromString(normalized);
}

/**
 * Converts a Decimal128 value to a fixed 2-decimal string (or null if unset).
 */
export function fromDecimal128(
  value: mongoose.Types.Decimal128 | string | number | null | undefined
): string | null {
  if (value === null || value === undefined) return null;
  const str = typeof value === 'object' && 'toString' in value ? value.toString() : String(value);
  if (str.trim() === '' || str === 'NaN') return null;

  const [intPart, fracPart = ''] = str.split('.');
  return `${intPart}.${(fracPart + '00').slice(0, 2)}`;
}

export function decimalsEqual(
  a: mongoose.Types.Decimal128 | string | number | null | undefined,
  b: mongoose.Types.Decimal128 | string | number | null | undefined
): boolean {
  return fromDecimal128(a) === fromDecimal128(b);
}

export function formatMoneyDisplay(
  value: mongoose.Types.Decimal128 | string | number | null | undefined,
  currencySymbol = '₹'
): string | null {
  const dec = fromDecimal128(value);
  if (dec === null) return null;
  return `${currencySymbol}${dec}`;
}
