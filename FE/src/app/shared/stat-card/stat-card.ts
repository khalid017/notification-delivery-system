import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { NotificationStatus } from '../../core/models/notification.models';

/** One number on the Overview: a label with a status-coloured dot, and the count. Nothing else. */
@Component({
  selector: 'app-stat-card',
  imports: [DecimalPipe],
  template: `
    <p class="label">
      <span class="dot dot-{{ status() }}" aria-hidden="true"></span>
      {{ label() }}
    </p>
    <p class="value">{{ value() | number }}</p>
  `,
  styleUrl: './stat-card.css',
  host: { class: 'card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly status = input.required<NotificationStatus>();
}
