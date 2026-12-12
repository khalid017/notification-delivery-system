import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConfirmDialog } from './confirm-dialog';

describe('ConfirmDialog', () => {
  let fixture: ComponentFixture<ConfirmDialog>;
  let dialog: HTMLDialogElement;
  let confirmed: number;
  let cancelled: number;

  const button = (label: string) =>
    Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent!.trim() === label)!;

  beforeEach(() => {
    fixture = TestBed.createComponent(ConfirmDialog);
    fixture.componentRef.setInput('title', 'Regenerate API key?');
    fixture.componentRef.setInput('message', 'The current key will stop working immediately.');
    fixture.componentRef.setInput('confirmLabel', 'Regenerate');
    document.body.appendChild(fixture.nativeElement); // showModal() needs a connected element
    fixture.detectChanges();
    dialog = fixture.nativeElement.querySelector('dialog');
    confirmed = 0;
    cancelled = 0;
    fixture.componentInstance.confirmed.subscribe(() => confirmed++);
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
  });

  afterEach(() => fixture.nativeElement.remove());

  it('opens as a modal labelled by its title and message', () => {
    expect(dialog.open).toBeFalse();

    fixture.componentInstance.open();

    expect(dialog.open).toBeTrue();
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)!.textContent).toBe('Regenerate API key?');
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)!.textContent).toContain('stop working');
  });

  it('confirms and closes', () => {
    fixture.componentInstance.open();
    button('Regenerate').click();

    expect(confirmed).toBe(1);
    expect(cancelled).toBe(0);
    expect(dialog.open).toBeFalse();
  });

  it('cancels and closes', () => {
    fixture.componentInstance.open();
    button('Cancel').click();

    expect(cancelled).toBe(1);
    expect(confirmed).toBe(0);
    expect(dialog.open).toBeFalse();
  });

  it('reports Escape (the dialog cancel event) as cancelled', () => {
    fixture.componentInstance.open();
    dialog.dispatchEvent(new Event('cancel'));

    expect(cancelled).toBe(1);
  });
});
