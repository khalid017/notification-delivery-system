import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Clock } from '../../core/clock.service';
import { TimeAgo } from './time-ago';

describe('TimeAgo', () => {
  it('shows the relative time, the exact UTC tooltip, and updates when the clock ticks', () => {
    const now = signal(Date.parse('2026-11-26T14:22:22Z'));
    TestBed.configureTestingModule({ providers: [{ provide: Clock, useValue: { now } }] });

    const fixture = TestBed.createComponent(TimeAgo);
    fixture.componentRef.setInput('value', '2026-11-26T14:22:10Z');
    fixture.detectChanges();
    const time: HTMLTimeElement = fixture.nativeElement.querySelector('time');

    expect(time.textContent!.trim()).toBe('12s ago');
    expect(time.title).toBe('Nov 26, 2026, 14:22:10 UTC');
    expect(time.getAttribute('datetime')).toBe('2026-11-26T14:22:10Z');

    now.set(Date.parse('2026-11-26T14:24:10Z')); // the shared clock moves on: no data reload needed
    fixture.detectChanges();
    expect(time.textContent!.trim()).toBe('2m ago');
  });
});
