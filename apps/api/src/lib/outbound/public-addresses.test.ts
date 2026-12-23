import assert from "node:assert/strict";
import { isIPv6 } from "node:net";
import { describe, it } from "node:test";
import { createNonPublicBlockList } from "./public-addresses.js";

const blockList = createNonPublicBlockList();

function isRefused(address: string): boolean {
  return blockList.check(address, isIPv6(address) ? "ipv6" : "ipv4");
}

describe("createNonPublicBlockList", () => {
  it("allows public hosts, so an IPv6 rule never refuses all of IPv4", () => {
    const allowed = ["8.8.8.8", "1.1.1.1", "172.15.255.255", "172.32.0.1", "100.128.0.1"];
    allowed.push("223.255.255.255", "::ffff:8.8.8.8", "2606:4700::1111", "2a00:1450:4001::1");
    for (const address of allowed) {
      assert.equal(isRefused(address), false, address);
    }
  });

  it("refuses private, local and reserved IPv4 addresses", () => {
    const refused = ["0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254"];
    refused.push("172.17.0.1", "172.31.255.255", "192.168.1.1", "198.19.0.1", "224.0.0.1");
    refused.push("255.255.255.255");
    for (const address of refused) {
      assert.equal(isRefused(address), true, address);
      assert.equal(isRefused(`::ffff:${address}`), true, `mapped ${address}`);
    }
  });

  it("refuses local and IPv4-carrying IPv6 addresses", () => {
    const refused = ["::", "::1", "::7f00:1", "64:ff9b::7f00:1", "64:ff9b:1::1", "100::1"];
    refused.push("2001::1", "2001:db8::1", "2002:7f00:1::", "3fff::1", "fc00::1", "fd00:ec2::254");
    refused.push("fe80::1", "ff02::1");
    for (const address of refused) {
      assert.equal(isRefused(address), true, address);
    }
  });
});
