import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryLinkStore } from '../src/store/link-store.js';

describe('redirects', () => {
  let app: Express;

  beforeEach(async () => {
    const store = new InMemoryLinkStore();
    await store.create({
      slug: 'payroll',
      url: 'https://example.com/hr/payroll',
      description: null,
      owner: 'Nikhita96',
    });
    await store.create({
      slug: 'runbooks/checkout',
      url: 'https://example.com/runbooks/checkout',
      description: null,
      owner: 'Nikhita96',
    });
    app = createApp({ store, webOrigin: 'http://localhost:4200' });
  });

  it('redirects a known slug to its destination', async () => {
    const res = await request(app).get('/payroll').expect(302);
    expect(res.headers['location']).toBe('https://example.com/hr/payroll');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('supports namespaced slugs', async () => {
    const res = await request(app).get('/runbooks/checkout').expect(302);
    expect(res.headers['location']).toBe('https://example.com/runbooks/checkout');
  });

  it('counts hits so unused links can be found later', async () => {
    await request(app).get('/payroll').expect(302);
    await request(app).get('/payroll').expect(302);

    const res = await request(app).get('/api/links/payroll').expect(200);
    expect(res.body.data.hits).toBe(2);
    expect(res.body.data.lastVisitedAt).toEqual(expect.any(String));
  });

  it('sends an unknown slug to the create form, prefilled', async () => {
    const res = await request(app).get('/team-offsite').expect(302);
    const location = new URL(res.headers['location'] as string);

    expect(location.pathname).toBe('/new');
    expect(location.searchParams.get('slug')).toBe('team-offsite');
    expect(location.searchParams.get('missing')).toBe('1');
  });

  it('does not let redirects shadow the API', async () => {
    await request(app).get('/api/health').expect(200);
  });
});
