/**
 * Which hosts and IP addresses count as "the public internet". Shared by
 * capture (friendly, early rejection in the browser and the server) and by the
 * enrichment fetcher's SSRF guard, which re-checks every resolved address at
 * connection time. Pure TypeScript: safe to import from client components.
 */

/** IPv4 ranges that are never fetched: private, loopback, link-local, CGNAT, multicast, reserved. */
export const BLOCKED_IPV4_CIDRS: readonly (readonly [string, number])[] = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT (also Alibaba Cloud metadata 100.100.100.200)
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, including cloud metadata 169.254.169.254
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments (Oracle Cloud metadata 192.0.0.192)
  ["192.0.2.0", 24], // documentation (TEST-NET-1)
  ["192.31.196.0", 24], // AS112
  ["192.52.193.0", 24], // AMT
  ["192.88.99.0", 24], // 6to4 relay anycast
  ["192.168.0.0", 16], // private
  ["192.175.48.0", 24], // AS112
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation (TEST-NET-2)
  ["203.0.113.0", 24], // documentation (TEST-NET-3)
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, including broadcast 255.255.255.255
];

/**
 * IPv6 is allow-listed: only global unicast (2000::/3) is fetched. That
 * excludes ::, ::1, IPv4-mapped (::ffff:0:0/96), NAT64 (64:ff9b::/96), discard,
 * unique local (fc00::/7, including AWS metadata fd00:ec2::254), link-local
 * (fe80::/10) and multicast (ff00::/8).
 */
export const ALLOWED_IPV6_CIDRS: readonly (readonly [string, number])[] = [["2000::", 3]];

/** Special-purpose blocks inside 2000::/3 that are blocked too. */
export const BLOCKED_IPV6_CIDRS: readonly (readonly [string, number])[] = [
  ["2001::", 23], // IETF protocol assignments, including Teredo (2001::/32), which embeds IPv4
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4, which embeds an IPv4 address
  ["2620:4f:8000::", 48], // AS112
  ["3fff::", 20], // documentation (RFC 9637)
];

/** Hostnames (and their subdomains) that only exist on private networks. */
const BLOCKED_HOST_SUFFIXES = [
  "localhost",
  "localdomain",
  "local",
  "internal",
  "intranet",
  "lan",
  "home",
  "corp",
  "home.arpa",
  "invalid",
  "onion",
] as const;

/** Cloud metadata service names that resolve inside some VPCs. */
const BLOCKED_HOSTNAMES = new Set(["metadata", "instance-data", "metadata.google.internal"]);

/**
 * True for names that can never be a public website: localhost, single-label
 * names, private-use suffixes such as .local or .internal, and metadata hosts.
 * Expects a lowercase hostname without brackets or a trailing dot.
 */
export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host || BLOCKED_HOSTNAMES.has(host)) return true;
  if (!host.includes(".") && !host.includes(":")) return true;
  return BLOCKED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

/** Parses a strict dotted-decimal IPv4 address into a 32-bit unsigned number. */
export function parseIPv4(address: string): number | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255 || (part.length > 1 && part.startsWith("0"))) return null;
    value = value * 256 + octet;
  }
  return value;
}

function inIPv4Cidr(value: number, [base, bits]: readonly [string, number]): boolean {
  const start = parseIPv4(base);
  if (start === null) return false;
  const size = 2 ** (32 - bits);
  return value >= start && value < start + size;
}

/** True when a dotted-decimal IPv4 address is outside every blocked range. */
export function isPublicIPv4(address: string): boolean {
  const value = parseIPv4(address);
  if (value === null) return false;
  return !BLOCKED_IPV4_CIDRS.some((cidr) => inIPv4Cidr(value, cidr));
}
