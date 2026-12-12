import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';

export function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

/** Converts any thrown error into a consistent `{ error: { message, details? } }` body. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  const { status, message, details } = toHttpError(err);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: { message, ...(details ? { details } : {}) } });
}

function toHttpError(err) {
  if (err instanceof ApiError) {
    return { status: err.status, message: err.message, details: err.details };
  }
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
    const first = details[0];
    return {
      status: 400,
      message: first.path ? `${first.path}: ${first.message}` : first.message,
      details,
    };
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
    return { status: 400, message: details[0]?.message ?? 'Validation failed', details };
  }
  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, message: `Invalid value for ${err.path}` };
  }
  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'field';
    return { status: 409, message: `A record with this ${field} already exists` };
  }
  if (err?.type === 'entity.parse.failed') {
    return { status: 400, message: 'Request body is not valid JSON' };
  }
  if (err?.type === 'entity.too.large') {
    return { status: 413, message: 'Request body is too large' };
  }
  return { status: 500, message: 'Something went wrong on our side' };
}
