import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { applyFieldErrors } from '../../../core/forms/apply-field-errors';
import { fieldErrorMessage } from '../../../core/forms/field-error-message';
import { ApiError } from '../../../core/models/api-error';
import { Banner } from '../../../shared/banner/banner';

type Field = 'name' | 'email' | 'password';

const REQUIRED_TEXT: Record<Field, string> = {
  name: 'Enter your business name.',
  email: 'Enter your email.',
  password: 'Enter a password.',
};

const GENERIC_ERROR = "Couldn't reach the server. Try again.";

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, Banner],
  templateUrl: './register.html',
  styleUrl: './register.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  // Same limits as the API (BE-02 section 5.7), so most mistakes are caught before a round trip.
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
  });

  protected readonly submitting = signal(false);
  protected readonly showPassword = signal(false);
  /** Shown in the danger box: a server failure, or API messages that match no field. */
  protected readonly generalError = signal<string | null>(null);

  /**
   * Sign-up is closed in production (the admin creates accounts). The form shows only when the API says it's open.
   * If the check itself fails, the form shows anyway: a closed API still answers the submit with 403.
   */
  protected readonly signup = signal<'loading' | 'open' | 'closed'>('loading');

  constructor() {
    this.auth
      .registrationStatus()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (status) => this.signup.set(status.enabled ? 'open' : 'closed'),
        error: () => this.signup.set('open'),
      });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { name, email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.generalError.set(null);

    this.auth.register(name.trim(), email.trim(), password).subscribe({
      next: () => void this.router.navigate(['/welcome']),
      error: (error: HttpErrorResponse) => {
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
    // Sign-up was closed after the page loaded.
    if (error.status === 403) {
      this.signup.set('closed');
      return;
    }

    if (error.status === 409) {
      const email = this.form.controls.email;
      email.setErrors({ server: 'An account with this email already exists.' });
      email.markAsTouched();
      return;
    }

    if (error.status === 400) {
      const body = error.error as ApiError | null;
      const unmatched = applyFieldErrors(this.form, body?.fields);
      if (unmatched.length > 0 || !body?.fields) {
        this.generalError.set(unmatched[0] ?? body?.error ?? GENERIC_ERROR);
      }
      return;
    }

    this.generalError.set(GENERIC_ERROR);
  }
}
