/** Formats minor units for human-readable messages, e.g. 12050 INR -> "₹120.50". */
export function formatMoney(minorUnits, currency = 'INR') {
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(minorUnits / 100);
  } catch {
    return `${(minorUnits / 100).toFixed(2)} ${currency}`;
  }
}
