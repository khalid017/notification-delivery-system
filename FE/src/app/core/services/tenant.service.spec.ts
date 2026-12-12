import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TenantService } from './tenant.service';

describe('TenantService', () => {
  it('regenerates the key with a POST to /api/tenants/keys', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    let prefix = '';

    TestBed.inject(TenantService).regenerateKey().subscribe((response) => (prefix = response.apiKeyPrefix));
    const request = http.expectOne('/api/tenants/keys');
    expect(request.request.method).toBe('POST');
    request.flush({ apiKey: 'np_x', apiKeyPrefix: 'np_new' });

    expect(prefix).toBe('np_new');
    http.verify();
  });
});
