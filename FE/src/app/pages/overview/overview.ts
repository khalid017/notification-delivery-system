import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, forkJoin, switchMap, timer } from 'rxjs';

import { NotificationItem, Stats } from '../../core/models/notification.models';
import { DashboardService } from '../../core/services/dashboard.service';
import { Banner } from '../../shared/banner/banner';
import { NotificationTable } from '../../shared/notification-table/notification-table';
import { StatCard } from '../../shared/stat-card/stat-card';

const POLL_EVERY_MS = 5000;
const RECENT_COUNT = 8;

@Component({
  selector: 'app-overview',
  imports: [RouterLink, Banner, NotificationTable, StatCard],
  templateUrl: './overview.html',
  styleUrl: './overview.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {
  private readonly dashboard = inject(DashboardService);

  /** null until the first successful load (skeletons until then). */
  protected readonly stats = signal<Stats | null>(null);
  protected readonly recent = signal<NotificationItem[] | null>(null);
  protected readonly refreshFailed = signal(false);

  constructor() {
    timer(0, POLL_EVERY_MS)
      .pipe(
        // A new tick cancels a request still in flight, so slow responses never pile up.
        switchMap(() =>
          forkJoin({
            stats: this.dashboard.stats(),
            recent: this.dashboard.list(undefined, 1, RECENT_COUNT),
          }).pipe(
            // Inside switchMap: one failed refresh is swallowed here, so the polling stream keeps going.
            // The last good data stays on screen.
            catchError(() => {
              this.refreshFailed.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ stats, recent }) => {
        this.stats.set(stats);
        this.recent.set(recent.items);
        this.refreshFailed.set(false);
      });
  }
}
