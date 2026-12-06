import { describe, expect, it } from "vitest";
import { isPublicAddress } from "../src/index.ts";

describe("SRC-3: public addresses", () => {
  it("allows public unicast addresses", () => {
    for (const address of [
      "185.199.108.153",
      "8.8.8.8",
      "2606:50c0:8000::153",
      "2001:4860:4860::8888",
    ]) {
      expect(isPublicAddress(address), address).toBe(true);
    }
  });

  it("refuses private, loopback, link-local, shared, reserved and multicast addresses", () => {
    for (const address of [
      "10.1.2.3",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "127.0.0.1",
      "0.0.0.0",
      "169.254.169.254",
      "100.64.0.1",
      "192.0.2.1",
      "198.18.0.1",
      "224.0.0.1",
      "255.255.255.255",
      "::",
      "::1",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "ff02::1",
      "2001:db8::1",
      "2002:c0a8:101::1",
    ]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
  });

  it("checks IPv4-mapped and NAT64 addresses as their IPv4 address", () => {
    expect(isPublicAddress("::ffff:127.0.0.1")).toBe(false);
    expect(isPublicAddress("::ffff:7f00:1")).toBe(false);
    expect(isPublicAddress("::ffff:169.254.169.254")).toBe(false);
    expect(isPublicAddress("64:ff9b::10.0.0.1")).toBe(false);
    expect(isPublicAddress("::ffff:8.8.8.8")).toBe(true);
  });

  it("refuses IPv4-compatible and IPv4-translated addresses", () => {
    for (const address of [
      "::127.0.0.1",
      "::7f00:1",
      "::8.8.8.8",
      "::ffff:0:127.0.0.1",
      "::ffff:0:7f00:1",
    ]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
  });

  it("refuses anything that isn't an IP address", () => {
    expect(isPublicAddress("localhost")).toBe(false);
    expect(isPublicAddress("")).toBe(false);
  });
});
