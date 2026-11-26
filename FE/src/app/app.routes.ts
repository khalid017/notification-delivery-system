import { Routes } from '@angular/router';

// Every page is lazy-loaded: each becomes its own chunk, downloaded on first visit.
// F2.1 adds the guards: guestGuard on login/register, pendingKeyGuard on welcome, authGuard on the layout.
export const routes: Routes = [
  {
    path: 'login',
    title: 'Log in',
    loadComponent: () => import('./pages/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    title: 'Create account',
    loadComponent: () => import('./pages/auth/register/register').then((m) => m.Register),
  },
  {
    path: 'welcome',
    title: 'Your API key',
    loadComponent: () => import('./pages/auth/welcome/welcome').then((m) => m.Welcome),
  },
  {
    path: '',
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
