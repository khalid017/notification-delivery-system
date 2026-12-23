import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

import { AuthResponse, RegisterResponse, RegistrationStatus, Tenant } from '../models/auth.models';
import { isTokenExpired } from './jwt.util';

const TOKEN_KEY = 'np_token';

/** The session: the JWT (kept in localStorage), the current tenant, and a just-issued API key. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly token = signal<string | null>(readStoredToken());
  readonly tenant = signal<Tenant | null>(null);
  /** The API key returned by register, kept only until the Welcome page has shown it. */
  readonly pendingApiKey = signal<string | null>(null);

  /** A method, not a computed: the answer changes with the clock even when the token doesn't. */
  isLoggedIn(): boolean {
    const token = this.token();
    return token !== null && !isTokenExpired(token);
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>('/api/auth/login', { email, password })
      .pipe(tap((response) => this.startSession(response)));
  }

  /** Whether public sign-up is open (GET /api/auth/registration). Closed in production; the admin creates accounts. */
  registrationStatus(): Observable<RegistrationStatus> {
    return this.http.get<RegistrationStatus>('/api/auth/registration');
  }

  register(name: string, email: string, password: string): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>('/api/auth/register', { name, email, password }).pipe(
      tap((response) => {
        this.startSession(response);
        this.pendingApiKey.set(response.apiKey);
      }),
    );
  }

  /** Refills the tenant after a page refresh (only the token survives a reload). */
  loadTenant(): Observable<Tenant> {
    return this.http.get<Tenant>('/api/auth/me').pipe(tap((tenant) => this.tenant.set(tenant)));
  }

  clearSession(): void {
    this.setToken(null);
    this.tenant.set(null);
    this.pendingApiKey.set(null);
  }

  logout(): void {
    this.clearSession();
    void this.router.navigate(['/login']);
  }

  /** The token was rejected or ran out: back to login with the "session expired" banner. */
  expireSession(): void {
    this.clearSession();
    void this.router.navigate(['/login'], { queryParams: { expired: 1 } });
  }

  private startSession(response: AuthResponse): void {
    this.setToken(response.token);
    this.tenant.set(response.tenant);
  }

  private setToken(token: string | null): void {
    this.token.set(token);
    try {
      if (token === null) {
        localStorage.removeItem(TOKEN_KEY);
      } else {
        localStorage.setItem(TOKEN_KEY, token);
      }
    } catch {
      // Storage can be unavailable (private mode, blocked). The session then lasts until a reload.
    }
  }
}

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
