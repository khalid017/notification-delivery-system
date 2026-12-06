import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { Clock } from '../../core/clock.service';
import { formatRelative, formatUtc } from '../../core/time/format-time';

/** "12s ago", with the exact UTC time as a tooltip. Refreshes on the shared Clock tick, not by reloading data. */
@Component({
  selector: 'app-time-ago',
  template: `<time [attr.datetime]="value()" [title]="exact()">{{ relative() }}</time>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeAgo {
  private readonly clock = inject(Clock);

  /** An ISO 8601 UTC timestamp from the API. */
  readonly value = input.required<string>();

  protected readonly relative = computed(() => formatRelative(this.value(), this.clock.now()));
  protected readonly exact = computed(() => formatUtc(this.value()));
}
