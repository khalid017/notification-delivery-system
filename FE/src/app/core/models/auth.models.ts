/** Mirrors BE-02 section 5.1. */
export interface Tenant {
  id: string;
  name: string;
  email: string;
  apiKeyPrefix: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  expiresAt: string;
  tenant: Tenant;
}

/** Register response. `apiKey` is shown once and never again. */
export interface RegisterResponse extends AuthResponse {
  apiKey: string;
}

/** GET /api/auth/registration. */
export interface RegistrationStatus {
  enabled: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface RegenerateResponse {
  apiKey: string;
  apiKeyPrefix: string;
}
