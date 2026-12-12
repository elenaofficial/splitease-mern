import { config } from '../config/env.js';
import { ApiError } from './ApiError.js';

/**
 * Balances are plain sums of `amount`, so every expense and payment must use the one
 * configured currency (the design assumes a single currency). Mixing currencies would
 * silently add, say, USD cents to INR paise.
 */
export function resolveCurrency(currency) {
  const resolved = currency ?? config.currency;
  if (resolved !== config.currency) {
    throw ApiError.badRequest(`Only ${config.currency} is supported; all balances are kept in one currency`);
  }
  return resolved;
}
