import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Placeholder until F4.2. `id` comes from the `:id` route param via withComponentInputBinding. */
@Component({
  selector: 'app-notification-detail',
  template: `
    <h1>Notification</h1>
    <p class="muted">Id: <span class="mono">{{ id() }}</span>. Built in F4.2.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationDetailPage {
  readonly id = input.required<string>();
}
