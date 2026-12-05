/** An unsigned JWT-shaped string for tests, with `exp` set `secondsFromNow` from now. */
export function fakeJwt(secondsFromNow: number): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + secondsFromNow;

  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: 'tenant-1', exp })}.signature`;
}
