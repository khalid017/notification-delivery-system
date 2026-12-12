import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { NotificationItem } from '../../core/models/notification.models';
import { StatusBadge } from '../status-badge/status-badge';
import { TimeAgo } from '../time-ago/time-ago';

/**
 * The notifications table shared by the Overview and the Notifications list.
 * `items` null means "still loading": skeleton rows. Empty states belong to the page (their wording differs).
 */
@Component({
  selector: 'app-notification-table',
  imports: [RouterLink, StatusBadge, TimeAgo],
  templateUrl: './notification-table.html',
  styleUrl: './notification-table.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationTable {
  private readonly router = inject(Router);

  readonly items = input.required<NotificationItem[] | null>();
  readonly skeletonRows = input(5);

  protected readonly skeletons = computed(() => Array.from({ length: this.skeletonRows() }, (_, index) => index));

  /** Mouse users can click anywhere on the row. Keyboard users use the link in the first cell. */
  protected openRow(event: MouseEvent, id: string): void {
    if ((event.target as HTMLElement).closest('a')) {
      return; // the link already navigates
    }
    void this.router.navigate(['/notifications', id]);
  }
}
