import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { fakeJwt } from './testing/fake-jwt';

describe('authInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let auth: AuthService;
  const token = fakeJwt(3600);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.token.set(token);
  });

  afterEach(() => http.verify());

  it('adds the Bearer header to API calls', () => {
    client.get('/api/dashboard/stats').subscribe();

    const request = http.expectOne('/api/dashboard/stats');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    request.flush({});
  });

  it('does not add it to login, register, the sign-up check or other hosts', () => {
    client.post('/api/auth/login', {}).subscribe();
    client.post('/api/auth/register', {}).subscribe();
    client.get('/api/auth/registration').subscribe();
    client.get('https://example.com/data').subscribe();

    for (const url of ['/api/auth/login', '/api/auth/register', '/api/auth/registration', 'https://example.com/data']) {
      const request = http.expectOne(url);
      expect(request.request.headers.has('Authorization')).withContext(url).toBeFalse();
      request.flush({});
    }
  });

  it('expires the session on a 401 from an authenticated call', () => {
    const expireSession = spyOn(auth, 'expireSession');
    let failed = false;

    client.get('/api/dashboard/stats').subscribe({ error: () => (failed = true) });
    http.expectOne('/api/dashboard/stats').flush({ error: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(expireSession).toHaveBeenCalledTimes(1);
    expect(failed).toBeTrue(); // the error still reaches the caller
  });

  it("leaves login's own 401 to the page", () => {
    const expireSession = spyOn(auth, 'expireSession');

    client.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    http.expectOne('/api/auth/login').flush({ error: 'Incorrect email or password.' }, { status: 401, statusText: 'Unauthorized' });

    expect(expireSession).not.toHaveBeenCalled();
  });
});
