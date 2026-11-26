import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder until F5.2. */
@Component({
  selector: 'app-api-key',
  template: `
    <h1>API key</h1>
    <p class="muted">Built in F5.2.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiKeyPage {}
