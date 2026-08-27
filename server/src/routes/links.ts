import { Router } from 'express';
import {
  createLinkSchema,
  listLinksQuerySchema,
  slugSchema,
  updateLinkSchema,
} from '../domain/link.js';
import { ApiError } from '../lib/errors.js';
import { metrics } from '../lib/metrics.js';
import { SlugTakenError, type LinkStore } from '../store/link-store.js';

/**
 * Express 4 does not forward rejected promises to the error handler, so every
 * async handler is wrapped rather than repeating try/catch in each one.
 */
function asyncRoute<T extends import('express').RequestHandler>(handler: T): T {
  return ((req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  }) as T;
}

function parseSlugParam(raw: string | undefined): string {
  const parsed = slugSchema.safeParse(raw ?? '');
  if (!parsed.success) throw ApiError.notFound('No link exists for that slug.');
  return parsed.data;
}

export function createLinksRouter(store: LinkStore): Router {
  const router = Router();

  router.get(
    '/',
    asyncRoute(async (req, res) => {
      const query = listLinksQuerySchema.parse(req.query);
      const links = await store.list(query);
      res.json({ data: links, meta: { count: links.length, total: await store.count() } });
    }),
  );

  router.post(
    '/',
    asyncRoute(async (req, res) => {
      const input = createLinkSchema.parse(req.body);
      try {
        const link = await store.create(input);
        metrics.increment('links_created_total');
        req.log.info('link created', { slug: link.slug, owner: link.owner });
        // Location points at the API resource; the UI derives `go/<slug>` itself.
        res.status(201).location(`/api/links/${link.slug}`).json({ data: link });
      } catch (error) {
        if (error instanceof SlugTakenError) {
          throw ApiError.conflict(error.message, { slug: error.slug });
        }
        throw error;
      }
    }),
  );

  router.get(
    '/:slug(*)',
    asyncRoute(async (req, res) => {
      const link = await store.findBySlug(parseSlugParam(req.params['slug']));
      if (!link) throw ApiError.notFound('No link exists for that slug.');
      res.json({ data: link });
    }),
  );

  router.patch(
    '/:slug(*)',
    asyncRoute(async (req, res) => {
      const patch = updateLinkSchema.parse(req.body);
      const link = await store.update(parseSlugParam(req.params['slug']), patch);
      if (!link) throw ApiError.notFound('No link exists for that slug.');
      metrics.increment('links_updated_total');
      req.log.info('link updated', { slug: link.slug, fields: Object.keys(patch) });
      res.json({ data: link });
    }),
  );

  router.delete(
    '/:slug(*)',
    asyncRoute(async (req, res) => {
      const slug = parseSlugParam(req.params['slug']);
      const deleted = await store.delete(slug);
      if (!deleted) throw ApiError.notFound('No link exists for that slug.');
      metrics.increment('links_deleted_total');
      req.log.info('link deleted', { slug });
      res.status(204).end();
    }),
  );

  return router;
}
