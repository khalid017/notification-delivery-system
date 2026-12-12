import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { RegenerateResponse } from '../models/auth.models';

/** Tenant account endpoints (BE-02 section 5.3). */
@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly http = inject(HttpClient);

  /** Replaces the API key. The old key stops working immediately; the new one is returned only here. */
  regenerateKey(): Observable<RegenerateResponse> {
    return this.http.post<RegenerateResponse>('/api/tenants/keys', null);
  }
}
