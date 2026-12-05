import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Route params (e.g. :id) bind straight to component input() signals.
    provideRouter(routes, withComponentInputBinding()),
    // Adds the Bearer token to API calls and ends the session on a 401.
    provideHttpClient(withInterceptors([authInterceptor])),
  ],
};
