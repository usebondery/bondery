/**
 * The addresses that server code must not reach through a URL that someone else supplied.
 *
 * This is the only such list. The agents in `guarded-agents.ts` apply it to the address each
 * socket connects to.
 */
import { BlockList } from "node:net";

/** IANA special-purpose IPv4 ranges that are not public hosts. */
const REFUSED_IPV4_SUBNETS: ReadonlyArray<readonly [network: string, prefix: number]> = [
  ["0.0.0.0", 8], // This host
  ["10.0.0.0", 8], // Private
  ["100.64.0.0", 10], // Carrier-grade NAT, also Tailscale
  ["127.0.0.0", 8], // Loopback
  ["169.254.0.0", 16], // Link-local, includes the cloud metadata address
  ["172.16.0.0", 12], // Private, includes the Docker networks
  ["192.0.0.0", 24], // Protocol assignments
  ["192.0.2.0", 24], // Documentation
  ["192.88.99.0", 24], // 6to4 relay
  ["192.168.0.0", 16], // Private
  ["198.18.0.0", 15], // Benchmarking
  ["198.51.100.0", 24], // Documentation
  ["203.0.113.0", 24], // Documentation
  ["224.0.0.0", 4], // Multicast
  ["240.0.0.0", 4], // Reserved and broadcast
];

/** Ranges inside the public block `2000::/3` that are not public hosts. */
const REFUSED_IPV6_SUBNETS: ReadonlyArray<readonly [network: string, prefix: number]> = [
  ["2001::", 23], // Protocol assignments, includes Teredo
  ["2001:db8::", 32], // Documentation
  ["2002::", 16], // 6to4: carries an IPv4 address
  ["3fff::", 20], // Documentation
];

/**
 * Everything outside `2000::/3`, except `::ffff:0:0/96`.
 *
 * `BlockList` compares an IPv4 address with IPv6 rules in its mapped form (`::ffff:a.b.c.d`), so
 * a rule for `::/3` refuses every IPv4 host. The ranges step around the mapped block. A mapped
 * address still meets the IPv4 rules above.
 */
const REFUSED_IPV6_RANGES: ReadonlyArray<readonly [start: string, end: string]> = [
  ["::", "::fffe:ffff:ffff"],
  ["::1:0:0:0", "1fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
  ["4000::", "ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
];

export function createNonPublicBlockList(): BlockList {
  const blockList = new BlockList();
  for (const [network, prefix] of REFUSED_IPV4_SUBNETS) {
    blockList.addSubnet(network, prefix, "ipv4");
  }
  for (const [network, prefix] of REFUSED_IPV6_SUBNETS) {
    blockList.addSubnet(network, prefix, "ipv6");
  }
  for (const [start, end] of REFUSED_IPV6_RANGES) {
    blockList.addRange(start, end, "ipv6");
  }
  return blockList;
}
