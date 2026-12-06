import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { ApiKeyReveal } from '../../../shared/api-key-reveal/api-key-reveal';

/**
 * Shown once, right after registering. The key lives only in memory (AuthService.pendingApiKey), so a
 * refresh loses it and pendingKeyGuard sends the user on to /overview; it can be replaced from the API key page.
 */
@Component({
  selector: 'app-welcome',
  imports: [ApiKeyReveal],
  template: `
    <section class="card auth-card">
      <h1>Your API key</h1>
      <app-api-key-reveal [apiKey]="apiKey()" actionLabel="Continue to dashboard" (done)="continue()" />
    </section>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      max-width: 480px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Welcome {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  // pendingKeyGuard guarantees a key is present when this page opens.
  protected readonly apiKey = computed(() => this.auth.pendingApiKey() ?? '');

  protected continue(): void {
    this.auth.pendingApiKey.set(null);
    void this.router.navigate(['/overview']);
  }
}
