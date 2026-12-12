/** The API stores money as integer minor units (paise). These helpers convert at the UI edge. */

const AMOUNT_PATTERN = /^\d+(\.\d{0,2})?$/;

/** "120.5" -> 12050. Returns null for anything that isn't a valid, positive-or-zero amount. */
export function parseAmount(text) {
  const value = String(text ?? '').trim();
  if (!AMOUNT_PATTERN.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** 12050 -> "120.50" (for pre-filling inputs). */
export function toInputAmount(minor) {
  return (minor / 100).toFixed(2);
}

export function formatMoney(minor, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format((minor ?? 0) / 100);
}
