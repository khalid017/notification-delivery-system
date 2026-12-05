import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { AuthService } from './auth.service';

/**
 * Adds the Bearer token to our API calls (never to login/register or other hosts), and ends the session
 * when an authenticated call comes back 401. Login's own 401 ("Incorrect email or password") is left to the page.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const isApi = request.url.startsWith('/api/');
  const isPublic = request.url === '/api/auth/login' || request.url === '/api/auth/register';
  const token = auth.token();

  const outgoing =
    isApi && !isPublic && token
      ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : request;

  return next(outgoing).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && isApi && !isPublic) {
        auth.expireSession();
      }
      return throwError(() => error);
    }),
  );
};
