import { HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';

import { AuthService } from '../../core/auth/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { ApiKeyReveal } from '../../shared/api-key-reveal/api-key-reveal';
import { Banner } from '../../shared/banner/banner';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { CopyButton } from '../../shared/copy-button/copy-button';

/**
 * The tenant's API key: only the prefix is ever known after registering (the server stores a hash), so the
 * page shows it masked and offers rotation: confirm → new key shown once → acknowledged.
 */
@Component({
  selector: 'app-api-key',
  imports: [ApiKeyReveal, Banner, ConfirmDialog, CopyButton],
  templateUrl: './api-key.html',
  styleUrl: './api-key.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiKeyPage {
  private readonly auth = inject(AuthService);
  private readonly tenants = inject(TenantService);
  private readonly confirmDialog = viewChild.required(ConfirmDialog);

  /** null until the tenant is loaded (after a page refresh it comes from /auth/me). */
  protected readonly maskedKey = computed(() => {
    const prefix = this.auth.tenant()?.apiKeyPrefix;
    return prefix ? `${prefix}${'•'.repeat(12)}` : null;
  });

  protected readonly regenerating = signal(false);
  protected readonly failed = signal(false);
  /** The new full key, shown once until the user clicks Done. */
  protected readonly newKey = signal<string | null>(null);

  // Uses the current origin, so the snippet is right locally and on CloudFront alike.
  protected readonly quickStart = [
    `curl -X POST ${inject(DOCUMENT).location.origin}/api/notifications \\`,
    '  -H "X-API-Key: np_your_key" \\',
    '  -H "Content-Type: application/json" \\',
    `  -d '{"to": "user@example.com", "subject": "Hello", "body": "Your first notification"}'`,
  ].join('\n');

  protected askToRegenerate(): void {
    this.failed.set(false);
    this.confirmDialog().open();
  }

  protected regenerate(): void {
    this.regenerating.set(true);

    this.tenants.regenerateKey().subscribe({
      next: ({ apiKey, apiKeyPrefix }) => {
        this.regenerating.set(false);
        this.newKey.set(apiKey);
        // Update the shared tenant now, so no page ever shows the old (now dead) prefix.
        this.auth.tenant.update((tenant) => (tenant ? { ...tenant, apiKeyPrefix } : tenant));
      },
      // A 401 (tenant gone) is handled by the interceptor; anything else is shown here.
      error: (error: HttpErrorResponse) => {
        this.regenerating.set(false);
        if (error.status !== 401) {
          this.failed.set(true);
        }
      },
    });
  }

  protected done(): void {
    this.newKey.set(null);
  }
}
