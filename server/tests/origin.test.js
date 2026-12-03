import { describe, expect, it } from 'vitest';
import { isAllowedOrigin, isValidOrigin, parseOrigins } from '../src/utils/origin.js';

describe('parseOrigins', () => {
  it('splits, trims and drops trailing slashes and blanks', () => {
    expect(parseOrigins(' https://a.com/ , http://localhost:5173,, ')).toEqual([
      'https://a.com',
      'http://localhost:5173',
    ]);
  });
});

describe('isValidOrigin', () => {
  it.each(['https://orvo.app', 'http://localhost:5173', 'https://*.vercel.app'])(
    'accepts %s',
    (v) => expect(isValidOrigin(v)).toBe(true),
  );
  it.each(['orvo.app', 'https://a.com/path', '*', 'https://*', 'ftp://a.com', 'https://a b.com'])(
    'rejects %s',
    (v) => expect(isValidOrigin(v)).toBe(false),
  );
});

describe('isAllowedOrigin', () => {
  const allowed = ['https://orvo.app', 'https://*.vercel.app'];

  it('matches exact origins, ignoring case', () => {
    expect(isAllowedOrigin('https://orvo.app', allowed)).toBe(true);
    expect(isAllowedOrigin('https://ORVO.app', allowed)).toBe(true);
  });

  it('matches subdomains for a wildcard entry', () => {
    expect(isAllowedOrigin('https://orvo-git-main-me.vercel.app', allowed)).toBe(true);
  });

  it('does not let the wildcard match look-alike hosts or other schemes', () => {
    expect(isAllowedOrigin('https://vercel.app', allowed)).toBe(false);
    expect(isAllowedOrigin('https://evilvercel.app', allowed)).toBe(false);
    expect(isAllowedOrigin('https://vercel.app.evil.com', allowed)).toBe(false);
    expect(isAllowedOrigin('http://x.vercel.app', allowed)).toBe(false);
  });

  it('rejects other origins and a missing origin', () => {
    expect(isAllowedOrigin('https://evil.com', allowed)).toBe(false);
    expect(isAllowedOrigin('http://orvo.app', allowed)).toBe(false);
    expect(isAllowedOrigin(undefined, allowed)).toBe(false);
  });
});
