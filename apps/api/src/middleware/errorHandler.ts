import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.requestId ?? 'unknown';

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.errors.map((e) => ({
          path: e.path.join('.'),
          message: e.message,
        })),
        requestId,
      },
    });
    return;
  }

  // PostgreSQL unique violation
  const pgCode = (err as { code?: string } | null)?.code;
  if (pgCode === '23505') {
    res.status(409).json({
      error: {
        code: 'DUPLICATE_RECORD',
        message: 'A record with the same unique or deduplication key already exists.',
        requestId,
      },
    });
    return;
  }

  if (pgCode === '23503') {
    res.status(409).json({
      error: {
        code: 'RELATIONSHIP_CONFLICT',
        message: 'Operation violates an active relationship constraint.',
        requestId,
      },
    });
    return;
  }

  logger.error({ requestId, err }, 'Unhandled API error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred. Please reference the requestId if contacting support.',
      requestId,
    },
  });
}
