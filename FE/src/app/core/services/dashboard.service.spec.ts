import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let dashboard: DashboardService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    dashboard = TestBed.inject(DashboardService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('gets the stats', () => {
    dashboard.stats().subscribe();
    expect(http.expectOne('/api/dashboard/stats').request.method).toBe('GET');
  });

  it('leaves status out of the query when it is undefined ("All")', () => {
    dashboard.list(undefined, 1, 8).subscribe();

    const request = http.expectOne((r) => r.url === '/api/dashboard/notifications');
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('pageSize')).toBe('8');
    expect(request.request.params.has('status')).toBeFalse();
  });

  it('includes status when filtering', () => {
    dashboard.list('failed', 2, 10).subscribe();

    const request = http.expectOne((r) => r.url === '/api/dashboard/notifications');
    expect(request.request.urlWithParams).toBe('/api/dashboard/notifications?page=2&pageSize=10&status=failed');
  });

  it('encodes the id in the detail URL', () => {
    dashboard.detail('abc/../x').subscribe();
    http.expectOne('/api/dashboard/notifications/abc%2F..%2Fx');
  });

  it('posts the test email', () => {
    const body = { to: 'a@b.com', subject: 'Hi', body: 'Hello' };
    dashboard.sendTestEmail(body).subscribe();

    const request = http.expectOne('/api/dashboard/test-email');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
  });
});
