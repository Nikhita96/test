import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger, type Logger } from '../lib/logger.js';
import { metrics } from '../lib/metrics.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId: string;
      log: Logger;
    }
  }
}

const REQUEST_ID_HEADER = 'x-request-id';
/** Accept an upstream id only if it looks sane — it ends up in our logs. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Assigns every request a correlation id, echoes it back to the caller, and
 * logs one structured line per completed request. The id is also included in
 * error bodies so a user can paste it into a bug report.
 */
export function requestContext() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const inbound = req.header(REQUEST_ID_HEADER);
    req.requestId = inbound && SAFE_REQUEST_ID.test(inbound) ? inbound : randomUUID();
    req.log = logger.child({ requestId: req.requestId });
    res.setHeader(REQUEST_ID_HEADER, req.requestId);

    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      metrics.increment('http_requests_total');
      if (res.statusCode >= 500) metrics.increment('http_responses_5xx_total');
      else if (res.statusCode >= 400) metrics.increment('http_responses_4xx_total');

      req.log.info('request completed', {
        method: req.method,
        // `route.path` keeps cardinality low; the raw URL can contain any slug.
        route: req.route?.path ?? req.path,
        status: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      });
    });

    next();
  };
}
