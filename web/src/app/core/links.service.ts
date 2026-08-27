import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import {
  ApiFailure,
  type ApiErrorBody,
  type CreateLinkRequest,
  type Link,
  type LinkSort,
  type ListLinksResponse,
  type SingleLinkResponse,
  type UpdateLinkRequest,
} from './link.model';

export interface ListLinksParams {
  q?: string;
  sort?: LinkSort;
}

/**
 * The only place that knows the API's URLs and error envelope. Every failure
 * leaves here as an `ApiFailure`, so components never touch HttpErrorResponse.
 */
@Injectable({ providedIn: 'root' })
export class LinksService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/links';

  list(params: ListLinksParams = {}): Observable<ListLinksResponse> {
    const query: Record<string, string> = { sort: params.sort ?? 'recent' };
    if (params.q?.trim()) query['q'] = params.q.trim();

    return this.http
      .get<ListLinksResponse>(this.baseUrl, { params: query })
      .pipe(catchError(toApiFailure));
  }

  get(slug: string): Observable<SingleLinkResponse> {
    return this.http
      .get<SingleLinkResponse>(`${this.baseUrl}/${slug}`)
      .pipe(catchError(toApiFailure));
  }

  create(body: CreateLinkRequest): Observable<SingleLinkResponse> {
    return this.http.post<SingleLinkResponse>(this.baseUrl, body).pipe(catchError(toApiFailure));
  }

  update(slug: string, body: UpdateLinkRequest): Observable<SingleLinkResponse> {
    return this.http
      .patch<SingleLinkResponse>(`${this.baseUrl}/${slug}`, body)
      .pipe(catchError(toApiFailure));
  }

  delete(slug: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${slug}`).pipe(catchError(toApiFailure));
  }
}

/** Public URL a person copies and shares. */
export function shortUrlFor(link: Pick<Link, 'slug'>): string {
  return `${window.location.origin}/${link.slug}`;
}

function toApiFailure(error: unknown): Observable<never> {
  if (!(error instanceof HttpErrorResponse)) {
    return throwError(() => new ApiFailure('unknown', 'Something went wrong.'));
  }

  if (error.status === 0) {
    return throwError(
      () =>
        new ApiFailure(
          'network_error',
          'Could not reach the Go Links service. Check that the API is running.',
        ),
    );
  }

  const body = error.error as ApiErrorBody | null;
  if (body?.error?.message) {
    return throwError(
      () =>
        new ApiFailure(body.error.code, body.error.message, body.error.details ?? {}, body.requestId),
    );
  }

  return throwError(() => new ApiFailure('http_error', `Request failed (HTTP ${error.status}).`));
}
