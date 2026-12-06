import { TestBed } from '@angular/core/testing';

import { NotificationStatus } from '../../core/models/notification.models';
import { StatCard } from './stat-card';

describe('StatCard', () => {
  const statuses: NotificationStatus[] = ['queued', 'processing', 'delivered', 'failed'];

  for (const status of statuses) {
    it(`shows the label, a ${status} dot and the formatted number`, () => {
      const fixture = TestBed.createComponent(StatCard);
      fixture.componentRef.setInput('label', 'Delivered');
      fixture.componentRef.setInput('value', 12_480);
      fixture.componentRef.setInput('status', status);
      fixture.detectChanges();
      const element: HTMLElement = fixture.nativeElement;

      expect(element.querySelector('.label')!.textContent!.trim()).toBe('Delivered');
      expect(element.querySelector('.dot')!.classList).toContain(`dot-${status}`);
      expect(element.querySelector('.value')!.textContent!.trim()).toBe('12,480');
      expect(element.classList).toContain('card');
    });
  }
});
