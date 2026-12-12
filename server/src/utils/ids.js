/** Normalises an ObjectId, populated document or string into a plain string id. */
export function idOf(value) {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  if (value._id) return String(value._id);
  return String(value);
}

export function uniqueIds(values) {
  return [...new Set(values.map(idOf).filter(Boolean))];
}
