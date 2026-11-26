import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder until F3.2. */
@Component({
  selector: 'app-overview',
  template: `
    <h1>Overview</h1>
    <p class="muted">Built in F3.2.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {}
