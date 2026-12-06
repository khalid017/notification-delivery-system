import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';

const COPIED_FOR_MS = 2000;

/** Copies `text` to the clipboard and reads "Copied" for 2 seconds. */
@Component({
  selector: 'app-copy-button',
  template: `
    <button type="button" class="btn btn-secondary" (click)="copy()">
      {{ copied() ? 'Copied' : 'Copy' }}
    </button>
  `,
  // Stretches to the height of its row (e.g. next to a 40px input).
  styles: `
    :host { display: inline-flex; }
    .btn { height: auto; min-height: 36px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CopyButton {
  readonly text = input.required<string>();

  protected readonly copied = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected async copy(): Promise<void> {
    try {
      // Needs a secure context (https or localhost); the user can still select the text if it's refused.
      await navigator.clipboard.writeText(this.text());
    } catch {
      return;
    }

    this.copied.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.copied.set(false), COPIED_FOR_MS);
  }
}
