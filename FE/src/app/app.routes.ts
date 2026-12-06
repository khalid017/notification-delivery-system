import { Routes } from '@angular/router';

import { authGuard, guestGuard, pendingKeyGuard } from './core/auth/auth.guard';

// Every page is lazy-loaded: each becomes its own chunk, downloaded on first visit.
// The guards run before the chunk is fetched, so a logged-out user never downloads dashboard code.
export const routes: Routes = [
  // Two layout routes on the same '' path: the router tries this one first, and a URL that matches
  // none of its children (e.g. /overview) falls through to the main layout below.
  {
    path: '',
    loadComponent: () =>
      import('./layout/auth-layout/auth-layout').then((m) => m.AuthLayout),
    children: [
      {
        path: 'login',
        title: 'Log in',
        canActivate: [guestGuard],
        loadComponent: () => import('./pages/auth/login/login').then((m) => m.Login),
      },
      {
        path: 'register',
        title: 'Create account',
        canActivate: [guestGuard],
        loadComponent: () => import('./pages/auth/register/register').then((m) => m.Register),
      },
      {
        path: 'welcome',
        title: 'Your API key',
        canActivate: [pendingKeyGuard],
        loadComponent: () => import('./pages/auth/welcome/welcome').then((m) => m.Welcome),
      },
    ],
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/main-layout/main-layout').then((m) => m.MainLayout),
    children: [
      {
        path: 'overview',
        title: 'Overview',
        loadComponent: () => import('./pages/overview/overview').then((m) => m.Overview),
      },
      {
        path: 'notifications',
        title: 'Notifications',
        loadComponent: () =>
          import('./pages/notifications/notifications-list/notifications-list').then(
            (m) => m.NotificationsList,
          ),
      },
      {
        path: 'notifications/:id',
        title: 'Notification',
        loadComponent: () =>
          import('./pages/notifications/notification-detail/notification-detail').then(
            (m) => m.NotificationDetailPage,
          ),
      },
      {
        path: 'send-test-email',
        title: 'Send test email',
        loadComponent: () =>
          import('./pages/send-test-email/send-test-email').then((m) => m.SendTestEmail),
      },
      {
        path: 'api-key',
        title: 'API key',
        loadComponent: () => import('./pages/api-key/api-key').then((m) => m.ApiKeyPage),
      },
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
    ],
  },
  { path: '**', redirectTo: 'overview' },
];
