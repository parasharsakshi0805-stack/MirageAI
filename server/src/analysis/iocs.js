const URL_REGEX = /\bhttps?:\/\/[^\s'"`<>)]+/gi;
const IPV4_REGEX = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const DOMAIN_REGEX = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}\b/gi;

const IGNORED_FILE_EXTENSIONS = new Set([
  'sh',
  'txt',
  'log',
  'html',
  'htm',
  'gz',
  'sql',
  'tar',
  'zip',
  'py',
  'js',
  'mjs',
  'ts',
  'json',
  'yml',
  'yaml',
  'conf',
  'cfg',
  'ini',
  'bak',
  'bin',
  'elf',
  'so',
  'pid',
  'lock',
  'tmp',
  'db',
  'out',
  'err',
  'md',
  'csv',
  'key',
  'pem',
  'pub',
  'service',
  'socket',
  'local',
  'localhost',
  'internal',
]);

export function isPrivateOrReservedIpv4(ip) {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function isValidPublicDomain(domain) {
  const lower = domain.toLowerCase();
  if (lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local')) {
    return false;
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(lower)) {
    return false;
  }
  const tld = lower.split('.').pop();
  if (!tld || IGNORED_FILE_EXTENSIONS.has(tld)) {
    return false;
  }
  return true;
}

export function extractIocs(command) {
  if (!command || typeof command !== 'string') return [];

  const found = [];
  const seen = new Set();

  const add = (type, value) => {
    const key = `${type}:${value}`;
    if (!seen.has(key)) {
      seen.add(key);
      found.push({ type, value });
    }
  };

  // URLs
  const urls = command.match(URL_REGEX) || [];
  for (const rawUrl of urls) {
    const cleaned = rawUrl.replace(/[.,;]+$/, '');
    try {
      const parsed = new URL(cleaned);
      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
        continue;
      }
      if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) && isPrivateOrReservedIpv4(host)) {
        continue;
      }
      add('url', cleaned);
    } catch {
      // ignore malformed URL
    }
  }

  // Public IPv4 addresses
  const ips = command.match(IPV4_REGEX) || [];
  for (const ip of ips) {
    if (!isPrivateOrReservedIpv4(ip)) {
      add('ipv4', ip);
    }
  }

  // Public domains
  const domains = command.match(DOMAIN_REGEX) || [];
  for (const dom of domains) {
    const lower = dom.toLowerCase();
    if (isValidPublicDomain(lower)) {
      add('domain', lower);
    }
  }

  return found;
}
