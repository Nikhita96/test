import { Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-toast-host',
  standalone: true,
  template: `
    <div class="toast-host" role="status" aria-live="polite" aria-atomic="false">
      @for (toast of toasts.toasts(); track toast.id) {
        <div class="toast" [class.toast--error]="toast.tone === 'error'">
          <span>{{ toast.message }}</span>
          <button type="button" class="toast__close" aria-label="Dismiss notification"
                  (click)="toasts.dismiss(toast.id)">&times;</button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .toast-host {
        position: fixed;
        inset-block-end: 1.5rem;
        inset-inline-end: 1.5rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        z-index: 50;
        max-width: min(24rem, calc(100vw - 3rem));
      }
      .toast {
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        padding: 0.75rem 0.9rem;
        border-radius: 0.6rem;
        background: var(--surface-raised);
        border: 1px solid var(--border);
        border-left: 3px solid var(--accent);
        box-shadow: var(--shadow-lg);
        font-size: 0.9rem;
        animation: toast-in 160ms ease-out;
      }
      .toast--error {
        border-left-color: var(--danger);
      }
      .toast__close {
        margin-inline-start: auto;
        background: none;
        border: 0;
        color: var(--text-muted);
        font-size: 1.1rem;
        line-height: 1;
        cursor: pointer;
        padding: 0 0.15rem;
      }
      .toast__close:hover {
        color: var(--text);
      }
      @keyframes toast-in {
        from {
          opacity: 0;
          transform: translateY(0.5rem);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .toast {
          animation: none;
        }
      }
    `,
  ],
})
export class ToastHost {
  readonly toasts = inject(ToastService);
}
