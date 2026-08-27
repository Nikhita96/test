import { Router } from 'express';
import { normaliseSlug, slugSchema } from '../domain/link.js';
import { metrics } from '../lib/metrics.js';
import type { LinkStore } from '../store/link-store.js';

export interface RedirectOptions {
  /**
   * Origin of the UI. Empty when the API also serves the built app; set to the
   * dev-server origin in development so a miss still lands somewhere useful.
   */
  webOrigin: string;
}

/**
 * Handles `GET /<slug>` — the whole point of the service. Mounted last so it
 * never shadows `/api` or the static assets.
 *
 * A miss is not a dead end: we bounce to the create form with the slug
 * prefilled, which is how a directory of links actually grows.
 */
export function createRedirectRouter(store: LinkStore, options: RedirectOptions): Router {
  const router = Router();

  router.get('/:slug(*)', (req, res, next) => {
    const parsed = slugSchema.safeParse(req.params['slug'] ?? '');
    const requested = normaliseSlug(req.params['slug'] ?? '');

    const miss = (reason: string) => {
      metrics.increment('redirect_misses_total');
      req.log.info('redirect miss', { slug: requested, reason });
      const target = new URL(`${options.webOrigin || `${req.protocol}://${req.get('host')}`}/new`);
      if (parsed.success) target.searchParams.set('slug', parsed.data);
      target.searchParams.set('missing', '1');
      res.redirect(302, target.toString());
    };

    if (!parsed.success) {
      miss('invalid_slug');
      return;
    }

    store
      .recordVisit(parsed.data)
      .then((link) => {
        if (!link) {
          miss('unknown_slug');
          return;
        }
        metrics.increment('redirect_hits_total');
        req.log.info('redirect hit', { slug: link.slug, hits: link.hits });
        // 302, not 301: browsers cache 301s aggressively and a link's
        // destination is expected to change over its lifetime.
        res.setHeader('Cache-Control', 'no-store');
        res.redirect(302, link.url);
      })
      .catch(next);
  });

  return router;
}
