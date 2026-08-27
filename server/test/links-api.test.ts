import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryLinkStore } from '../src/store/link-store.js';

const validLink = {
  slug: 'design-system',
  url: 'https://example.com/design-system',
  description: 'Component library and tokens.',
  owner: 'Nikhita96',
};

describe('links API', () => {
  let app: Express;

  beforeEach(() => {
    app = createApp({ store: new InMemoryLinkStore() });
  });

  it('creates a link and returns it with a Location header', async () => {
    const res = await request(app).post('/api/links').send(validLink).expect(201);

    expect(res.headers['location']).toBe('/api/links/design-system');
    expect(res.body.data).toMatchObject({ slug: 'design-system', hits: 0, owner: 'Nikhita96' });
    expect(res.body.data.id).toEqual(expect.any(String));
  });

  it('normalises slugs so casing and stray slashes cannot create duplicates', async () => {
    await request(app).post('/api/links').send({ ...validLink, slug: '/Design-System/' }).expect(201);

    const conflict = await request(app).post('/api/links').send(validLink).expect(409);
    expect(conflict.body.error.code).toBe('conflict');
  });

  it('rejects non-http destinations', async () => {
    const res = await request(app)
      .post('/api/links')
      .send({ ...validLink, url: 'javascript:alert(1)' })
      .expect(400);

    expect(res.body.error.code).toBe('validation_failed');
    expect(res.body.error.details.url).toBeDefined();
  });

  it('rejects reserved slugs', async () => {
    const res = await request(app)
      .post('/api/links')
      .send({ ...validLink, slug: 'api' })
      .expect(400);

    expect(res.body.error.details.slug[0]).toMatch(/reserved/i);
  });

  it('rejects unknown fields instead of silently dropping them', async () => {
    await request(app)
      .post('/api/links')
      .send({ ...validLink, hits: 9999 })
      .expect(400);
  });

  it('searches across slug, description, and owner', async () => {
    await request(app).post('/api/links').send(validLink).expect(201);
    await request(app)
      .post('/api/links')
      .send({ slug: 'oncall', url: 'https://example.com/oncall', owner: 'ops' })
      .expect(201);

    const res = await request(app).get('/api/links?q=component').expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].slug).toBe('design-system');
    expect(res.body.meta.total).toBe(2);
  });

  it('updates a destination without touching the slug', async () => {
    await request(app).post('/api/links').send(validLink).expect(201);

    const res = await request(app)
      .patch('/api/links/design-system')
      .send({ url: 'https://example.com/moved' })
      .expect(200);

    expect(res.body.data.url).toBe('https://example.com/moved');
    expect(res.body.data.slug).toBe('design-system');
  });

  it('refuses slug changes on update', async () => {
    await request(app).post('/api/links').send(validLink).expect(201);
    await request(app).patch('/api/links/design-system').send({ slug: 'renamed' }).expect(400);
  });

  it('deletes a link and then reports it missing', async () => {
    await request(app).post('/api/links').send(validLink).expect(201);
    await request(app).delete('/api/links/design-system').expect(204);
    await request(app).get('/api/links/design-system').expect(404);
  });

  it('returns a request id on both success and failure', async () => {
    const ok = await request(app).get('/api/links').expect(200);
    expect(ok.headers['x-request-id']).toEqual(expect.any(String));

    const missing = await request(app).get('/api/links/nope').expect(404);
    expect(missing.body.requestId).toBe(missing.headers['x-request-id']);
  });

  it('echoes a caller-supplied request id for cross-service tracing', async () => {
    const res = await request(app)
      .get('/api/links')
      .set('x-request-id', 'trace-abc-123')
      .expect(200);

    expect(res.headers['x-request-id']).toBe('trace-abc-123');
  });

  it('404s unknown API routes as JSON', async () => {
    const res = await request(app).get('/api/does-not-exist').expect(404);
    expect(res.body.error.code).toBe('not_found');
  });
});
