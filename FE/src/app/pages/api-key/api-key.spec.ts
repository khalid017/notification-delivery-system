import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthService } from '../../core/auth/auth.service';
import { Tenant } from '../../core/models/auth.models';
import { ApiKeyPage } from './api-key';

describe('ApiKeyPage', () => {
  let fixture: ComponentFixture<ApiKeyPage>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let tenant: ReturnType<typeof signal<Tenant | null>>;

  const URL = '/api/tenants/keys';
  const masked = () => element.querySelector('.masked')?.textContent?.trim();
  const button = (label: string) =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.trim() === label)!;
  const dialog = () => element.querySelector('dialog')!;
  const confirmRegenerate = () => {
    button('Regenerate key').click();
    fixture.detectChanges();
    button('Regenerate').click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    tenant = signal<Tenant | null>({
      id: 't1',
      name: 'Acme Inc',
      email: 'admin@acme.com',
      apiKeyPrefix: 'np_abc12345',
      createdAt: '',
    });
    TestBed.configureTestingModule({
      imports: [ApiKeyPage],
      providers: [{ provide: AuthService, useValue: { tenant } }, provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ApiKeyPage);
    element = fixture.nativeElement;
    document.body.appendChild(element); // the native <dialog> needs a connected element
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    element.remove();
  });

  it('shows only the masked prefix, with no copy button on it', () => {
    expect(masked()).toBe('np_abc12345••••••••••••');
    expect(element.querySelector('.active-key app-copy-button')).toBeNull();
  });

  it('asks first, and Cancel sends nothing', () => {
    button('Regenerate key').click();
    fixture.detectChanges();
    expect(dialog().open).toBeTrue();
    expect(dialog().textContent).toContain('The current key will stop working immediately.');

    button('Cancel').click();
    fixture.detectChanges();
    expect(dialog().open).toBeFalse();
    http.expectNone(URL);
  });

  it('regenerates, shows the new key once, and Done shows the new prefix', () => {
    confirmRegenerate();
    const request = http.expectOne(URL);
    expect(request.request.method).toBe('POST');
    request.flush({ apiKey: 'np_NEWKEY99_rest-of-the-key', apiKeyPrefix: 'np_NEWKEY99' });
    fixture.detectChanges();

    expect(element.querySelector<HTMLInputElement>('#api-key')!.value).toBe('np_NEWKEY99_rest-of-the-key');
    expect(element.querySelector('.active-key')).toBeNull();
    const done = element.querySelector<HTMLButtonElement>('app-api-key-reveal button.action')!;
    expect(done.disabled).toBeTrue();
    expect(tenant()!.apiKeyPrefix).toBe('np_NEWKEY99'); // shared state updated at once

    element.querySelector<HTMLInputElement>('app-api-key-reveal input[type="checkbox"]')!.click();
    fixture.detectChanges();
    done.click();
    fixture.detectChanges();

    expect(element.querySelector('app-api-key-reveal')).toBeNull();
    expect(masked()).toBe('np_NEWKEY99••••••••••••');
  });

  it('shows an error and keeps the active key when regenerating fails', () => {
    confirmRegenerate();
    http.expectOne(URL).flush({ error: 'x' }, { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    expect(element.querySelector('app-banner.danger')!.textContent).toContain("Couldn't regenerate the key. Try again.");
    expect(masked()).toBe('np_abc12345••••••••••••');
  });

  it('shows a quick start using this origin and the X-API-Key header', () => {
    const snippet = element.querySelector('pre')!.textContent!;
    expect(snippet).toContain(`curl -X POST ${location.origin}/api/notifications`);
    expect(snippet).toContain('-H "X-API-Key: np_your_key"');
    expect(element.querySelector('.snippet app-copy-button')).not.toBeNull();
  });
});
