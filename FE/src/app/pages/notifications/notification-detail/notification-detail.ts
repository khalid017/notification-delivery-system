import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink, UrlTree } from '@angular/router';
import { EMPTY, catchError, of, switchMap, takeWhile, timer } from 'rxjs';

import { NotificationDetail } from '../../../core/models/notification.models';
import { DashboardService } from '../../../core/services/dashboard.service';
import { formatUtc, formatUtcTime } from '../../../core/time/format-time';
import { Banner } from '../../../shared/banner/banner';
import { StatusBadge } from '../../../shared/status-badge/status-badge';
import { TimeAgo } from '../../../shared/time-ago/time-ago';

const POLL_EVERY_MS = 5000;
/** Matches the backend's DeliveryProcessor.MaxAttempts. */
const MAX_ATTEMPTS = 3;
/** Marks a 404 in the stream, so polling can stop and the page can say "not found". */
const NOT_FOUND = 'not-found' as const;

type PollResult = NotificationDetail | typeof NOT_FOUND;

const isInFlight = (notification: NotificationDetail) =>
  notification.status === 'queued' || notification.status === 'processing';

@Component({
  selector: 'app-notification-detail',
  imports: [RouterLink, Banner, StatusBadge, TimeAgo],
  templateUrl: './notification-detail.html',
  styleUrl: './notification-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationDetailPage {
  private readonly dashboard = inject(DashboardService);
  private readonly router = inject(Router);

  /** Bound from the :id route param by withComponentInputBinding. */
  readonly id = input.required<string>();

  protected readonly maxAttempts = MAX_ATTEMPTS;

  protected readonly notification = signal<NotificationDetail | null>(null);
  protected readonly notFound = signal(false);
  protected readonly failed = signal(false);
  /** Bumped by Retry to start loading again. */
  private readonly reload = signal(0);

  /** "← Notifications" returns to the list with the same filter and page when that's where the user came from. */
  protected readonly backLink: UrlTree | string = this.previousListUrl() ?? '/notifications';

  /** Exact UTC times for the summary, formatted once per change rather than on every render. */
  protected readonly times = computed(() => {
    const notification = this.notification();
    return notification
      ? {
          created: formatUtc(notification.createdAt),
          updated: formatUtc(notification.updatedAt),
          delivered: notification.deliveredAt ? formatUtc(notification.deliveredAt) : null,
        }
      : null;
  });

  /** The API sends attempts oldest first; the timeline shows the newest first. */
  protected readonly attemptsNewestFirst = computed(() => {
    const notification = this.notification();
    if (!notification) {
      return [];
    }
    const finalAttempt = notification.status === 'failed' ? notification.attempts : null;
    return [...notification.deliveryAttempts].reverse().map((attempt) => ({
      ...attempt,
      time: formatUtcTime(attempt.attemptedAt),
      isFinal: attempt.attempt === finalAttempt,
    }));
  });

  private readonly query = computed(() => ({ id: this.id(), reload: this.reload() }));

  constructor() {
    toObservable(this.query)
      .pipe(
        // A new id (or Retry) restarts polling from scratch.
        switchMap(({ id }) =>
          timer(0, POLL_EVERY_MS).pipe(
            switchMap(() =>
              this.dashboard.detail(id).pipe(
                catchError((error: HttpErrorResponse) => {
                  if (error.status === 404) {
                    return of(NOT_FOUND);
                  }
                  // First load failed: show the error box. A later poll failed: keep the data, try again next tick.
                  if (this.notification() === null) {
                    this.failed.set(true);
                  }
                  return EMPTY;
                }),
              ),
            ),
            // Keep polling only while delivery is still happening; `true` also emits the final value.
            takeWhile((result: PollResult) => result !== NOT_FOUND && isInFlight(result), true),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (result === NOT_FOUND) {
          this.notFound.set(true);
          return;
        }
        this.notification.set(result);
        this.failed.set(false);
      });
  }

  protected retry(): void {
    this.failed.set(false);
    this.reload.update((count) => count + 1);
  }

  private previousListUrl(): UrlTree | null {
    const previous = this.router.currentNavigation()?.previousNavigation?.finalUrl;
    if (!previous) {
      return null;
    }
    const path = previous.root.children['primary']?.segments.map((segment) => segment.path) ?? [];
    return path.length === 1 && path[0] === 'notifications' ? previous : null;
  }
}
