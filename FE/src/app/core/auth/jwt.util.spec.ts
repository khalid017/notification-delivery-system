import { getTokenExpiry, isTokenExpired } from './jwt.util';
import { fakeJwt } from './testing/fake-jwt';

describe('jwt.util', () => {
  it('decodes exp into milliseconds', () => {
    const now = Date.now();
    const expiry = getTokenExpiry(fakeJwt(3600));

    expect(expiry).not.toBeNull();
    expect(expiry!).toBeGreaterThan(now + 3590_000);
    expect(expiry!).toBeLessThanOrEqual(now + 3601_000);
    expect(isTokenExpired(fakeJwt(3600))).toBeFalse();
  });

  it('treats a past exp as expired', () => {
    expect(isTokenExpired(fakeJwt(-60))).toBeTrue();
  });

  it('treats a malformed token as expired', () => {
    expect(getTokenExpiry('not-a-jwt')).toBeNull();
    expect(isTokenExpired('not-a-jwt')).toBeTrue();
    expect(isTokenExpired('a.%%%.c')).toBeTrue();
    expect(isTokenExpired(`a.${btoa('{"sub":"x"}')}.c`)).toBeTrue(); // no exp
  });
});
