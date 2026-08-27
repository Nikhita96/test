/** Mirrors the API's `Link` resource. Kept in one place so a contract change
 *  surfaces as a compile error rather than an undefined at runtime. */
export interface Link {
  id: string;
  slug: string;
  url: string;
  description: string | null;
  owner: string;
  createdAt: string;
  updatedAt: string;
  hits: number;
  lastVisitedAt: string | null;
}

export interface CreateLinkRequest {
  slug: string;
  url: string;
  description: string | null;
  owner: string;
}

export type UpdateLinkRequest = Partial<Omit<CreateLinkRequest, 'slug'>>;

export type LinkSort = 'recent' | 'popular' | 'slug';

export interface ListLinksResponse {
  data: Link[];
  meta: { count: number; total: number };
}

export interface SingleLinkResponse {
  data: Link;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
  requestId: string;
}

/**
 * A failure the UI can act on: `fieldErrors` drives inline form messages,
 * `requestId` is shown to the user so support can find the matching log line.
 */
export class ApiFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly fieldErrors: Record<string, string[]> = {},
    readonly requestId: string | null = null,
  ) {
    super(message);
    this.name = 'ApiFailure';
  }

  errorsFor(field: string): string[] {
    return this.fieldErrors[field] ?? [];
  }
}
