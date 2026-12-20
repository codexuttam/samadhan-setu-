import type { NextFunction, Request, Response, RequestHandler } from 'express';
import { ZodError, ZodSchema } from 'zod';
import { logger } from './logger';
import { isDbConnectivityError } from './dbGuard';

/** Errors safe to show to clients. Anything else becomes a generic message. */
export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const Errors = {
  badRequest: (msg = 'Please check the details and try again.', details?: unknown) => new AppError(400, 'BAD_REQUEST', msg, details),
  unauthorized: (msg = 'Please sign in to continue.') => new AppError(401, 'UNAUTHORIZED', msg),
  forbidden: (msg = 'You do not have permission to perform this action.') => new AppError(403, 'FORBIDDEN', msg),
  notFound: (msg = 'The requested item could not be found.') => new AppError(404, 'NOT_FOUND', msg),
  conflict: (msg = 'This item was updated by someone else. Please refresh and try again.') => new AppError(409, 'CONFLICT', msg),
  tooMany: (msg = 'Too many attempts. Please wait a few minutes and try again.') => new AppError(429, 'RATE_LIMITED', msg),
  linkInvalid: () => new AppError(410, 'LINK_INVALID', 'This link is invalid or has expired. Please request a new one.'),
  invalidTransition: (from: string, to: string) =>
    new AppError(422, 'INVALID_TRANSITION', `A complaint cannot move from ${from.replace(/_/g, ' ')} to ${to.replace(/_/g, ' ')}.`),
  delivery: () => new AppError(502, 'DELIVERY_FAILED', 'We could not deliver the WhatsApp message right now. Please try again shortly.'),
};

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export function parse<T>(schema: ZodSchema<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw Errors.badRequest('Some fields are missing or invalid.', r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
  }
  return r.data;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = (req as Request & { requestId?: string }).requestId;
  const withReqId = <T extends Record<string, unknown>>(payload: T) => (requestId ? { ...payload, requestId } : payload);

  if (err instanceof AppError) {
    return res.status(err.status).json({ error: withReqId({ code: err.code, message: err.message, details: err.details }) });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: withReqId({
        code: 'BAD_REQUEST',
        message: 'Some fields are missing or invalid.',
        details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      }),
    });
  }
  const e = err as { code?: string; type?: string; message?: string; name?: string };
  if (e?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: withReqId({ code: 'INVALID_JSON', message: 'Malformed JSON request body.' }),
    });
  }
  if (e?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: withReqId({ code: 'FILE_TOO_LARGE', message: 'One of the files is too large.' }) });
  }
  if (e?.code === 'LIMIT_FILE_COUNT' || e?.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({
      error: withReqId({ code: 'TOO_MANY_FILES', message: 'Too many files uploaded or unexpected upload field.' }),
    });
  }
  if (e?.type === 'entity.too.large') {
    return res.status(413).json({ error: withReqId({ code: 'PAYLOAD_TOO_LARGE', message: 'The request is too large.' }) });
  }
  if (e?.code === 'P2002') {
    return res.status(409).json({
      error: withReqId({ code: 'CONFLICT', message: 'A duplicate record already exists.' }),
    });
  }
  if (e?.code === 'P2025') {
    return res.status(409).json({
      error: withReqId({
        code: 'CONFLICT',
        message: 'The record was not found or was modified concurrently. Please refresh and try again.',
      }),
    });
  }
  if (isDbConnectivityError(err)) {
    logger.warn('Database connectivity error on request', { path: req.path, requestId });
    return res.status(503).json({
      error: withReqId({
        code: 'DATABASE_UNAVAILABLE',
        message: 'The database is temporarily unavailable. Please try again shortly.',
      }),
    });
  }
  logger.error('Unhandled error', { path: req.path, requestId, err: err as Error });
  // Never leak internal/DB errors
  res.status(500).json({ error: withReqId({ code: 'INTERNAL', message: 'Something went wrong. Please try again.' }) });
}
