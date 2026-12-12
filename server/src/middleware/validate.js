/**
 * Validates request parts with zod schemas and exposes the parsed (coerced, trimmed)
 * values on `req.valid`. Express 5 makes `req.query` read-only, hence a separate bag.
 * Validation errors are ZodErrors and get formatted by the error handler.
 */
export function validate({ params, query, body } = {}) {
  return (req, _res, next) => {
    req.valid = {
      params: params ? params.parse(req.params) : req.params,
      query: query ? query.parse(req.query) : {},
      body: body ? body.parse(req.body ?? {}) : req.body,
    };
    next();
  };
}
