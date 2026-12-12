import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  NotificationDetail,
  NotificationItem,
  NotificationStatus,
  Page,
  SendRequest,
  SendResponse,
  Stats,
} from '../models/notification.models';

/** The dashboard endpoints (BE-02 section 5.4). Typed HTTP calls only; pages decide what to do with them. */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  stats(): Observable<Stats> {
    return this.http.get<Stats>('/api/dashboard/stats');
  }

  /** Newest first. `status` undefined means all statuses, and is left out of the query string. */
  list(status: NotificationStatus | undefined, page: number, pageSize: number): Observable<Page<NotificationItem>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<Page<NotificationItem>>('/api/dashboard/notifications', { params });
  }

  detail(id: string): Observable<NotificationDetail> {
    return this.http.get<NotificationDetail>(`/api/dashboard/notifications/${encodeURIComponent(id)}`);
  }

  sendTestEmail(body: SendRequest): Observable<SendResponse> {
    return this.http.post<SendResponse>('/api/dashboard/test-email', body);
  }
}
