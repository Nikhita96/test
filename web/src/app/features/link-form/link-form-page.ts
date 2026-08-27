import { Component, computed, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
  type ValidationErrors,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiFailure } from '../../core/link.model';
import { CURRENT_USER } from '../../core/current-user';
import { LinksService } from '../../core/links.service';
import { ToastService } from '../../core/toast.service';

/**
 * Mirrors the server's slug rule so a typo is caught before a round trip.
 * The server stays the authority — this is a convenience, not the gate.
 */
const SLUG_PATTERN = /^[a-z0-9]+(?:[-_/][a-z0-9]+)*$/;

function httpUrlValidator(control: AbstractControl): ValidationErrors | null {
  const value = (control.value as string | null)?.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? null
      : { protocol: true };
  } catch {
    return { url: true };
  }
}

@Component({
  selector: 'app-link-form-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './link-form-page.html',
  styleUrl: './link-form-page.css',
})
export class LinkFormPage {
  private readonly fb = inject(FormBuilder);
  private readonly links = inject(LinksService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toasts = inject(ToastService);

  /** Set when the route is `/links/:slug/edit`. */
  readonly editingSlug = signal<string | null>(null);
  readonly arrivedFromMiss = signal(false);
  readonly submitting = signal(false);
  readonly formError = signal<string | null>(null);
  readonly requestId = signal<string | null>(null);
  /** Server-side field errors, merged into the same messages as client ones. */
  readonly serverFieldErrors = signal<Record<string, string[]>>({});

  readonly form = this.fb.nonNullable.group({
    slug: [
      '',
      [Validators.required, Validators.maxLength(64), Validators.pattern(SLUG_PATTERN)],
    ],
    url: ['', [Validators.required, httpUrlValidator]],
    description: ['', [Validators.maxLength(280)]],
    owner: [CURRENT_USER, [Validators.required, Validators.maxLength(64)]],
  });

  readonly isEditing = computed(() => this.editingSlug() !== null);
  /** Live `go/<slug>` preview, normalised the same way the server will. */
  readonly slugPreview = signal('');

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const editSlug = this.route.snapshot.paramMap.get('slug');

    if (editSlug) {
      this.editingSlug.set(editSlug);
      this.form.controls.slug.disable();
      this.loadForEdit(editSlug);
    } else {
      // Arriving from a missed redirect: prefill the slug the person typed.
      const prefill = params.get('slug');
      if (prefill) this.form.controls.slug.setValue(prefill);
      this.arrivedFromMiss.set(params.get('missing') === '1');
    }

    this.slugPreview.set(this.form.getRawValue().slug);
    this.form.controls.slug.valueChanges.subscribe((value) =>
      this.slugPreview.set(this.normalise(value)),
    );
  }

  /** Shows the messages for a control once the user has engaged with it. */
  messagesFor(name: 'slug' | 'url' | 'description' | 'owner'): string[] {
    const control = this.form.controls[name];
    const server = this.serverFieldErrors()[name] ?? [];
    if (server.length > 0) return server;
    if (!control.touched && !control.dirty) return [];

    const errors = control.errors;
    if (!errors) return [];
    if (errors['required']) return [`${this.label(name)} is required.`];
    if (errors['maxlength']) {
      return [`${this.label(name)} must be ${errors['maxlength'].requiredLength} characters or fewer.`];
    }
    if (errors['pattern']) {
      return ['Use lowercase letters, numbers, and single - _ / separators, e.g. design-system.'];
    }
    if (errors['url']) return ['Enter an absolute URL, e.g. https://example.com/docs.'];
    if (errors['protocol']) return ['Only http and https destinations are allowed.'];
    return ['That value is not valid.'];
  }

  hasError(name: 'slug' | 'url' | 'description' | 'owner'): boolean {
    return this.messagesFor(name).length > 0;
  }

  submit(): void {
    this.formError.set(null);
    this.serverFieldErrors.set({});

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      // Move focus to the first problem so keyboard and screen reader users
      // are not left guessing why nothing happened.
      const firstInvalid = Object.keys(this.form.controls).find(
        (key) => this.form.get(key)?.invalid,
      );
      if (firstInvalid) document.getElementById(firstInvalid)?.focus();
      return;
    }

    const value = this.form.getRawValue();
    const description = value.description.trim() || null;
    this.submitting.set(true);

    const request = this.isEditing()
      ? this.links.update(this.editingSlug()!, {
          url: value.url.trim(),
          description,
          owner: value.owner.trim(),
        })
      : this.links.create({
          slug: this.normalise(value.slug),
          url: value.url.trim(),
          description,
          owner: value.owner.trim(),
        });

    request.subscribe({
      next: (response) => {
        this.submitting.set(false);
        this.toasts.success(
          this.isEditing()
            ? `Updated go/${response.data.slug}`
            : `Created go/${response.data.slug}`,
        );
        void this.router.navigate(['/']);
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.handleFailure(error);
      },
    });
  }

  private loadForEdit(slug: string): void {
    this.form.disable();
    this.links.get(slug).subscribe({
      next: ({ data }) => {
        this.form.enable();
        this.form.controls.slug.disable();
        this.form.patchValue({
          slug: data.slug,
          url: data.url,
          description: data.description ?? '',
          owner: data.owner,
        });
      },
      error: (error: unknown) => {
        this.form.enable();
        this.form.controls.slug.disable();
        this.handleFailure(error);
      },
    });
  }

  private handleFailure(error: unknown): void {
    if (!(error instanceof ApiFailure)) {
      this.formError.set('Something went wrong. Please try again.');
      return;
    }
    this.requestId.set(error.requestId);
    this.serverFieldErrors.set(error.fieldErrors);

    if (error.code === 'conflict') {
      this.formError.set(null);
      this.serverFieldErrors.set({
        slug: [`go/${this.normalise(this.form.getRawValue().slug)} is already taken.`],
      });
      document.getElementById('slug')?.focus();
      return;
    }
    if (Object.keys(error.fieldErrors).length === 0) this.formError.set(error.message);
  }

  private normalise(raw: string): string {
    return raw.trim().replace(/^\/+|\/+$/g, '').toLowerCase();
  }

  private label(name: string): string {
    return { slug: 'Slug', url: 'Destination URL', description: 'Description', owner: 'Owner' }[
      name
    ] as string;
  }
}
