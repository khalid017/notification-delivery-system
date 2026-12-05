import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';

/**
 * Pages behind login. Logged out → /login?returnUrl=…; if a token was stored but has expired, it is
 * cleared and `expired=1` is added so the Login page shows "Your session expired".
 * Guards are UX only: the API enforces auth on every call.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isLoggedIn()) {
    return true;
  }

  const hadExpiredToken = auth.token() !== null;
  if (hadExpiredToken) {
    auth.clearSession();
  }

  return inject(Router).createUrlTree(['/login'], {
    queryParams: hadExpiredToken ? { returnUrl: state.url, expired: 1 } : { returnUrl: state.url },
  });
};

/** Login and Register: a logged-in user goes straight to the dashboard. */
export const guestGuard: CanActivateFn = () =>
  inject(AuthService).isLoggedIn() ? inject(Router).createUrlTree(['/overview']) : true;

/** Welcome: only right after registering, while the new API key is still in memory. */
export const pendingKeyGuard: CanActivateFn = () =>
  inject(AuthService).pendingApiKey() !== null ? true : inject(Router).createUrlTree(['/overview']);
