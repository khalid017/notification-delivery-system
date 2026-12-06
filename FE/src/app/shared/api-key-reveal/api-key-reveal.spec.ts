import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApiKeyReveal } from './api-key-reveal';

describe('ApiKeyReveal', () => {
  let fixture: ComponentFixture<ApiKeyReveal>;
  let element: HTMLElement;

  const action = () => element.querySelector<HTMLButtonElement>('button.action')!;
  const checkbox = () => element.querySelector<HTMLInputElement>('input[type="checkbox"]')!;

  beforeEach(() => {
    fixture = TestBed.createComponent(ApiKeyReveal);
    fixture.componentRef.setInput('apiKey', 'np_test-key-123');
    fixture.componentRef.setInput('actionLabel', 'Continue to dashboard');
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('shows the key and the warning', () => {
    expect(element.querySelector<HTMLInputElement>('#api-key')!.value).toBe('np_test-key-123');
    expect(element.textContent).toContain("Copy this key now. It won't be shown again.");
  });

  it('keeps the action disabled until "I\'ve saved my key" is ticked', () => {
    let done = false;
    fixture.componentInstance.done.subscribe(() => (done = true));

    expect(action().disabled).toBeTrue();
    expect(action().textContent!.trim()).toBe('Continue to dashboard');

    checkbox().click();
    fixture.detectChanges();
    expect(action().disabled).toBeFalse();

    action().click();
    expect(done).toBeTrue();
  });

  it('disables the action again when the box is unticked', () => {
    checkbox().click();
    fixture.detectChanges();
    checkbox().click();
    fixture.detectChanges();

    expect(action().disabled).toBeTrue();
  });
});
