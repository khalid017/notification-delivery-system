import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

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
  private readonly router = inject(Router);

  // F2.1: replaced by AuthService.tenant()?.name.
  protected readonly tenantName = signal('Acme Inc');

  // F2.1: replaced by AuthService.logout(), which also clears the token.
  protected logout(): void {
    void this.router.navigate(['/login']);
  }
}
