import { BlockList, isIP } from "node:net";

import { ALLOWED_IPV6_CIDRS, BLOCKED_IPV4_CIDRS, BLOCKED_IPV6_CIDRS } from "@/lib/net/addresses";

const blocked = new BlockList();
for (const [base, bits] of BLOCKED_IPV4_CIDRS) blocked.addSubnet(base, bits, "ipv4");
for (const [base, bits] of BLOCKED_IPV6_CIDRS) blocked.addSubnet(base, bits, "ipv6");

const allowedV6 = new BlockList();
for (const [base, bits] of ALLOWED_IPV6_CIDRS) allowedV6.addSubnet(base, bits, "ipv6");

/**
 * True only for addresses on the public internet. IPv4 must be outside every
 * blocked range; IPv6 must be global unicast (2000::/3) and outside the
 * special-purpose blocks. IPv4-mapped, IPv4-compatible, NAT64 and zone-scoped
 * IPv6 addresses are never public.
 */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6) {
    if (address.includes("%")) return false;
    return allowedV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
  }
  return false;
}
