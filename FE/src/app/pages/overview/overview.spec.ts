import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { NotificationItem, Stats } from '../../core/models/notification.models';
import { Overview } from './overview';

describe('Overview', () => {
  let fixture: ComponentFixture<Overview>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const stats: Stats = { queued: 1, processing: 0, delivered: 12_480, failed: 3 };
  const item: NotificationItem = {
    id: 'n1',
    to: 'user@example.com',
    subject: 'Your order has shipped',
    status: 'delivered',
    attempts: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const respond = (statsBody: Stats, items: NotificationItem[]) => {
    http.expectOne('/api/dashboard/stats').flush(statsBody);
    http
      .expectOne((r) => r.url === '/api/dashboard/notifications')
      .flush({ items, page: 1, pageSize: 8, total: items.length });
    fixture.detectChanges();
  };
  const fail = () => {
    http.expectOne('/api/dashboard/stats').flush({ error: 'x' }, { status: 500, statusText: 'Error' });
    // forkJoin cancels the sibling request when one fails.
    http.match((r) => r.url === '/api/dashboard/notifications');
    fixture.detectChanges();
  };
  const values = () => Array.from(element.querySelectorAll('app-stat-card .value')).map((v) => v.textContent!.trim());
  const banner = () => element.querySelector('app-banner.danger');

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Overview],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  const create = () => {
    fixture = TestBed.createComponent(Overview);
    element = fixture.nativeElement;
    fixture.detectChanges();
  };

  it('shows skeletons, then the counts and the 8 newest notifications', fakeAsync(() => {
    create();
    tick(0);
    expect(element.querySelectorAll('.skeleton-card').length).toBe(4);
    expect(element.querySelectorAll('app-notification-table tbody tr[aria-hidden="true"]').length).toBe(5);

    const list = http.expectOne((r) => r.url === '/api/dashboard/notifications');
    expect(list.request.urlWithParams).toBe('/api/dashboard/notifications?page=1&pageSize=8');
    http.expectOne('/api/dashboard/stats').flush(stats);
    list.flush({ items: [item], page: 1, pageSize: 8, total: 1 });
    fixture.detectChanges();

    expect(values()).toEqual(['1', '0', '12,480', '3']);
    expect(element.querySelector('tbody')!.textContent).toContain('Your order has shipped');
    discardPeriodicTasks();
  }));

  it('polls every 5 seconds', fakeAsync(() => {
    create();
    tick(0);
    respond(stats, [item]);

    tick(5000);
    respond({ ...stats, failed: 4 }, [item]);

    expect(values()[3]).toBe('4');
    discardPeriodicTasks();
  }));

  it('keeps the last data and shows the banner when a refresh fails, then recovers', fakeAsync(() => {
    create();
    tick(0);
    respond(stats, [item]);

    tick(5000);
    fail();
    expect(banner()!.textContent).toContain("Couldn't refresh. Retrying…");
    expect(values()).toEqual(['1', '0', '12,480', '3']);
    expect(element.querySelector('tbody')!.textContent).toContain('Your order has shipped');

    tick(5000);
    respond(stats, [item]);
    expect(banner()).toBeNull();
    discardPeriodicTasks();
  }));

  it('shows the empty state when there are no notifications', fakeAsync(() => {
    create();
    tick(0);
    respond({ queued: 0, processing: 0, delivered: 0, failed: 0 }, []);

    expect(element.textContent).toContain('No notifications yet');
    expect(element.textContent).toContain('Send one from Send test email, or call the API with your key.');
    expect(element.querySelector('app-notification-table')).toBeNull();
    discardPeriodicTasks();
  }));
});
