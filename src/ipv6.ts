const MAX_DISPLAY = 256;

export type Ipv6Network = {
  network: bigint;
  prefix: number;
};

export type Ipv6Info = {
  cidr: string;
  compressed: string;
  network: string;
  firstAddress: string;
  lastAddress: string;
  totalAddresses: string;
  prefix: number;
};

export type Ipv6ParseResult =
  | { ok: true; network: Ipv6Network; address: bigint }
  | { ok: false; error: string };

const MAX_128 = (1n << 128n) - 1n;

function parseHextets(text: string): number[] | null {
  if (!text || text.includes(":::") || text.includes(".")) return null;
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const parseHalf = (half: string): number[] | null => {
    if (!half) return [];
    const parts = half.split(":");
    const values: number[] = [];
    for (const part of parts) {
      if (!/^[0-9a-f]{1,4}$/i.test(part)) return null;
      values.push(Number.parseInt(part, 16));
    }
    return values;
  };
  const left = parseHalf(halves[0]);
  const right = parseHalf(halves[1] ?? "");
  if (!left || !right) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right];
}

export function ipv6ToBigInt(text: string): bigint | null {
  const hextets = parseHextets(text.trim());
  if (!hextets) return null;
  return hextets.reduce((value, hextet) => (value << 16n) | BigInt(hextet), 0n);
}

export function formatIpv6(value: bigint): string {
  const hextets = Array.from({ length: 8 }, (_, index) =>
    Number((value >> BigInt((7 - index) * 16)) & 0xffffn),
  );
  let bestStart = -1;
  let bestLength = 0;
  for (let start = 0; start < hextets.length; start += 1) {
    if (hextets[start] !== 0) continue;
    let end = start;
    while (end < hextets.length && hextets[end] === 0) end += 1;
    const length = end - start;
    if (length >= 2 && length > bestLength) {
      bestStart = start;
      bestLength = length;
    }
    start = end - 1;
  }
  if (bestStart < 0) return hextets.map((part) => part.toString(16)).join(":");
  const left = hextets
    .slice(0, bestStart)
    .map((part) => part.toString(16))
    .join(":");
  const right = hextets
    .slice(bestStart + bestLength)
    .map((part) => part.toString(16))
    .join(":");
  return `${left}::${right}`;
}

export function parseIpv6(text: string): Ipv6ParseResult {
  const raw = text.trim();
  if (!raw) return { ok: false, error: "empty" };
  const slash = raw.lastIndexOf("/");
  const addressText = slash >= 0 ? raw.slice(0, slash) : raw;
  const prefixText = slash >= 0 ? raw.slice(slash + 1) : "128";
  if (!/^\d{1,3}$/.test(prefixText)) return { ok: false, error: "bad_prefix_v6" };
  const prefix = Number(prefixText);
  if (prefix < 0 || prefix > 128) return { ok: false, error: "bad_prefix_v6" };
  const address = ipv6ToBigInt(addressText);
  if (address === null) return { ok: false, error: "bad_ipv6" };
  const hostBits = 128 - prefix;
  const mask = prefix === 0 ? 0n : (MAX_128 << BigInt(hostBits)) & MAX_128;
  return { ok: true, network: { network: address & mask, prefix }, address };
}

export function describeIpv6(net: Ipv6Network): Ipv6Info {
  const hostBits = 128 - net.prefix;
  const last = net.network | ((1n << BigInt(hostBits)) - 1n);
  const network = formatIpv6(net.network);
  return {
    cidr: `${network}/${net.prefix}`,
    compressed: network,
    network,
    firstAddress: network,
    lastAddress: formatIpv6(last),
    totalAddresses: (1n << BigInt(hostBits)).toString(),
    prefix: net.prefix,
  };
}

export function containsIpv6(
  net: Ipv6Network,
  addressText: string,
): { ok: true; inside: boolean; address: string } | { ok: false; error: string } {
  const address = ipv6ToBigInt(addressText.trim());
  if (address === null) return { ok: false, error: "bad_ipv6" };
  const hostBits = 128 - net.prefix;
  const last = net.network | ((1n << BigInt(hostBits)) - 1n);
  return {
    ok: true,
    inside: address >= net.network && address <= last,
    address: formatIpv6(address),
  };
}

