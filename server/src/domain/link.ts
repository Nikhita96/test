import { z } from 'zod';

/**
 * A go link maps a short, memorable slug (`design-system`) to a destination
 * URL. Slugs are the primary key from a user's point of view — `go/<slug>` is
 * what people type and share — so they are treated as immutable identifiers.
 */
export interface Link {
  readonly id: string;
  /** Normalised, lowercase. Unique across the service. */
  readonly slug: string;
  readonly url: string;
  readonly description: string | null;
  /** Who created it. Owners are how we chase down stale links later. */
  readonly owner: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Redirect counter — cheap usage signal for pruning dead links. */
  readonly hits: number;
  readonly lastVisitedAt: string | null;
}

/**
 * Paths that must keep working as real routes, so they can never be claimed
 * as slugs. Kept here (rather than in the router) so the rule is testable and
 * visible to anyone adding a new top-level route.
 */
export const RESERVED_SLUGS: readonly string[] = [
  'api',
  'health',
  'healthz',
  'metrics',
  'assets',
  'static',
  'favicon.ico',
  'new',
  'edit',
  'admin',
  'login',
  'logout',
];

const SLUG_MAX_LENGTH = 64;

/**
 * Lowercase alphanumerics, separated by single `-`, `_` or `/`.
 * `/` is allowed so teams can namespace: `go/payroll/uk`.
 */
const SLUG_PATTERN = /^[a-z0-9]+(?:[-_/][a-z0-9]+)*$/;

/**
 * Normalisation happens before validation so that `  Design-System  ` and
 * `design-system` are understood to be the same link rather than two.
 */
export function normaliseSlug(raw: string): string {
  return raw.trim().replace(/^\/+|\/+$/g, '').toLowerCase();
}

export const slugSchema = z
  .string()
  .transform(normaliseSlug)
  .pipe(
    z
      .string()
      .min(1, 'Slug is required.')
      .max(SLUG_MAX_LENGTH, `Slug must be ${SLUG_MAX_LENGTH} characters or fewer.`)
      .regex(
        SLUG_PATTERN,
        'Slug may only contain lowercase letters, numbers, and single - _ / separators.',
      )
      .refine(
        (slug) => !RESERVED_SLUGS.includes(slug.split('/')[0] ?? ''),
        'That slug is reserved by the service.',
      ),
  );

/**
 * Only http(s) is accepted. Anything else (`javascript:`, `data:`, `file:`)
 * would turn a shared go link into an attack delivered from a trusted domain.
 */
export const destinationUrlSchema = z
  .string()
  .trim()
  .min(1, 'Destination URL is required.')
  .max(2048, 'Destination URL must be 2048 characters or fewer.')
  .superRefine((value, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Destination must be an absolute URL, e.g. https://example.com/docs.',
      });
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Destination must use http or https.',
      });
    }
  });

const ownerSchema = z
  .string()
  .trim()
  .min(1, 'Owner is required.')
  .max(64, 'Owner must be 64 characters or fewer.');

const descriptionSchema = z
  .string()
  .trim()
  .max(280, 'Description must be 280 characters or fewer.')
  .transform((value) => (value.length === 0 ? null : value));

export const createLinkSchema = z
  .object({
    slug: slugSchema,
    url: destinationUrlSchema,
    description: descriptionSchema.nullish().transform((v) => v ?? null),
    owner: ownerSchema,
  })
  .strict();

/**
 * Slug is deliberately absent: renaming a slug silently breaks every link
 * anyone has already shared. Deleting and recreating makes that consequence
 * explicit. (A future `aliases` field would be the safe way to support it.)
 */
export const updateLinkSchema = z
  .object({
    url: destinationUrlSchema.optional(),
    description: descriptionSchema.nullish().optional(),
    owner: ownerSchema.optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const listLinksQuerySchema = z
  .object({
    q: z.string().trim().max(128).optional(),
    owner: z.string().trim().max(64).optional(),
    sort: z.enum(['recent', 'popular', 'slug']).default('recent'),
  })
  .strict();

export type CreateLinkInput = z.infer<typeof createLinkSchema>;
export type UpdateLinkInput = z.infer<typeof updateLinkSchema>;
export type ListLinksQuery = z.infer<typeof listLinksQuerySchema>;
