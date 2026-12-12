import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { NotificationDetail, NotificationStatus } from '../../../core/models/notification.models';
import { NotificationDetailPage } from './notification-detail';

describe('NotificationDetailPage', () => {
  let fixture: ComponentFixture<NotificationDetailPage>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const URL = '/api/dashboard/notifications/n1';
  const sesError = 'Email address is not verified.';

  const detail = (status: NotificationStatus, attempts: number, overrides: Partial<NotificationDetail> = {}): NotificationDetail => ({
    id: 'n1',
    to: 'user@example.com',
    subject: 'Your order has shipped',
    body: 'Hello',
    status,
    attempts,
    lastError: null,
    createdAt: '2026-11-26T14:22:10Z',
    updatedAt: '2026-11-26T14:22:30Z',
    deliveredAt: null,
    deliveryAttempts: Array.from({ length: attempts }, (_, index) => ({
      attempt: index + 1,
      status: 'failed' as const,
      errorMessage: `${sesError} (${index + 1})`,
      attemptedAt: `2026-11-26T14:22:1${index}Z`,
    })),
    ...overrides,
  });

  const respond = (body: NotificationDetail) => {
    http.expectOne(URL).flush(body);
    fixture.detectChanges();
  };
  const text = () => element.textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NotificationDetailPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotificationDetailPage);
    fixture.componentRef.setInput('id', 'n1');
    element = fixture.nativeElement;
  });

  const start = () => {
    fixture.detectChanges();
    TestBed.tick(); // run the toObservable effect
    tick(0); // first timer emission
  };

  it('shows a failed notification with 3 attempts, newest first, and the final marker', fakeAsync(() => {
    start();
    respond(detail('failed', 3, { lastError: sesError }));

    expect(element.querySelector('h1')!.textContent).toContain('Your order has shipped');
    expect(text()).toContain('user@example.com');
    expect(element.querySelector('app-status-badge .badge')!.classList).toContain('large');
    expect(text()).toContain('3 of 3');
    expect(text()).toContain('Maximum retries reached');
    expect(text()).toContain('Nov 26, 2026, 14:22:10 UTC');

    const entries = Array.from(element.querySelectorAll('.timeline .entry'));
    expect(entries.map((e) => e.querySelector('.attempt-name')!.textContent!.trim())).toEqual([
      'Attempt 3',
      'Attempt 2',
      'Attempt 1',
    ]);
    expect(entries[0].querySelector('.error')!.textContent).toContain(`${sesError} (3)`);
    expect(entries[0].textContent).toContain('(Final)');
    expect(entries[1].textContent).not.toContain('(Final)');
    expect(entries[0].textContent).toContain('14:22:12 UTC');

    tick(15_000);
    http.expectNone(URL); // final status: no more polling
  }));

  it('polls while queued or processing and stops once delivered', fakeAsync(() => {
    start();
    respond(detail('queued', 0));
    expect(text()).toContain('No attempts yet.');

    tick(5000);
    respond(detail('processing', 1));

    tick(5000);
    respond(
      detail('delivered', 1, {
        deliveredAt: '2026-11-26T14:22:40Z',
        deliveryAttempts: [{ attempt: 1, status: 'success', errorMessage: null, attemptedAt: '2026-11-26T14:22:40Z' }],
      }),
    );

    expect(element.querySelector('app-status-badge')!.textContent!.trim()).toBe('Delivered');
    expect(text()).toContain('Delivered');
    expect(text()).toContain('Nov 26, 2026, 14:22:40 UTC');
    expect(element.querySelector('.timeline .badge')!.textContent!.trim()).toBe('Success');

    tick(10_000);
    http.expectNone(URL);
  }));

  it('shows "Notification not found" on a 404 and stops polling', fakeAsync(() => {
    start();
    http.expectOne(URL).flush({ error: 'Not found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(text()).toContain('Notification not found');
    tick(10_000);
    http.expectNone(URL);
  }));

  it('shows an error with Retry when the first load fails', fakeAsync(() => {
    start();
    http.expectOne(URL).flush({ error: 'x' }, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(element.querySelector('app-banner.danger')!.textContent).toContain("Couldn't load this notification.");

    element.querySelector<HTMLButtonElement>('.state button')!.click();
    fixture.detectChanges();
    TestBed.tick();
    tick(0);
    // The old polling timer was replaced: exactly one request now.
    const requests = http.match(URL);
    expect(requests.length).toBe(1);
    requests[0].flush(detail('failed', 3));
    fixture.detectChanges();

    expect(element.querySelector('app-banner.danger')).toBeNull();
    expect(text()).toContain('3 of 3');
    discardPeriodicTasks();
  }));

  it('renders the body as plain text, never as HTML', fakeAsync(() => {
    start();
    respond(detail('failed', 3, { body: '<b>bold</b>\nsecond line' }));

    const body = element.querySelector('.body')!;
    expect(body.querySelector('b')).toBeNull();
    expect(body.textContent).toBe('<b>bold</b>\nsecond line');
  }));
});
