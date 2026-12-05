/**
 * Reads the `exp` claim of a JWT, in milliseconds. Returns null for a malformed token or a missing `exp`.
 * Decode only: the browser can't verify the signature (the secret stays on the server). The API verifies
 * every request, and a rejected token comes back as a 401 that the interceptor handles.
 */
export function getTokenExpiry(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload: unknown = JSON.parse(atob(padded));
    const exp = (payload as { exp?: unknown } | null)?.exp;

    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** True when the token is malformed, has no `exp`, or `exp` is not in the future. */
export function isTokenExpired(token: string, now: number = Date.now()): boolean {
  const expiry = getTokenExpiry(token);
  return expiry === null || expiry <= now;
}
