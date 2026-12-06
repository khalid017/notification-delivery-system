import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { Banner } from '../../../shared/banner/banner';

const DEFAULT_RETURN_URL = '/overview';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, Banner],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Query params, bound by withComponentInputBinding: ?expired=1 and ?returnUrl=/somewhere. */
  readonly expired = input<string>();
  readonly returnUrl = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected readonly submitting = signal(false);
  protected readonly invalidCredentials = signal(false);
  protected readonly serverError = signal(false);

  constructor() {
    // Editing either field clears the "Incorrect email or password" message.
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.invalidCredentials.set(false));
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.serverError.set(false);

    this.auth.login(email.trim(), password).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        if (error.status === 401) {
          this.invalidCredentials.set(true);
        } else {
          this.serverError.set(true);
        }
      },
    });
  }

  protected showError(field: 'email' | 'password'): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }
}

/**
 * Only same-site paths. "//evil.com" and "/\evil.com" also start with "/" but browsers treat them as
 * another host, which would turn the login page into an open redirect.
 */
export function safeReturnUrl(returnUrl: string | undefined): string {
  if (!returnUrl || !returnUrl.startsWith('/') || returnUrl.startsWith('//') || returnUrl.startsWith('/\\')) {
    return DEFAULT_RETURN_URL;
  }
  return returnUrl;
}
