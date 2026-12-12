import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap, tap } from 'rxjs';

import { NotificationStatus } from '../../../core/models/notification.models';
import { DashboardService } from '../../../core/services/dashboard.service';
import { Banner } from '../../../shared/banner/banner';
import { NotificationTable } from '../../../shared/notification-table/notification-table';
import { Pager } from '../../../shared/pager/pager';

const PAGE_SIZE = 10;
const STATUSES: readonly NotificationStatus[] = ['queued', 'processing', 'delivered', 'failed'];

interface Chip {
  label: string;
  status: NotificationStatus | undefined;
}

/**
 * The full notifications list. The URL is the source of truth for the filter and page
 * (/notifications?status=failed&page=2), so Back, refresh and shared links all keep the view.
 */
@Component({
  selector: 'app-notifications-list',
  imports: [RouterLink, Banner, NotificationTable, Pager],
  templateUrl: './notifications-list.html',
  styleUrl: './notifications-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsList {
  private readonly dashboard = inject(DashboardService);
  private readonly router = inject(Router);

  /** Query params, bound by withComponentInputBinding. Raw strings: anyone can type a URL. */
  readonly status = input<string>();
  readonly page = input<string>();

  protected readonly pageSize = PAGE_SIZE;
  protected readonly chips: Chip[] = [
    { label: 'All', status: undefined },
    { label: 'Queued', status: 'queued' },
    { label: 'Processing', status: 'processing' },
    { label: 'Delivered', status: 'delivered' },
    { label: 'Failed', status: 'failed' },
  ];

  /** Unknown values fall back to "All" and page 1 instead of failing. */
  protected readonly statusFilter = computed(() => {
    const status = this.status();
    return STATUSES.includes(status as NotificationStatus) ? (status as NotificationStatus) : undefined;
  });
  protected readonly pageNumber = computed(() => {
    const page = Number(this.page());
    return Number.isInteger(page) && page > 0 ? page : 1;
  });

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  /** Bumped by Refresh and Retry to fetch the same query again. */
  private readonly reload = signal(0);

  private readonly query = computed(() => ({
    status: this.statusFilter(),
    page: this.pageNumber(),
    reload: this.reload(),
  }));

  protected readonly result = toSignal(
    toObservable(this.query).pipe(
      tap(() => {
        this.loading.set(true);
        this.failed.set(false);
      }),
      // A newer query cancels the older request, so a slow old response can't overwrite a newer one.
      switchMap((query) =>
        this.dashboard.list(query.status, query.page, PAGE_SIZE).pipe(
          catchError(() => {
            this.failed.set(true);
            return of(null);
          }),
        ),
      ),
      tap(() => this.loading.set(false)),
    ),
    { initialValue: null },
  );

  protected refresh(): void {
    this.reload.update((count) => count + 1);
  }

  protected goToPage(page: number): void {
    void this.router.navigate([], {
      queryParams: { status: this.statusFilter(), page: page > 1 ? page : undefined },
    });
  }
}
