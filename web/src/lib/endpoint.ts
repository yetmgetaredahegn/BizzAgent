/*
 * Checks a model endpoint a user types in Settings → AI (prototype copy of
 * the server-side rule, ADR-0035 §8 / SRS FR-AI-008). On the hosted service an
 * endpoint must use HTTPS and must not point at a private, loopback or
 * link-local address, so the server cannot be tricked into calling our own
 * network. The server repeats this check on the resolved IP at every call,
 * because a name can resolve to a private address after it was saved.
 */

export type EndpointProblem = "invalid" | "not_https" | "private" | "credentials";

const PRIVATE_V4: [number, number][] = [
  [0x00000000, 8], // 0.0.0.0/8
  [0x0a000000, 8], // 10.0.0.0/8
  [0x64400000, 10], // 100.64.0.0/10 shared address space
  [0x7f000000, 8], // 127.0.0.0/8 loopback
  [0xa9fe0000, 16], // 169.254.0.0/16 link-local, includes cloud metadata
  [0xac100000, 12], // 172.16.0.0/12
  [0xc0000000, 24], // 192.0.0.0/24
  [0xc0a80000, 16], // 192.168.0.0/16
  [0xc6120000, 15], // 198.18.0.0/15 benchmarking
  [0xe0000000, 4], // 224.0.0.0/4 multicast
  [0xf0000000, 4], // 240.0.0.0/4 reserved
];

function ipv4ToInt(host: string): number | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    value = value * 256 + n;
  }
  return value;
}

function isPrivateV4(value: number): boolean {
  return PRIVATE_V4.some(([base, bits]) => Math.floor(value / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits)));
}

/** The IPv4 address embedded in the last 32 bits of an IPv6 form, or null. `new URL` writes them in hex, so ::ffff:127.0.0.1 arrives as ::ffff:7f00:1. */
function embeddedV4(host: string): number | null {
  const hex = host.match(/^(?:::ffff:|::|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) return parseInt(hex[1], 16) * 65536 + parseInt(hex[2], 16);
  const dotted = host.match(/^(?:::ffff:|::|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  return dotted ? (ipv4ToInt(dotted[1]) ?? 0) : null;
}

function isPrivateV6(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "::" || h === "::1") return true;
  if (h.startsWith("fe8") || h.startsWith("fe9") || h.startsWith("fea") || h.startsWith("feb")) return true; // fe80::/10 link-local
  if (h.startsWith("fc") || h.startsWith("fd")) return true; // fc00::/7 unique local
  const v4 = embeddedV4(h);
  return v4 !== null && isPrivateV4(v4);
}

/** `null` when the endpoint is acceptable on the hosted service, otherwise why not. */
export function checkEndpoint(input: string): EndpointProblem | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return "invalid";
  }
  if (url.protocol !== "https:") return url.protocol === "http:" ? "not_https" : "invalid";
  if (url.username || url.password) return "credentials";
  let host = url.hostname.toLowerCase();
  if (host.endsWith(".")) host = host.slice(0, -1);
  if (host === "") return "invalid";
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan")) return "private";
  if (host.includes(":")) return isPrivateV6(host) ? "private" : null;
  const v4 = ipv4ToInt(host);
  if (v4 !== null) return isPrivateV4(v4) ? "private" : null;
  // A bare numeric host such as "2130706433" or "0x7f.1" is an alternative spelling of an IPv4 address.
  if (/^[0-9x.]+$/i.test(host)) return "private";
  return null;
}
