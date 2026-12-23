import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { AuthService } from './auth.service';

/**
 * Adds the Bearer token to our API calls (never to the public auth calls or other hosts), and ends the session
 * when an authenticated call comes back 401. Login's own 401 ("Incorrect email or password") is left to the page.
 */
const PUBLIC_URLS = ['/api/auth/login', '/api/auth/register', '/api/auth/registration'];

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const isApi = request.url.startsWith('/api/');
  const isPublic = PUBLIC_URLS.includes(request.url);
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
