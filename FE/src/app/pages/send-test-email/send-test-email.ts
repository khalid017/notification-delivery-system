import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { applyFieldErrors } from '../../core/forms/apply-field-errors';
import { fieldErrorMessage } from '../../core/forms/field-error-message';
import { ApiError } from '../../core/models/api-error';
import { DashboardService } from '../../core/services/dashboard.service';
import { Banner } from '../../shared/banner/banner';

type Field = 'to' | 'subject' | 'body';

const REQUIRED_TEXT: Record<Field, string> = {
  to: 'Enter a recipient email.',
  subject: 'Enter a subject.',
  body: 'Enter a message.',
};
const QUEUE_FAILED = "Couldn't queue the email. Try again.";
const GENERIC_ERROR = "Couldn't reach the server. Try again.";
const LIMIT_REACHED = 'Sending limit reached. Try again later.';

/** Sends an email as the logged-in tenant (POST /api/dashboard/test-email), no API key needed. */
@Component({
  selector: 'app-send-test-email',
  imports: [ReactiveFormsModule, RouterLink, Banner],
  templateUrl: './send-test-email.html',
  styleUrl: './send-test-email.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SendTestEmail {
  private readonly dashboard = inject(DashboardService);
  private readonly toInput = viewChild.required<ElementRef<HTMLInputElement>>('toInput');

  // Same rules as the API's SendRequest (BE-02 section 5.7). The control is named `body` (labelled "Message")
  // so a 400 `fields.body` from the API lands on it directly.
  protected readonly form = inject(NonNullableFormBuilder).group({
    to: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    subject: ['', [Validators.required, Validators.maxLength(200)]],
    body: ['', [Validators.required, Validators.maxLength(10_000)]],
  });

  protected readonly submitting = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { to, subject, body } = this.form.getRawValue();
    this.sent.set(false);
    this.error.set(null);
    this.submitting.set(true);

    this.dashboard.sendTestEmail({ to: to.trim(), subject, body }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.sent.set(true);
        // Back to empty and untouched (non-nullable controls reset to '', not null), ready for the next one.
        this.form.reset();
        this.toInput().nativeElement.focus();
      },
      error: (error: HttpErrorResponse) => {
        // The typed values stay, so the user can simply try again.
        this.submitting.set(false);
        this.handleError(error);
      },
    });
  }

  protected showError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  protected errorMessage(field: Field): string {
    return fieldErrorMessage(this.form.controls[field].errors, REQUIRED_TEXT[field]);
  }

  private handleError(error: HttpErrorResponse): void {
    if (error.status === 400) {
      const body = error.error as ApiError | null;
      const unmatched = applyFieldErrors(this.form, body?.fields);
      if (unmatched.length > 0 || !body?.fields) {
        this.error.set(unmatched[0] ?? body?.error ?? GENERIC_ERROR);
      }
      return;
    }

    // 429: a send limit was reached. The API's message names the limit (e.g. "10 emails per minute").
    if (error.status === 429) {
      this.error.set((error.error as ApiError | null)?.error ?? LIMIT_REACHED);
      return;
    }

    // 503: the API saved the notification but couldn't put it on the queue.
    this.error.set(error.status === 503 ? QUEUE_FAILED : GENERIC_ERROR);
  }
}
