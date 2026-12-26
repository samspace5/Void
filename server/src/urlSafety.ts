import dns from 'node:dns/promises';
import net from 'node:net';
import { AppError } from './errors.js';

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.google.com',
  'metadata',
]);

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home', '.corp'];

export interface SafeUrl {
  href: string;
  hostname: string;
  protocol: 'http:' | 'https:';
}

export function parseHttpUrl(input: string): URL {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new AppError('Paste a video link to continue.', 400, 'missing_url');
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new AppError('Enter a valid http or https video link.', 400, 'invalid_url');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AppError('Only http and https links are supported.', 400, 'invalid_protocol');
  }

  if (url.username || url.password) {
    throw new AppError('Links with embedded credentials are not allowed.', 400, 'credentials_forbidden');
  }

  if (!url.hostname) {
    throw new AppError('Enter a valid http or https video link.', 400, 'invalid_url');
  }

  return url;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.replace(/\.$/, '').toLowerCase();
  if (BLOCKED_HOSTS.has(host)) return true;
  return BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

function inCidr(ip: string, cidr: string): boolean {
  const [range, bitsRaw] = cidr.split('/');
  const bits = Number(bitsRaw);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(range) & mask);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();

  if (net.isIPv4(normalized)) {
    return (
      inCidr(normalized, '0.0.0.0/8') ||
      inCidr(normalized, '10.0.0.0/8') ||
      inCidr(normalized, '100.64.0.0/10') ||
      inCidr(normalized, '127.0.0.0/8') ||
      inCidr(normalized, '169.254.0.0/16') ||
      inCidr(normalized, '172.16.0.0/12') ||
      inCidr(normalized, '192.0.0.0/24') ||
      inCidr(normalized, '192.0.2.0/24') ||
      inCidr(normalized, '192.168.0.0/16') ||
      inCidr(normalized, '224.0.0.0/4') ||
      inCidr(normalized, '240.0.0.0/4')
    );
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fe80:') || normalized.startsWith('fe80::')) return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('ff')) return true;

    const mapped = normalized.match(/^:ffff:(\d+\.\d+\.\d+\.\d+)$/i) || normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped) return isPrivateOrReservedIp(mapped[1]);

    const hexMapped = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexMapped) {
      const hi = Number.parseInt(hexMapped[1], 16);
      const lo = Number.parseInt(hexMapped[2], 16);
      const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
      return isPrivateOrReservedIp(ipv4);
    }

    return false;
  }

  return true;
}

export async function resolveHostIps(hostname: string): Promise<string[]> {
  if (net.isIP(hostname)) return [hostname];

  try {
    const results = await dns.lookup(hostname, { all: true, verbatim: true });
    return results.map((entry) => entry.address);
  } catch {
    throw new AppError('Void could not resolve this link. Check the URL and try again.', 400, 'dns_failed');
  }
}

export async function assertSafeUrl(input: string): Promise<SafeUrl> {
  const url = parseHttpUrl(input);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');

  if (isBlockedHostname(hostname)) {
    throw new AppError('This link points to a blocked address.', 400, 'ssrf_blocked');
  }

  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new AppError('This link points to a blocked address.', 400, 'ssrf_blocked');
  }

  const addresses = await resolveHostIps(hostname);
  if (addresses.length === 0) {
    throw new AppError('Void could not resolve this link. Check the URL and try again.', 400, 'dns_failed');
  }

  for (const address of addresses) {
    if (isPrivateOrReservedIp(address)) {
      throw new AppError('This link points to a blocked address.', 400, 'ssrf_blocked');
    }
  }

  return {
    href: url.href,
    hostname,
    protocol: url.protocol as 'http:' | 'https:',
  };
}

export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  return match[0].replace(/[),.;!?]+$/, '');
}
