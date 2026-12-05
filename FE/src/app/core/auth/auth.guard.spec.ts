import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';

import { authGuard, guestGuard, pendingKeyGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { fakeJwt } from './testing/fake-jwt';

describe('auth guards', () => {
  let auth: AuthService;
  let router: Router;
  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/notifications/abc' } as RouterStateSnapshot;

  const run = (guard: typeof authGuard) => TestBed.runInInjectionContext(() => guard(route, state));

  beforeEach(() => {
    localStorage.removeItem('np_token');
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => localStorage.removeItem('np_token'));

  describe('authGuard', () => {
    it('allows a logged-in user', () => {
      auth.token.set(fakeJwt(3600));
      expect(run(authGuard)).toBeTrue();
    });

    it('sends a logged-out user to /login with returnUrl', () => {
      const result = run(authGuard);

      expect(result instanceof UrlTree).toBeTrue();
      expect(router.serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Fnotifications%2Fabc');
    });

    it('clears an expired token and adds expired=1', () => {
      auth.token.set(fakeJwt(-60));

      const result = run(authGuard) as UrlTree;

      expect(router.serializeUrl(result)).toBe('/login?returnUrl=%2Fnotifications%2Fabc&expired=1');
      expect(auth.token()).toBeNull();
    });
  });

  it('guestGuard sends a logged-in user to /overview and lets guests through', () => {
    expect(run(guestGuard)).toBeTrue();

    auth.token.set(fakeJwt(3600));
    expect(router.serializeUrl(run(guestGuard) as UrlTree)).toBe('/overview');
  });

  it('pendingKeyGuard allows /welcome only while a key is pending', () => {
    expect(router.serializeUrl(run(pendingKeyGuard) as UrlTree)).toBe('/overview');

    auth.pendingApiKey.set('np_secret-key');
    expect(run(pendingKeyGuard)).toBeTrue();
  });
});
