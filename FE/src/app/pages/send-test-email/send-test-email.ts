import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder until F5.1. */
@Component({
  selector: 'app-send-test-email',
  template: `
    <h1>Send test email</h1>
    <p class="muted">Built in F5.1.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SendTestEmail {}