export function formatIpv6Expanded(value: bigint): string {
  return Array.from({ length: 8 }, (_, index) =>
    Number((value >> BigInt((7 - index) * 16)) & 0xffffn)
      .toString(16)
      .padStart(4, "0"),
  ).join(":");
}

export function reverseDnsIpv6(value: bigint): string {
  const hex = value.toString(16).padStart(32, "0");
  return `${[...hex].reverse().join(".")}.ip6.arpa`;
}

export type Ipv6AddressClassId =
  | "unspecified"
  | "loopback"
  | "link_local"
  | "ula"
  | "multicast"
  | "documentation"
  | "global";

export function classifyIpv6(value: bigint): Ipv6AddressClassId {
  if (value === 0n) return "unspecified";
  if (value === 1n) return "loopback";
  if ((value >> 96n) === 0x20010db8n) return "documentation";
  if ((value >> 121n) === 0x7en) return "ula";
  if ((value >> 118n) === 0x3fan) return "link_local";
  if ((value >> 120n) === 0xffn) return "multicast";
  return "global";
}

export function formatEui64(mac: string): string | null {
  const cleaned = mac.trim().toLowerCase().replace(/[-:.]/g, "");
  if (!/^[0-9a-f]{12}$/.test(cleaned)) return null;
  const bytes = Array.from({ length: 6 }, (_, i) =>
    Number.parseInt(cleaned.slice(i * 2, i * 2 + 2), 16),
  );
  bytes[0] ^= 0x02;
  const parts = [
    ((bytes[0] << 8) | bytes[1]).toString(16),
    ((bytes[2] << 8) | 0xff).toString(16),
    (0xfe00 | bytes[3]).toString(16),
    ((bytes[4] << 8) | bytes[5]).toString(16),
  ];
  return parts.join(":");
}

function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n >= 2 && (n & (n - 1)) === 0;
}

export type Ipv6SplitSummary = {
  totalCount: string;
  firstCidr: string;
  lastCidr: string;
  truncated: boolean;
};
export type Ipv6SplitOk = {
  ok: true;
  subnets: Ipv6Network[];
  summary: Ipv6SplitSummary;
};
export type Ipv6SplitResult = Ipv6SplitOk | { ok: false; error: string };

export function splitIpv6ByPrefix(
  net: Ipv6Network,
  targetPrefix: number,
): Ipv6SplitResult {
  if (!Number.isInteger(targetPrefix) || targetPrefix < 0 || targetPrefix > 128) {
    return { ok: false, error: "bad_prefix_v6" };
  }
  if (targetPrefix <= net.prefix) return { ok: false, error: "prefix_not_longer" };
  if (net.prefix >= 128) return { ok: false, error: "cannot_split" };

  const count = 1n << BigInt(targetPrefix - net.prefix);
  const size = 1n << BigInt(128 - targetPrefix);
  const displayCount = count > BigInt(MAX_DISPLAY) ? MAX_DISPLAY : Number(count);
  const subnets: Ipv6Network[] = [];
  for (let i = 0; i < displayCount; i += 1) {
    subnets.push({ network: net.network + BigInt(i) * size, prefix: targetPrefix });
  }
  const lastIndex = count - 1n;
  return {
    ok: true,
    subnets,
    summary: {
      totalCount: count.toString(),
      firstCidr: `${formatIpv6(net.network)}/${targetPrefix}`,
      lastCidr: `${formatIpv6(net.network + lastIndex * size)}/${targetPrefix}`,
      truncated: count > BigInt(MAX_DISPLAY),
    },
  };
}

export function splitIpv6ByCount(net: Ipv6Network, count: number): Ipv6SplitResult {
  if (!Number.isInteger(count) || count < 2) return { ok: false, error: "bad_count" };
  if (!isPowerOfTwo(count)) return { ok: false, error: "count_not_power_of_two" };
  const targetPrefix = net.prefix + Math.log2(count);
  if (targetPrefix > 128) return { ok: false, error: "cannot_split" };
  return splitIpv6ByPrefix(net, targetPrefix);
}
