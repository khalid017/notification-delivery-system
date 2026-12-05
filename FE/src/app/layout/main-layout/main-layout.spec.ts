import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthService } from '../../core/auth/auth.service';
import { Tenant } from '../../core/models/auth.models';
import { MainLayout } from './main-layout';

@Component({ template: '' })
class EmptyPage {}

describe('MainLayout', () => {
  const stubAuth = {
    tenant: signal<Tenant | null>({
      id: 't1',
      name: 'Acme Inc',
      email: 'admin@acme.com',
      apiKeyPrefix: 'np_abc',
      createdAt: '',
    }),
    logout: jasmine.createSpy('logout'),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: stubAuth },
        provideRouter([
          {
            path: '',
            component: MainLayout,
            children: [
              { path: 'overview', component: EmptyPage },
              { path: 'notifications', component: EmptyPage },
              { path: 'notifications/:id', component: EmptyPage },
            ],
          },
        ]),
      ],
    });
  });

  it('keeps "Notifications" highlighted on a notification detail page', async () => {
    const harness = await RouterTestingHarness.create('/notifications/abc');
    const links = Array.from(
      harness.routeNativeElement!.ownerDocument.querySelectorAll<HTMLAnchorElement>('nav a'),
    );
    const link = (text: string) => links.find((a) => a.textContent!.trim() === text)!;

    expect(link('Notifications').classList).toContain('active');
    expect(link('Notifications').getAttribute('aria-current')).toBe('page');
    expect(link('Overview').classList).not.toContain('active');
  });

  it('shows the tenant from AuthService in the header', async () => {
    const harness = await RouterTestingHarness.create('/overview');
    const header = harness.routeNativeElement!.ownerDocument.querySelector('header')!;

    expect(header.textContent).toContain('Acme Inc');
  });
});
