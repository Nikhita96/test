import { randomUUID } from 'node:crypto';
import type { Link } from '../domain/link.js';

const DEFAULT_OWNER = 'Nikhita96';

interface SeedSpec {
  slug: string;
  url: string;
  description: string;
  hits: number;
  ageDays: number;
}

const SEED_SPECS: readonly SeedSpec[] = [
  {
    slug: 'design-system',
    url: 'https://www.example.com/design-system',
    description: 'Component library, tokens, and usage guidelines.',
    hits: 412,
    ageDays: 96,
  },
  {
    slug: 'oncall',
    url: 'https://www.example.com/oncall/schedule',
    description: 'Who is on call this week and how to page them.',
    hits: 287,
    ageDays: 61,
  },
  {
    slug: 'payroll',
    url: 'https://www.example.com/hr/payroll',
    description: 'Payslips, tax documents, and payroll calendar.',
    hits: 156,
    ageDays: 34,
  },
  {
    slug: 'runbooks/checkout',
    url: 'https://www.example.com/runbooks/checkout',
    description: 'Incident runbook for the checkout service.',
    hits: 73,
    ageDays: 12,
  },
  {
    slug: 'onboarding',
    url: 'https://www.example.com/handbook/onboarding',
    description: 'First-week checklist for new engineers.',
    hits: 44,
    ageDays: 3,
  },
];

/** Demo data so the UI has something to show on first run. */
export function buildSeedLinks(owner: string = DEFAULT_OWNER): Link[] {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  return SEED_SPECS.map((spec) => {
    const createdAt = new Date(now - spec.ageDays * dayMs).toISOString();
    return {
      id: randomUUID(),
      slug: spec.slug,
      url: spec.url,
      description: spec.description,
      owner,
      createdAt,
      updatedAt: createdAt,
      hits: spec.hits,
      lastVisitedAt: new Date(now - Math.floor(spec.ageDays / 3) * dayMs).toISOString(),
    } satisfies Link;
  });
}
