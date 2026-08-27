import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { logger } from './lib/logger.js';
import { InMemoryLinkStore } from './store/link-store.js';
import { buildSeedLinks } from './store/seed.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const port = Number(process.env['PORT'] ?? 3000);
const webOrigin = process.env['WEB_ORIGIN'] ?? '';
const webRoot = process.env['WEB_ROOT'] ?? path.resolve(here, '../../web/dist/web/browser');
const seedEnabled = process.env['SEED'] !== 'false';

const store = new InMemoryLinkStore(seedEnabled ? buildSeedLinks(process.env['SEED_OWNER']) : []);
const app = createApp({ store, webOrigin, webRoot });

const server = app.listen(port, () => {
  logger.info('server listening', { port, webRoot, seeded: seedEnabled });
});

/** Stop accepting new work, let in-flight requests finish, then exit. */
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    logger.info('shutting down', { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
