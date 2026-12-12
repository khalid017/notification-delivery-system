import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { NotificationItem } from '../../core/models/notification.models';
import { NotificationTable } from './notification-table';

describe('NotificationTable', () => {
  let fixture: ComponentFixture<NotificationTable>;
  let element: HTMLElement;

  const item: NotificationItem = {
    id: 'n1',
    to: 'user@example.com',
    subject: 'Your order has shipped',
    status: 'failed',
    attempts: 3,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(NotificationTable);
    element = fixture.nativeElement;
  });

  it('renders skeleton rows while loading', () => {
    fixture.componentRef.setInput('items', null);
    fixture.componentRef.setInput('skeletonRows', 3);
    fixture.detectChanges();

    expect(element.querySelectorAll('tbody tr[aria-hidden="true"]').length).toBe(3);
  });

  it('renders a row per notification with a link for keyboard users', () => {
    fixture.componentRef.setInput('items', [item]);
    fixture.detectChanges();

    const cells = Array.from(element.querySelectorAll('tbody td')).map((c) => c.textContent!.trim());
    expect(cells.slice(0, 4)).toEqual(['user@example.com', 'Your order has shipped', 'Failed', '3']);
    expect(element.querySelector('tbody a')!.getAttribute('href')).toBe('/notifications/n1');
  });

  it('opens the detail page when the row is clicked', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.componentRef.setInput('items', [item]);
    fixture.detectChanges();

    element.querySelector<HTMLElement>('tbody td.subject')!.click();

    expect(navigate).toHaveBeenCalledWith(['/notifications', 'n1']);
  });
});
