import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { MainLayout } from './main-layout';

@Component({ template: '' })
class EmptyPage {}

describe('MainLayout', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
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
});
