import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

const SAFE_REQ_ID_RE = /^[a-zA-Z0-9._-]{1,64}$/;

/**
 * Attaches a correlation request ID to every HTTP request and echoes it via X-Request-Id.
 */
export function attachRequestId(req: Request, res: Response, next: NextFunction) {
  const incoming = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
  const requestId = SAFE_REQ_ID_RE.test(incoming) ? incoming : crypto.randomUUID();
  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

/**
 * Returns structured 404 JSON for unmatched /api/* routes instead of falling through to the SPA HTML shell.
 */
export function apiNotFoundHandler(req: Request, res: Response) {
  const requestId = (req as Request & { requestId?: string }).requestId;
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `API route not found: ${req.method} ${req.originalUrl || req.path}`,
      ...(requestId ? { requestId } : {}),
    },
  });
}
