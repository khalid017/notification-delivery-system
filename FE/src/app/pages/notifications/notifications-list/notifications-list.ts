import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder until F4.1. */
@Component({
  selector: 'app-notifications-list',
  template: `
    <h1>Notifications</h1>
    <p class="muted">Built in F4.1.</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsList {}
