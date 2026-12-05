import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { UserMenu } from '../user-menu/user-menu';

/** The frame around every logged-in page: sidebar, header with the user menu, and the page itself. */
@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, UserMenu],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayout {
  private readonly auth = inject(AuthService);

  protected readonly tenantName = computed(() => this.auth.tenant()?.name ?? '');

  constructor() {
    // After a page refresh only the token survives, so fetch the tenant again.
    // A 401 is handled by the interceptor (session expired); other errors just leave the name empty.
    if (this.auth.tenant() === null) {
      this.auth
        .loadTenant()
        .pipe(takeUntilDestroyed())
        .subscribe({ error: () => undefined });
    }
  }

  protected logout(): void {
    this.auth.logout();
  }
}
