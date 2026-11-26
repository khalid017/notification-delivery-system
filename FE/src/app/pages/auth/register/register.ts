import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder until F2.3. */
@Component({
  selector: 'app-register',
  template: `
    <h1>Create account</h1>
    <p class="muted">Built in F2.3.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Register {}
