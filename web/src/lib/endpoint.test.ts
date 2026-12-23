import { describe, expect, it } from "vitest";

import { checkEndpoint } from "./endpoint";

describe("model endpoint check", () => {
  it("accepts an https address on the public internet", () => {
    expect(checkEndpoint("https://api.example.com/v1")).toBeNull();
    expect(checkEndpoint("https://203.0.113.10/v1")).toBeNull();
    expect(checkEndpoint("https://api.example.com:8443/v1")).toBeNull();
  });

  it("requires https", () => {
    expect(checkEndpoint("http://api.example.com/v1")).toBe("not_https");
    expect(checkEndpoint("ftp://api.example.com")).toBe("invalid");
    expect(checkEndpoint("api.example.com")).toBe("invalid");
    expect(checkEndpoint("")).toBe("invalid");
  });

  it("refuses loopback, private and link-local addresses", () => {
    for (const host of ["127.0.0.1", "10.0.0.5", "172.16.4.1", "172.31.255.255", "192.168.1.20", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1"]) {
      expect(checkEndpoint(`https://${host}/v1`), host).toBe("private");
    }
  });

  it("does not over-block neighbouring public ranges", () => {
    for (const host of ["172.15.0.1", "172.32.0.1", "192.169.0.1", "100.63.255.255", "100.128.0.1", "11.0.0.1"]) {
      expect(checkEndpoint(`https://${host}/v1`), host).toBeNull();
    }
  });

  it("refuses local names", () => {
    for (const host of ["localhost", "ollama.localhost", "printer.local", "db.internal", "nas.lan", "LOCALHOST."]) {
      expect(checkEndpoint(`https://${host}/v1`), host).toBe("private");
    }
  });

  it("refuses private IPv6 addresses, including IPv4-mapped ones", () => {
    for (const host of ["[::1]", "[::]", "[fe80::1]", "[fd00::1]", "[fc00::1]", "[::ffff:127.0.0.1]", "[::ffff:10.0.0.1]"]) {
      expect(checkEndpoint(`https://${host}/v1`), host).toBe("private");
    }
    expect(checkEndpoint("https://[2001:db8::1]/v1")).toBeNull();
    // The same loopback and private addresses in the other IPv6 spellings of an IPv4 address.
    for (const host of ["[::127.0.0.1]", "[::ffff:169.254.169.254]", "[64:ff9b::7f00:1]", "[64:ff9b::a00:1]"]) {
      expect(checkEndpoint(`https://${host}/v1`), host).toBe("private");
    }
    expect(checkEndpoint("https://[::ffff:203.0.113.10]/v1")).toBeNull();
  });

  it("refuses alternative spellings of an IPv4 address", () => {
    expect(checkEndpoint("https://2130706433/v1")).toBe("private");
    expect(checkEndpoint("https://0x7f.0.0.1/v1")).toBe("private");
  });

  it("refuses embedded credentials", () => {
    expect(checkEndpoint("https://user:pass@api.example.com/v1")).toBe("credentials");
  });
});
