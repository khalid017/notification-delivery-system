import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Route params (e.g. :id) bind straight to component input() signals.
    provideRouter(routes, withComponentInputBinding()),
    // F2.1 adds withInterceptors([authInterceptor]).
    provideHttpClient(),
  ],
};
