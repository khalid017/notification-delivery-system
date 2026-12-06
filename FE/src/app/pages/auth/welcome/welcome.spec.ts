import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { Welcome } from './welcome';

describe('Welcome', () => {
  it('shows the pending key, and Continue forgets it and goes to /overview', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    const auth = TestBed.inject(AuthService);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    auth.pendingApiKey.set('np_new-key');

    const fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector<HTMLInputElement>('#api-key')!.value).toBe('np_new-key');

    element.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('button.action')!.click();

    expect(auth.pendingApiKey()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/overview']);
  });
});
