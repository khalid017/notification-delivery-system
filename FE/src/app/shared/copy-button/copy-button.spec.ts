import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';

import { CopyButton } from './copy-button';

describe('CopyButton', () => {
  let fixture: ComponentFixture<CopyButton>;
  let button: HTMLButtonElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(CopyButton);
    fixture.componentRef.setInput('text', 'np_secret');
    fixture.detectChanges();
    button = fixture.nativeElement.querySelector('button');
  });

  it('copies the text and shows "Copied" for 2 seconds', fakeAsync(() => {
    const writeText = spyOn(navigator.clipboard, 'writeText').and.resolveTo();

    button.click();
    flushMicrotasks();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith('np_secret');
    expect(button.textContent!.trim()).toBe('Copied');

    tick(2000);
    fixture.detectChanges();
    expect(button.textContent!.trim()).toBe('Copy');
  }));

  it('stays "Copy" when the clipboard is refused', fakeAsync(() => {
    spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('denied'));

    button.click();
    flushMicrotasks();
    fixture.detectChanges();

    expect(button.textContent!.trim()).toBe('Copy');
  }));
});
