import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { RegisterResponse } from '../models/auth.models';
import { AuthService } from './auth.service';
import { fakeJwt } from './testing/fake-jwt';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('np_token');
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('np_token');
  });

  it('isLoggedIn() is true for a valid token and false for an expired one', () => {
    auth.token.set(fakeJwt(3600));
    expect(auth.isLoggedIn()).toBeTrue();

    auth.token.set(fakeJwt(-60));
    expect(auth.isLoggedIn()).toBeFalse();

    auth.token.set(null);
    expect(auth.isLoggedIn()).toBeFalse();
  });

  it('logout() clears the token, the tenant and storage', () => {
    auth.login('admin@acme.com', 'secret-password').subscribe();
    http.expectOne('/api/auth/login').flush({
      token: fakeJwt(3600),
      expiresAt: '2026-11-27T10:00:00Z',
      tenant: { id: 't1', name: 'Acme Inc', email: 'admin@acme.com', apiKeyPrefix: 'np_abc', createdAt: '' },
    });
    expect(localStorage.getItem('np_token')).not.toBeNull();

    auth.logout();

    expect(auth.token()).toBeNull();
    expect(auth.tenant()).toBeNull();
    expect(localStorage.getItem('np_token')).toBeNull();
  });

  it('register() stores the token and keeps the pending API key', () => {
    const token = fakeJwt(3600);
    const response: RegisterResponse = {
      token,
      expiresAt: '2026-11-27T10:00:00Z',
      tenant: { id: 't1', name: 'Acme Inc', email: 'admin@acme.com', apiKeyPrefix: 'np_abc', createdAt: '' },
      apiKey: 'np_secret-key',
    };

    auth.register('Acme Inc', 'admin@acme.com', 'secret-password').subscribe();
    const request = http.expectOne('/api/auth/register');
    expect(request.request.body).toEqual({ name: 'Acme Inc', email: 'admin@acme.com', password: 'secret-password' });
    request.flush(response);

    expect(auth.token()).toBe(token);
    expect(localStorage.getItem('np_token')).toBe(token);
    expect(auth.tenant()?.name).toBe('Acme Inc');
    expect(auth.pendingApiKey()).toBe('np_secret-key');
  });

  it('registrationStatus() asks the API whether sign-up is open', () => {
    let enabled: boolean | undefined;
    auth.registrationStatus().subscribe((status) => (enabled = status.enabled));

    const request = http.expectOne('/api/auth/registration');
    expect(request.request.method).toBe('GET');
    request.flush({ enabled: false });

    expect(enabled).toBeFalse();
  });
});
