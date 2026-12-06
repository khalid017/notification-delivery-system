import { TestBed } from '@angular/core/testing';

import { NotificationStatus } from '../../core/models/notification.models';
import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  const cases: [NotificationStatus, string][] = [
    ['queued', 'Queued'],
    ['processing', 'Processing'],
    ['delivered', 'Delivered'],
    ['failed', 'Failed'],
  ];

  for (const [status, label] of cases) {
    it(`renders "${label}" with the ${status} style`, () => {
      const fixture = TestBed.createComponent(StatusBadge);
      fixture.componentRef.setInput('status', status);
      fixture.detectChanges();

      const badge: HTMLElement = fixture.nativeElement.querySelector('.badge');
      expect(badge.textContent!.trim()).toBe(label);
      expect(badge.classList).toContain(`badge-${status}`);
      expect(badge.classList).not.toContain('large');
    });
  }

  it('has a large size for the detail page', () => {
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('status', 'failed');
    fixture.componentRef.setInput('size', 'large');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.badge').classList).toContain('large');
  });
});
