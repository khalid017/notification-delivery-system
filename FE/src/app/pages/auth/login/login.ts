import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder until F2.2. */
@Component({
  selector: 'app-login',
  template: `
    <h1>Log in</h1>
    <p class="muted">Built in F2.2.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {}
