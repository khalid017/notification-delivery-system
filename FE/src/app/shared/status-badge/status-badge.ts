import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { NotificationStatus } from '../../core/models/notification.models';

const LABELS: Record<NotificationStatus, string> = {
  queued: 'Queued',
  processing: 'Processing',
  delivered: 'Delivered',
  failed: 'Failed',
};

/** The coloured pill for a notification status. Always has a text label: colour is never the only signal. */
@Component({
  selector: 'app-status-badge',
  template: `<span class="badge badge-{{ status() }}" [class.large]="size() === 'large'">{{ label() }}</span>`,
  styles: `
    .large {
      padding: 4px 12px;
      font-size: 13px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadge {
  readonly status = input.required<NotificationStatus>();
  /** `large` is used at the top of the notification detail page. */
  readonly size = input<'normal' | 'large'>('normal');

  protected readonly label = computed(() => LABELS[this.status()]);
}
