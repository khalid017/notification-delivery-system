import { ChangeDetectionStrategy, Component, ElementRef, input, output, viewChild } from '@angular/core';

let nextId = 0;

/**
 * A yes/no question on the native <dialog>. showModal() gives a real modal for free: focus is trapped inside,
 * Escape closes it, the page behind is inert, and focus returns to the opener on close.
 */
@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm');
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  protected readonly titleId = `confirm-dialog-title-${nextId++}`;
  protected readonly messageId = `${this.titleId}-message`;

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  protected confirm(): void {
    this.dialog().nativeElement.close();
    this.confirmed.emit();
  }

  protected cancel(): void {
    this.dialog().nativeElement.close();
    this.cancelled.emit();
  }

  /** Escape fires the dialog's `cancel` event; the browser closes it, we only report it. */
  protected onEscape(): void {
    this.cancelled.emit();
  }
}
