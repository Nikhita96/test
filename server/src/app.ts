import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import { ApiError } from './lib/errors.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestContext } from './middleware/request-context.js';
import { createLinksRouter } from './routes/links.js';
import { createRedirectRouter } from './routes/redirect.js';
import { createSystemRouter } from './routes/system.js';
import type { LinkStore } from './store/link-store.js';

export interface AppOptions {
  store: LinkStore;
  /** Origin of the UI, used when a redirect misses. Empty = same origin. */
  webOrigin?: string;
  /** Directory of built Angular assets to serve, when present. */
  webRoot?: string;
}

export function createApp({ store, webOrigin = '', webRoot }: AppOptions): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestContext());
  app.use(express.json({ limit: '32kb' }));

  app.use('/api', createSystemRouter(store));
  app.use('/api/links', createLinksRouter(store));
  // Unmatched /api paths must 404 as JSON rather than fall through to redirects.
  app.use('/api', (req, _res, next) =>
    next(ApiError.notFound(`No route matches ${req.method} /api${req.path}.`)),
  );

  const serveWeb = webRoot !== undefined && existsSync(webRoot);
  if (serveWeb) {
    app.use(express.static(webRoot, { index: false }));
    // Client-side routes the SPA owns; everything else is a slug lookup.
    app.get(['/', '/new', '/links/*'], (_req, res) => {
      res.sendFile(path.join(webRoot, 'index.html'));
    });
  }

  app.use(createRedirectRouter(store, { webOrigin }));
  app.use(errorHandler);

  return app;
}
