import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { fakeJwt } from '../../../core/auth/testing/fake-jwt';
import { Register } from './register';

describe('Register', () => {
  let fixture: ComponentFixture<Register>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  const input = (id: string) => element.querySelector<HTMLInputElement>(`#${id}`)!;
  const errorText = (id: string) => element.querySelector(`#${id}-error`)?.textContent?.trim();
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
  };
  const submit = () => {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  const fillAndSubmit = () => {
    type('name', ' Acme Corp ');
    type('email', 'admin@acme.com');
    type('password', 'correct-horse');
    submit();
  };

  beforeEach(() => {
    localStorage.removeItem('np_token');
    TestBed.configureTestingModule({
      imports: [Register],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(Register);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  /** Answers the sign-up check the page makes on load. Most tests run with sign-up open. */
  const answerStatus = (enabled: boolean) => {
    http.expectOne('/api/auth/registration').flush({ enabled });
    fixture.detectChanges();
  };

  afterEach(() => {
    http.verify();
    localStorage.removeItem('np_token');
  });

  describe('sign-up status', () => {
    it('shows a loading state until the status arrives', () => {
      expect(element.querySelector('.loading')).not.toBeNull();
      expect(element.querySelector('form')).toBeNull();
      answerStatus(true);
    });

    it('shows the closed message, and no form, when sign-up is closed', () => {
      answerStatus(false);

      expect(element.querySelector('h1')!.textContent).toContain('Sign-up is closed');
      expect(element.textContent).toContain('Contact the administrator to create an account.');
      expect(element.querySelector('form')).toBeNull();
      expect(element.querySelector('a[href="/login"]')).not.toBeNull();
    });

    it('shows the form when the status check fails (a closed API still answers 403)', () => {
      http.expectOne('/api/auth/registration').flush(null, { status: 500, statusText: 'Error' });
      fixture.detectChanges();

      expect(element.querySelector('form')).not.toBeNull();
    });

    it('switches to the closed message on a 403 from register', () => {
      answerStatus(true);
      fillAndSubmit();
      http.expectOne('/api/auth/register').flush(
        { error: 'Registration is closed. Contact the administrator to create an account.' },
        { status: 403, statusText: 'Forbidden' },
      );
      fixture.detectChanges();

      expect(element.querySelector('h1')!.textContent).toContain('Sign-up is closed');
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('when sign-up is open', () => {
    beforeEach(() => answerStatus(true));

    it('shows field errors and sends nothing when the form is invalid', () => {
      type('email', 'not-an-email');
      type('password', 'short');
      submit();

      expect(errorText('name')).toBe('Enter your business name.');
      expect(errorText('email')).toBe('Enter a valid email address.');
      expect(errorText('password')).toBe('Use at least 8 characters.');
      http.expectNone('/api/auth/register');
    });

    it('registers, keeps the API key for the welcome page and goes there', () => {
      fillAndSubmit();

      const request = http.expectOne('/api/auth/register');
      expect(request.request.body).toEqual({ name: 'Acme Corp', email: 'admin@acme.com', password: 'correct-horse' });
      request.flush({
        token: fakeJwt(3600),
        expiresAt: '',
        tenant: { id: 't1', name: 'Acme Corp', email: 'admin@acme.com', apiKeyPrefix: 'np_abc', createdAt: '' },
        apiKey: 'np_new-key',
      });

      expect(TestBed.inject(AuthService).pendingApiKey()).toBe('np_new-key');
      expect(navigate).toHaveBeenCalledWith(['/welcome']);
    });

    it('shows a 409 under the email field', () => {
      fillAndSubmit();
      http.expectOne('/api/auth/register').flush(
        { error: 'An account with this email already exists.' },
        { status: 409, statusText: 'Conflict' },
      );
      fixture.detectChanges();

      expect(errorText('email')).toBe('An account with this email already exists.');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('maps 400 field errors onto the matching fields', () => {
      fillAndSubmit();
      http.expectOne('/api/auth/register').flush(
        { error: 'Validation failed', fields: { name: ['The Name field is required.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
      fixture.detectChanges();

      expect(errorText('name')).toBe('The Name field is required.');
      expect(element.querySelector('app-banner.danger')).toBeNull();
    });

    it('shows the generic error box when the server fails', () => {
      fillAndSubmit();
      http.expectOne('/api/auth/register').flush({ error: 'Something went wrong' }, { status: 500, statusText: 'Error' });
      fixture.detectChanges();

      expect(element.querySelector('app-banner.danger')!.textContent).toContain("Couldn't reach the server. Try again.");
    });

    it('shows and hides the password with the eye button', () => {
      const eye = element.querySelector<HTMLButtonElement>('button.eye')!;
      expect(input('password').type).toBe('password');

      eye.click();
      fixture.detectChanges();
      expect(input('password').type).toBe('text');
      expect(eye.getAttribute('aria-label')).toBe('Hide password');
      expect(eye.getAttribute('aria-pressed')).toBe('true');
    });
  });
});
