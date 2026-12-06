// Which IP addresses the source function may connect to (SRC-3).
// docs/architecture/sources.md, "Who and what can be fetched"
import { BlockList, isIP } from "node:net";

// Every range that isn't a public unicast address: private, loopback,
// link-local, shared, documentation, benchmarking, multicast and reserved,
// after the IANA special-purpose registries.
const BLOCKED_V4: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

const BLOCKED_V6: Array<[string, number]> = [
  // Unspecified, loopback and the deprecated IPv4-compatible addresses (::a.b.c.d).
  ["::", 96],
  // IPv4-translated addresses (::ffff:0:a.b.c.d). IPv4-mapped (::ffff:a.b.c.d)
  // and NAT64 (64:ff9b::a.b.c.d) addresses are checked as their IPv4 address.
  ["::ffff:0:0:0", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
  ["5f00::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
];

const blocked = new BlockList();
for (const [address, prefix] of BLOCKED_V4) blocked.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of BLOCKED_V6) blocked.addSubnet(address, prefix, "ipv6");

/** The IPv4 address inside an IPv4-mapped (::ffff:a.b.c.d) or NAT64 (64:ff9b::a.b.c.d) address. */
function embeddedIPv4(address: string): string | undefined {
  const lower = address.toLowerCase();
  for (const prefix of ["::ffff:", "64:ff9b::"]) {
    if (!lower.startsWith(prefix)) continue;
    const rest = lower.slice(prefix.length);
    if (isIP(rest) === 4) return rest;
    // The same address written in hex: ::ffff:7f00:1
    const parts = rest.split(":");
    if (parts.length === 2 && parts.every((part) => /^[0-9a-f]{1,4}$/.test(part))) {
      const [high, low] = parts.map((part) => Number.parseInt(part, 16)) as [number, number];
      return [high >> 8, high & 255, low >> 8, low & 255].join(".");
    }
  }
  return;
}

/** Whether an IP address is a public unicast address the function may connect to (SRC-3). */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6) {
    const v4 = embeddedIPv4(address);
    if (v4) return isPublicAddress(v4);
    return !blocked.check(address, "ipv6");
  }
  return false;
}
