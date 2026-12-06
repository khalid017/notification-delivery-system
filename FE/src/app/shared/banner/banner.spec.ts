import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Banner } from './banner';

describe('Banner', () => {
  let fixture: ComponentFixture<Banner>;
  let element: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(Banner);
    element = fixture.nativeElement;
  });

  it('uses the kind as its class and announces warnings and errors as alerts', () => {
    fixture.detectChanges();
    expect(element.classList).toContain('success');
    expect(element.getAttribute('role')).toBe('status');

    fixture.componentRef.setInput('kind', 'danger');
    fixture.detectChanges();
    expect(element.classList).toContain('danger');
    expect(element.getAttribute('role')).toBe('alert');
  });

  it('shows a dismiss button only when dismissible, and emits when clicked', () => {
    fixture.detectChanges();
    expect(element.querySelector('.dismiss')).toBeNull();

    let dismissed = false;
    fixture.componentInstance.dismissed.subscribe(() => (dismissed = true));
    fixture.componentRef.setInput('dismissible', true);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.dismiss')!.click();

    expect(dismissed).toBeTrue();
  });
});
