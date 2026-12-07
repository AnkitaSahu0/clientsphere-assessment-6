import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { logger } from '../lib/logger.js';
import { metrics } from '../lib/metrics.js';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const headerId = req.header('x-request-id');
  const requestId = headerId && headerId.length <= 128 ? headerId : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const started = performance.now();
  res.on('finish', () => {
    const durationMs = performance.now() - started;
    metrics.recordRequest(res.statusCode, durationMs);
    logger.info(
      {
        requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      },
      'HTTP request completed'
    );
  });

  next();
}
