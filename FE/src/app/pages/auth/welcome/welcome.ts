import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder until F2.3. */
@Component({
  selector: 'app-welcome',
  template: `
    <h1>Your API key</h1>
    <p class="muted">Built in F2.3.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Welcome {}
