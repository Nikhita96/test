import { randomUUID } from 'node:crypto';
import type { CreateLinkInput, Link, ListLinksQuery, UpdateLinkInput } from '../domain/link.js';

/**
 * The persistence seam. Routes depend on this interface only, so replacing the
 * in-memory implementation with Postgres is a one-file change plus wiring.
 */
export interface LinkStore {
  list(query: ListLinksQuery): Promise<Link[]>;
  findBySlug(slug: string): Promise<Link | null>;
  create(input: CreateLinkInput): Promise<Link>;
  update(slug: string, patch: UpdateLinkInput): Promise<Link | null>;
  delete(slug: string): Promise<boolean>;
  /** Records a redirect. Separate from `update` because it is not a user edit. */
  recordVisit(slug: string): Promise<Link | null>;
  count(): Promise<number>;
}

export class SlugTakenError extends Error {
  constructor(readonly slug: string) {
    super(`The slug "${slug}" is already in use.`);
    this.name = 'SlugTakenError';
  }
}

function matchesSearch(link: Link, term: string): boolean {
  const haystack = `${link.slug} ${link.url} ${link.description ?? ''} ${link.owner}`.toLowerCase();
  return haystack.includes(term);
}

/**
 * In-memory store, keyed by slug. Chosen for the first iteration because it
 * keeps the exercise focused on API and UX design; see README tradeoffs.
 * Node's single-threaded event loop makes the read-modify-write sequences here
 * atomic, so no locking is needed at this scale.
 */
export class InMemoryLinkStore implements LinkStore {
  private readonly links = new Map<string, Link>();

  constructor(seed: readonly Link[] = []) {
    for (const link of seed) this.links.set(link.slug, link);
  }

  async list(query: ListLinksQuery): Promise<Link[]> {
    const term = query.q?.toLowerCase();
    const owner = query.owner?.toLowerCase();

    let results = [...this.links.values()];
    if (term) results = results.filter((link) => matchesSearch(link, term));
    if (owner) results = results.filter((link) => link.owner.toLowerCase() === owner);

    const comparators: Record<ListLinksQuery['sort'], (a: Link, b: Link) => number> = {
      recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      popular: (a, b) => b.hits - a.hits || a.slug.localeCompare(b.slug),
      slug: (a, b) => a.slug.localeCompare(b.slug),
    };
    return results.sort(comparators[query.sort]);
  }

  async findBySlug(slug: string): Promise<Link | null> {
    return this.links.get(slug) ?? null;
  }

  async create(input: CreateLinkInput): Promise<Link> {
    if (this.links.has(input.slug)) throw new SlugTakenError(input.slug);

    const now = new Date().toISOString();
    const link: Link = {
      id: randomUUID(),
      slug: input.slug,
      url: input.url,
      description: input.description,
      owner: input.owner,
      createdAt: now,
      updatedAt: now,
      hits: 0,
      lastVisitedAt: null,
    };
    this.links.set(link.slug, link);
    return link;
  }

  async update(slug: string, patch: UpdateLinkInput): Promise<Link | null> {
    const existing = this.links.get(slug);
    if (!existing) return null;

    const updated: Link = {
      ...existing,
      ...(patch.url !== undefined ? { url: patch.url } : {}),
      ...(patch.owner !== undefined ? { owner: patch.owner } : {}),
      ...(patch.description !== undefined ? { description: patch.description ?? null } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.links.set(slug, updated);
    return updated;
  }

  async delete(slug: string): Promise<boolean> {
    return this.links.delete(slug);
  }

  async recordVisit(slug: string): Promise<Link | null> {
    const existing = this.links.get(slug);
    if (!existing) return null;

    const visited: Link = {
      ...existing,
      hits: existing.hits + 1,
      lastVisitedAt: new Date().toISOString(),
    };
    this.links.set(slug, visited);
    return visited;
  }

  async count(): Promise<number> {
    return this.links.size;
  }
}
