import { describe, expect, it } from 'vitest';
import {
  assertSafeUrl,
  extractFirstUrl,
  isBlockedHostname,
  isPrivateOrReservedIp,
  parseHttpUrl,
} from '../src/urlSafety.js';
import { AppError } from '../src/errors.js';

describe('parseHttpUrl', () => {
  it('accepts public http and https URLs', () => {
    expect(parseHttpUrl('https://example.com/video').hostname).toBe('example.com');
    expect(parseHttpUrl('http://example.com/watch?v=1').protocol).toBe('http:');
  });

  it('rejects empty, invalid, and non-http schemes', () => {
    expect(() => parseHttpUrl('')).toThrow(AppError);
    expect(() => parseHttpUrl('not a url')).toThrow(/valid http or https/i);
    expect(() => parseHttpUrl('ftp://example.com/video')).toThrow(/http and https/i);
    expect(() => parseHttpUrl('file:///etc/passwd')).toThrow(/http and https/i);
    expect(() => parseHttpUrl('javascript:alert(1)')).toThrow(/http and https/i);
  });

  it('rejects URLs with embedded credentials', () => {
    expect(() => parseHttpUrl('https://user:pass@example.com/video')).toThrow(/credentials/i);
  });
});

describe('private address detection', () => {
  it('flags loopback, RFC1918, link-local, and reserved ranges', () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.8')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.20')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.4.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('0.0.0.0')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('fc00::1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
  });

  it('allows public unicast addresses', () => {
    expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);
    expect(isPrivateOrReservedIp('8.8.8.8')).toBe(false);
    expect(isPrivateOrReservedIp('2001:4860:4860::8888')).toBe(false);
  });

  it('blocks localhost-style hostnames', () => {
    expect(isBlockedHostname('localhost')).toBe(true);
    expect(isBlockedHostname('app.localhost')).toBe(true);
    expect(isBlockedHostname('printer.local')).toBe(true);
    expect(isBlockedHostname('metadata.google.internal')).toBe(true);
    expect(isBlockedHostname('example.com')).toBe(false);
  });
});

describe('assertSafeUrl', () => {
  it('blocks literal private IPs without needing DNS', async () => {
    await expect(assertSafeUrl('http://127.0.0.1/video')).rejects.toMatchObject({ code: 'ssrf_blocked' });
    await expect(assertSafeUrl('http://192.168.0.10/secret')).rejects.toMatchObject({ code: 'ssrf_blocked' });
    await expect(assertSafeUrl('http://[::1]/')).rejects.toMatchObject({ code: 'ssrf_blocked' });
    await expect(assertSafeUrl('http://169.254.169.254/latest/meta-data')).rejects.toMatchObject({
      code: 'ssrf_blocked',
    });
  });

  it('blocks localhost hostnames', async () => {
    await expect(assertSafeUrl('http://localhost:8787/api/health')).rejects.toMatchObject({
      code: 'ssrf_blocked',
    });
  });

  it('accepts a public hostname that resolves publicly', async () => {
    const safe = await assertSafeUrl('https://one.one.one.one/');
    expect(safe.hostname).toBe('one.one.one.one');
    expect(safe.protocol).toBe('https:');
  });
});

describe('extractFirstUrl', () => {
  it('pulls the first http URL out of shared clipboard text', () => {
    expect(extractFirstUrl('Watch this https://example.com/v/123 now')).toBe('https://example.com/v/123');
    expect(extractFirstUrl('no link here')).toBeNull();
  });
});
