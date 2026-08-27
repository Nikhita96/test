import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ApiError, type ApiErrorBody } from '../lib/errors.js';
import { metrics } from '../lib/metrics.js';

/** Flattens Zod issues into `{ field: [messages] }` the form can render inline. */
function fieldErrors(error: ZodError): Record<string, string[]> {
  const grouped: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const field = issue.path.length > 0 ? issue.path.join('.') : '_';
    (grouped[field] ??= []).push(issue.message);
  }
  return grouped;
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(ApiError.notFound(`No route matches ${req.method} ${req.path}.`));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express detects the 4-arg signature.
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const apiError =
    err instanceof ApiError
      ? err
      : err instanceof ZodError
        ? ApiError.badRequest('validation_failed', 'The request body is invalid.', fieldErrors(err))
        : new ApiError(500, 'internal_error', 'Something went wrong on our side.');

  if (apiError.status >= 500) {
    metrics.increment('unhandled_errors_total');
    req.log?.error('request failed', {
      err: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : err,
    });
  } else {
    req.log?.warn('request rejected', { code: apiError.code, status: apiError.status });
  }

  const body: ApiErrorBody = {
    error: {
      code: apiError.code,
      message: apiError.message,
      ...(apiError.details !== undefined ? { details: apiError.details } : {}),
    },
    requestId: req.requestId ?? 'unknown',
  };

  if (res.headersSent) return;
  res.status(apiError.status).json(body);
}
