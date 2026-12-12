/**
 * Shapes every document for the API: `_id` -> `id`, `__v` -> `version`.
 * `version` is what clients send back when editing, for optimistic concurrency.
 */
export function toJSONPlugin(schema) {
  schema.set('toJSON', {
    transform(_doc, ret) {
      if (ret._id !== undefined) {
        ret.id = String(ret._id);
        delete ret._id;
      }
      if (ret.__v !== undefined) {
        ret.version = ret.__v;
        delete ret.__v;
      }
      return ret;
    },
  });
}
