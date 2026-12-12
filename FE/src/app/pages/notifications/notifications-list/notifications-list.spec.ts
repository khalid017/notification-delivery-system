import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { NotificationItem, Page } from '../../../core/models/notification.models';
import { NotificationsList } from './notifications-list';

@Component({ template: '' })
class DetailStub {}

describe('NotificationsList', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const items = (count: number): NotificationItem[] =>
    Array.from({ length: count }, (_, index) => ({
      id: `n${index}`,
      to: `user${index}@example.com`,
      subject: `Subject ${index}`,
      status: 'failed',
      attempts: 3,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
  const page = (pageNumber: number, total: number, count = 10): Page<NotificationItem> => ({
    items: items(count),
    page: pageNumber,
    pageSize: 10,
    total,
  });

  const element = () => harness.routeNativeElement!;
  const pendingList = (): TestRequest => http.expectOne((r) => r.url === '/api/dashboard/notifications');
  // Not fixture.whenStable(): in Angular 20 it also waits for pending HTTP requests, and ours only finish when
  // the test flushes them. Instead: let router navigation (a macrotask) finish, then run effects
  // (toObservable is effect-based) and change detection.
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    harness.detectChanges();
  };
  const open = async (url: string) => {
    await harness.navigateByUrl(url);
    await settle();
  };
  const respond = async (body: Page<NotificationItem>) => {
    pendingList().flush(body);
    await settle();
  };
  const chip = (label: string) =>
    Array.from(element().querySelectorAll<HTMLAnchorElement>('.chip')).find((c) => c.textContent!.trim() === label)!;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'notifications', component: NotificationsList },
            { path: 'notifications/:id', component: DetailStub },
          ],
          withComponentInputBinding(),
        ),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('loads page 1 of all notifications and shows the pager text', async () => {
    await open('/notifications');

    const request = pendingList();
    expect(request.request.urlWithParams).toBe('/api/dashboard/notifications?page=1&pageSize=10');
    request.flush(page(1, 23));
    await settle();

    expect(element().querySelectorAll('app-notification-table tbody tr.clickable').length).toBe(10);
    expect(element().querySelector('app-pager')!.textContent).toContain('1–10 of 23');
    expect(chip('All').getAttribute('aria-current')).toBe('true');
  });

  it('reads the filter and page from the URL', async () => {
    await open('/notifications?status=failed&page=2');

    expect(pendingList().request.urlWithParams).toBe('/api/dashboard/notifications?page=2&pageSize=10&status=failed');
    expect(chip('Failed').classList).toContain('selected');
    expect(chip('All').classList).not.toContain('selected');
  });

  it('choosing a chip filters and goes back to page 1', async () => {
    await open('/notifications?page=2');
    await respond(page(2, 23));

    chip('Delivered').click();
    await settle();

    expect(router.url).toBe('/notifications?status=delivered');
    expect(pendingList().request.urlWithParams).toBe('/api/dashboard/notifications?page=1&pageSize=10&status=delivered');
  });

  it('Next puts the page in the URL and loads it', async () => {
    await open('/notifications?status=failed');
    await respond(page(1, 23));

    const next = Array.from(element().querySelectorAll<HTMLButtonElement>('app-pager button')).find(
      (b) => b.textContent!.trim() === 'Next',
    )!;
    next.click();
    await settle();

    expect(router.url).toBe('/notifications?status=failed&page=2');
    expect(pendingList().request.urlWithParams).toBe('/api/dashboard/notifications?page=2&pageSize=10&status=failed');
  });

  it('shows the error with Retry, which loads again', async () => {
    await open('/notifications');
    pendingList().flush({ error: 'x' }, { status: 500, statusText: 'Error' });
    await settle();

    expect(element().querySelector('app-banner.danger')!.textContent).toContain("Couldn't load notifications.");

    element().querySelector<HTMLButtonElement>('.state button')!.click();
    await settle();
    await respond(page(1, 3, 3));

    expect(element().querySelector('app-banner.danger')).toBeNull();
    expect(element().querySelectorAll('tbody tr.clickable').length).toBe(3);
  });

  it('shows the right empty state for All and for a status', async () => {
    await open('/notifications');
    await respond(page(1, 0, 0));
    expect(element().textContent).toContain('No notifications yet');
    expect(element().textContent).toContain('Send one from Send test email, or call the API with your key.');

    await open('/notifications?status=failed');
    await respond(page(1, 0, 0));
    expect(element().textContent).toContain('No failed notifications');
  });

  it('treats an unknown status as All', async () => {
    await open('/notifications?status=bogus&page=abc');

    expect(pendingList().request.urlWithParams).toBe('/api/dashboard/notifications?page=1&pageSize=10');
    expect(chip('All').getAttribute('aria-current')).toBe('true');
  });

  it('a page past the end offers a way back to the first page', async () => {
    await open('/notifications?page=9');
    await respond(page(9, 23, 0));

    expect(element().textContent).toContain('Nothing on this page.');
    expect(element().querySelector<HTMLAnchorElement>('.empty a')!.getAttribute('href')).toBe('/notifications');
  });
});
