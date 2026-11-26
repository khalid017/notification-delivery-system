import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { UserMenu } from './user-menu';

describe('UserMenu', () => {
  let fixture: ComponentFixture<UserMenu>;
  let element: HTMLElement;

  const trigger = () => element.querySelector<HTMLButtonElement>('button.trigger')!;
  const menu = () => element.querySelector('[role="menu"]');

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [UserMenu], providers: [provideRouter([])] });
    fixture = TestBed.createComponent(UserMenu);
    fixture.componentRef.setInput('tenantName', 'Acme Inc');
    element = fixture.nativeElement;
    document.body.appendChild(element); // so document listeners and focus behave like the real page
    fixture.detectChanges();
  });

  afterEach(() => element.remove());

  it('shows the tenant name and up to two initials', () => {
    expect(trigger().textContent).toContain('Acme Inc');
    expect(element.querySelector('.avatar')!.textContent!.trim()).toBe('AI');

    fixture.componentRef.setInput('tenantName', 'acme');
    fixture.detectChanges();
    expect(element.querySelector('.avatar')!.textContent!.trim()).toBe('A');
  });

  it('opens on click', () => {
    expect(menu()).toBeNull();

    trigger().click();
    fixture.detectChanges();

    expect(menu()).not.toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
  });

  it('closes on a click outside, but not on a click inside', () => {
    trigger().click();
    fixture.detectChanges();

    menu()!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(menu()).not.toBeNull();

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(menu()).toBeNull();
  });

  it('closes on Escape and returns focus to the button', () => {
    trigger().click();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('emits logout and closes when "Log out" is chosen', () => {
    let loggedOut = false;
    fixture.componentInstance.logout.subscribe(() => (loggedOut = true));

    trigger().click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('button[role="menuitem"]')!.click();
    fixture.detectChanges();

    expect(loggedOut).toBeTrue();
    expect(menu()).toBeNull();
  });
});
