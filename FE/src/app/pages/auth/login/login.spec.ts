import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { fakeJwt } from '../../../core/auth/testing/fake-jwt';
import { Login, safeReturnUrl } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let navigateByUrl: jasmine.Spy;

  const input = (id: string) => element.querySelector<HTMLInputElement>(`#${id}`)!;
  const button = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
  };
  const submit = () => {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  const fillAndSubmit = () => {
    type('email', ' admin@acme.com ');
    type('password', 'secret-password');
    submit();
  };

  beforeEach(() => {
    localStorage.removeItem('np_token');
    TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    navigateByUrl = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    fixture = TestBed.createComponent(Login);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('np_token');
  });

  it('shows required errors and sends nothing when submitted empty', () => {
    submit();

    expect(element.textContent).toContain('Enter your email.');
    expect(element.textContent).toContain('Enter your password.');
    http.expectNone('/api/auth/login');
  });

  it('logs in with a trimmed email and goes to a safe returnUrl', () => {
    fixture.componentRef.setInput('returnUrl', '/notifications/abc');
    fillAndSubmit();

    const request = http.expectOne('/api/auth/login');
    expect(request.request.body).toEqual({ email: 'admin@acme.com', password: 'secret-password' });
    request.flush({ token: fakeJwt(3600), expiresAt: '', tenant: { id: 't1', name: 'Acme Inc', email: '', apiKeyPrefix: '', createdAt: '' } });

    expect(navigateByUrl).toHaveBeenCalledWith('/notifications/abc');
  });

  it('only accepts same-site return URLs', () => {
    expect(safeReturnUrl('/notifications/abc')).toBe('/notifications/abc');
    expect(safeReturnUrl(undefined)).toBe('/overview');
    expect(safeReturnUrl('//evil.com')).toBe('/overview');
    expect(safeReturnUrl('/\\evil.com')).toBe('/overview');
    expect(safeReturnUrl('https://evil.com')).toBe('/overview');
  });

  it('shows "Incorrect email or password." on a 401 and marks the password', () => {
    fillAndSubmit();
    http.expectOne('/api/auth/login').flush({ error: 'Incorrect email or password.' }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();

    expect(element.textContent).toContain('Incorrect email or password.');
    expect(input('password').classList).toContain('is-invalid');
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('shows the server error box when the API is unreachable', () => {
    fillAndSubmit();
    http.expectOne('/api/auth/login').error(new ProgressEvent('error'), { status: 0 });
    fixture.detectChanges();

    expect(element.querySelector('app-banner.danger')!.textContent).toContain("Couldn't reach the server. Try again.");
    expect(button().disabled).toBeFalse();
  });

  it('shows the session expired banner for ?expired=1', () => {
    expect(element.querySelector('app-banner.warning')).toBeNull();

    fixture.componentRef.setInput('expired', '1');
    fixture.detectChanges();

    expect(element.querySelector('app-banner.warning')!.textContent).toContain('Your session expired. Please log in again.');
  });

  it('disables the button and shows "Logging in…" while waiting', () => {
    fillAndSubmit();

    expect(button().disabled).toBeTrue();
    expect(button().textContent!.trim()).toBe('Logging in…');

    http.expectOne('/api/auth/login').flush({ error: 'x' }, { status: 401, statusText: 'Unauthorized' });
  });
});
