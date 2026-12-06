import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Pager } from './pager';

describe('Pager', () => {
  let fixture: ComponentFixture<Pager>;
  let element: HTMLElement;

  const render = (page: number, pageSize: number, total: number) => {
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('pageSize', pageSize);
    fixture.componentRef.setInput('total', total);
    fixture.detectChanges();
  };
  const text = () => element.querySelector('.range')!.textContent!.trim();
  const button = (label: string) =>
    Array.from(element.querySelectorAll('button')).find((b) => b.textContent!.trim() === label)!;

  beforeEach(() => {
    fixture = TestBed.createComponent(Pager);
    element = fixture.nativeElement;
  });

  it('reads "1–10 of 248" on page 1 with Previous disabled', () => {
    render(1, 10, 248);

    expect(text()).toBe('1–10 of 248');
    expect(button('Previous').disabled).toBeTrue();
    expect(button('Next').disabled).toBeFalse();
  });

  it('shows the partial last page with Next disabled', () => {
    render(25, 10, 248);

    expect(text()).toBe('241–248 of 248');
    expect(button('Previous').disabled).toBeFalse();
    expect(button('Next').disabled).toBeTrue();
  });

  it('disables both buttons when everything fits on one page or there is nothing', () => {
    render(1, 10, 7);
    expect(text()).toBe('1–7 of 7');
    expect(button('Previous').disabled).toBeTrue();
    expect(button('Next').disabled).toBeTrue();

    render(1, 10, 0);
    expect(text()).toBe('0 of 0');
    expect(button('Next').disabled).toBeTrue();
  });

  it('emits the next and previous page numbers', () => {
    const emitted: number[] = [];
    fixture.componentInstance.pageChange.subscribe((page) => emitted.push(page));
    render(3, 10, 248);

    button('Next').click();
    button('Previous').click();

    expect(emitted).toEqual([4, 2]);
  });
});
