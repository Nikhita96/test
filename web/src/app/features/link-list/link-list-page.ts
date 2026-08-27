import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { ApiFailure, type Link, type LinkSort } from '../../core/link.model';
import { LinksService, shortUrlFor } from '../../core/links.service';
import { ToastService } from '../../core/toast.service';
import { RelativeTimePipe } from '../../shared/relative-time.pipe';

type LoadState = 'idle' | 'loading' | 'error';

@Component({
  selector: 'app-link-list-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, RelativeTimePipe],
  templateUrl: './link-list-page.html',
  styleUrl: './link-list-page.css',
})
export class LinkListPage {
  private readonly links = inject(LinksService);
  private readonly toasts = inject(ToastService);

  readonly search = new FormControl('', { nonNullable: true });
  readonly sort = signal<LinkSort>('recent');

  readonly items = signal<readonly Link[]>([]);
  readonly total = signal(0);
  readonly state = signal<LoadState>('loading');
  readonly errorMessage = signal<string | null>(null);
  /** Slug of the row awaiting delete confirmation, if any. */
  readonly pendingDelete = signal<string | null>(null);
  readonly copiedSlug = signal<string | null>(null);

  /** The term the currently displayed results were fetched with. */
  private readonly appliedQuery = signal('');

  readonly isFiltered = computed(() => this.appliedQuery().length > 0);
  readonly resultSummary = computed(() => {
    const shown = this.items().length;
    if (!this.isFiltered()) return `${shown} ${shown === 1 ? 'link' : 'links'}`;
    return `${shown} of ${this.total()} ${this.total() === 1 ? 'link' : 'links'} match`;
  });

  constructor() {
    // One subscription drives the list; search and sort both feed into it.
    this.search.valueChanges
      .pipe(debounceTime(200), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.load());
    this.load();
  }

  setSort(sort: LinkSort): void {
    if (this.sort() === sort) return;
    this.sort.set(sort);
    this.load();
  }

  load(): void {
    const q = this.search.value.trim();
    this.state.set('loading');
    this.links.list({ q, sort: this.sort() }).subscribe({
      next: (response) => {
        this.appliedQuery.set(q);
        this.items.set(response.data);
        this.total.set(response.meta.total);
        this.state.set('idle');
        this.errorMessage.set(null);
      },
      error: (error: unknown) => {
        this.state.set('error');
        this.errorMessage.set(
          error instanceof ApiFailure ? error.message : 'Could not load links.',
        );
      },
    });
  }

  shortUrl(link: Link): string {
    return shortUrlFor(link);
  }

  async copy(link: Link): Promise<void> {
    const url = this.shortUrl(link);
    try {
      await navigator.clipboard.writeText(url);
      this.copiedSlug.set(link.slug);
      setTimeout(() => {
        if (this.copiedSlug() === link.slug) this.copiedSlug.set(null);
      }, 2000);
    } catch {
      // Clipboard access is denied in some browsers/contexts; don't fail silently.
      this.toasts.error(`Could not copy automatically. The link is ${url}`);
    }
  }

  confirmDelete(slug: string): void {
    this.pendingDelete.set(slug);
  }

  cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  delete(link: Link): void {
    this.links.delete(link.slug).subscribe({
      next: () => {
        this.pendingDelete.set(null);
        this.items.update((current) => current.filter((item) => item.slug !== link.slug));
        this.total.update((count) => Math.max(0, count - 1));
        this.toasts.success(`Deleted go/${link.slug}`);
      },
      error: (error: unknown) => {
        this.pendingDelete.set(null);
        this.toasts.error(
          error instanceof ApiFailure ? error.message : `Could not delete go/${link.slug}.`,
        );
      },
    });
  }
}
