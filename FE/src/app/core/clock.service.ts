import { Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, timer } from 'rxjs';

/**
 * One shared "now" for the whole app, ticking every 30 seconds. Every relative time reads it, so
 * "12s ago" becomes "1m ago" on its own, without reloading any data and without a timer per component.
 */
@Injectable({ providedIn: 'root' })
export class Clock {
  readonly now = toSignal(timer(0, 30_000).pipe(map(() => Date.now())), { initialValue: Date.now() });
}
