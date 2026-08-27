import { Router } from 'express';
import { metrics } from '../lib/metrics.js';
import type { LinkStore } from '../store/link-store.js';

/** Liveness/readiness and a minimal metrics snapshot. */
export function createSystemRouter(store: LinkStore): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      uptimeSeconds: Math.round((Date.now() - metrics.startedAt) / 1000),
    });
  });

  router.get('/metrics', async (_req, res) => {
    res.json({
      uptimeSeconds: Math.round((Date.now() - metrics.startedAt) / 1000),
      links: await store.count(),
      counters: metrics.snapshot(),
    });
  });

  return router;
}
