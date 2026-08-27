import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

/**
 * Transient confirmations ("Link created", "Copied"). Rendered into an
 * aria-live region so screen readers announce them without stealing focus.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 0;
  readonly toasts = signal<readonly Toast[]>([]);

  success(message: string): void {
    this.push(message, 'success');
  }

  error(message: string): void {
    this.push(message, 'error');
  }

  dismiss(id: number): void {
    this.toasts.update((current) => current.filter((toast) => toast.id !== id));
  }

  private push(message: string, tone: Toast['tone']): void {
    const id = this.nextId++;
    this.toasts.update((current) => [...current, { id, message, tone }]);
    // Errors linger; successes are disposable.
    setTimeout(() => this.dismiss(id), tone === 'error' ? 8000 : 4000);
  }
}
