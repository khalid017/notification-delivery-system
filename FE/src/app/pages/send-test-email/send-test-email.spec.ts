import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SendTestEmail } from './send-test-email';

describe('SendTestEmail', () => {
  let fixture: ComponentFixture<SendTestEmail>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const URL = '/api/dashboard/test-email';
  const field = (id: string) => element.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
  const errorText = (id: string) => element.querySelector(`#${id}-error`)?.textContent?.trim();
  const button = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const type = (id: string, value: string) => {
    field(id).value = value;
    field(id).dispatchEvent(new Event('input'));
  };
  const submit = () => {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  const fillAndSubmit = () => {
    type('to', ' someone@example.com ');
    type('subject', 'Hello');
    type('body', 'Line one\nLine two');
    submit();
  };
  const fail = (status: number, body: object) => {
    http.expectOne(URL).flush(body, { status, statusText: 'Error' });
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SendTestEmail],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SendTestEmail);
    element = fixture.nativeElement;
    document.body.appendChild(element); // so focus() can be checked
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    element.remove();
  });

  it('shows field errors and sends nothing when invalid', () => {
    submit();
    expect(errorText('to')).toBe('Enter a recipient email.');
    expect(errorText('subject')).toBe('Enter a subject.');
    expect(errorText('body')).toBe('Enter a message.');

    type('to', 'not-an-email');
    fixture.detectChanges();
    expect(errorText('to')).toBe('Enter a valid email address.');
    http.expectNone(URL);
  });

  it('sends, shows the banner with a link to Notifications, clears the form and focuses To', () => {
    fillAndSubmit();

    const request = http.expectOne(URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ to: 'someone@example.com', subject: 'Hello', body: 'Line one\nLine two' });
    request.flush({ id: 'n1', status: 'queued' });
    fixture.detectChanges();

    const banner = element.querySelector('app-banner.success')!;
    expect(banner.textContent).toContain('Queued. View it in');
    expect(banner.querySelector('a')!.getAttribute('href')).toBe('/notifications');
    expect(field('to').value).toBe('');
    expect(field('subject').value).toBe('');
    expect(field('body').value).toBe('');
    expect(element.querySelector('.field-error')).toBeNull(); // reset = untouched, so no red errors
    expect(document.activeElement).toBe(field('to'));
  });

  it('puts 400 field errors under the matching field and keeps the values', () => {
    fillAndSubmit();
    fail(400, { error: 'Validation failed', fields: { subject: ['The Subject field is required.'] } });

    expect(errorText('subject')).toBe('The Subject field is required.');
    // (type="email" inputs trim spaces in their displayed value, so check the other fields.)
    expect(field('subject').value).toBe('Hello');
    expect(field('body').value).toBe('Line one\nLine two');
    expect(element.querySelector('app-banner.danger')).toBeNull();
  });

  it('shows the queue message on 503', () => {
    fillAndSubmit();
    fail(503, { error: 'Could not queue the notification. Try again later.' });

    expect(element.querySelector('app-banner.danger')!.textContent).toContain("Couldn't queue the email. Try again.");
    expect(field('subject').value).toBe('Hello');
  });

  it('shows the API message on 429 (send limit reached) and keeps the values', () => {
    fillAndSubmit();
    fail(429, { error: 'Sending limit reached: 10 emails per minute. Try again later.' });

    expect(element.querySelector('app-banner.danger')!.textContent).toContain(
      'Sending limit reached: 10 emails per minute. Try again later.',
    );
    expect(field('subject').value).toBe('Hello');
  });

  it('shows the generic message on other errors', () => {
    fillAndSubmit();
    fail(500, { error: 'Something went wrong' });

    expect(element.querySelector('app-banner.danger')!.textContent).toContain("Couldn't reach the server. Try again.");
  });

  it('reads "Sending…" and is disabled while waiting', () => {
    fillAndSubmit();
    expect(button().textContent!.trim()).toBe('Sending…');
    expect(button().disabled).toBeTrue();

    http.expectOne(URL).flush({ id: 'n1', status: 'queued' });
    fixture.detectChanges();
    expect(button().textContent!.trim()).toBe('Send');
  });

  it('hides the success banner when dismissed', () => {
    fillAndSubmit();
    http.expectOne(URL).flush({ id: 'n1', status: 'queued' });
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('app-banner.success .dismiss')!.click();
    fixture.detectChanges();
    expect(element.querySelector('app-banner.success')).toBeNull();
  });
});
