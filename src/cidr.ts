export const MAX_DISPLAY = 256;
export const MAX_SUBNETS = MAX_DISPLAY;
export const MAX_MERGE_LINES = 128;

export type Ipv4Network = {
  network: number;
  prefix: number;
  mask: number;
};

export type NetworkInfo = {
  cidr: string;
  network: string;
  broadcast: string;
  netmask: string;
  wildcard: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  prefix: number;
};

export type ParseOk = { ok: true; network: Ipv4Network };
export type ParseErr = { ok: false; error: string };
export type ParseResult = ParseOk | ParseErr;

function u32(n: number): number {
  return n >>> 0;
}

export function ipToInt(ip: string): number | null {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return null;
  let out = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (!Number.isInteger(octet) || octet < 0 || octet > 255) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    out = (out << 8) | octet;
  }
  return u32(out);
}

export function intToIp(n: number): string {
  const v = u32(n);
  return `${(v >>> 24) & 255}.${(v >>> 16) & 255}.${(v >>> 8) & 255}.${v & 255}`;
}

export function prefixToMask(prefix: number): number {
  if (prefix <= 0) return 0;
  if (prefix >= 32) return u32(0xffffffff);
  return u32((0xffffffff << (32 - prefix)) >>> 0);
}

export function maskToPrefix(mask: number): number | null {
  const m = u32(mask);
  if (m === 0) return 0;
  const inv = u32(~m);
  if (u32(inv & (inv + 1)) !== 0) return null;
  let bits = 0;
  let cur = m;
  while (cur & 0x80000000) {
    bits += 1;
    cur = u32(cur << 1);
  }
  if (cur !== 0) return null;
  return bits;
}

export function makeNetwork(network: number, prefix: number): Ipv4Network {
  const mask = prefixToMask(prefix);
  return { network: u32(network & mask), prefix, mask };
}

function prefixFromMaskOrWildcard(maskInt: number): number | null {
  const asNetmask = maskToPrefix(maskInt);
  if (asNetmask !== null) return asNetmask;
  return maskToPrefix(u32(~maskInt));
}

export function parseIpv4(text: string): ParseResult {
  const raw = text.trim().replace(/\s+/g, " ");
  if (!raw) return { ok: false, error: "empty" };

  const cidrMatch = raw.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s*\/\s*(\d{1,2})$/);
  if (cidrMatch) {
    const ip = ipToInt(cidrMatch[1]);
    const prefix = Number(cidrMatch[2]);
    if (ip === null) return { ok: false, error: "bad_ip" };
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
      return { ok: false, error: "bad_prefix" };
    }
    return { ok: true, network: makeNetwork(ip, prefix) };
  }

  const maskMatch = raw.match(
    /^(\d{1,3}(?:\.\d{1,3}){3})\s+(\d{1,3}(?:\.\d{1,3}){3})$/,
  );
  if (maskMatch) {
    const ip = ipToInt(maskMatch[1]);
    const maskInt = ipToInt(maskMatch[2]);
    if (ip === null) return { ok: false, error: "bad_ip" };
    if (maskInt === null) return { ok: false, error: "bad_mask" };
    const prefix = prefixFromMaskOrWildcard(maskInt);
    if (prefix === null) return { ok: false, error: "non_contiguous_mask" };
    return { ok: true, network: makeNetwork(ip, prefix) };
  }

  const bareIp = raw.match(/^(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (bareIp) {
    const ip = ipToInt(bareIp[1]);
    if (ip === null) return { ok: false, error: "bad_ip" };
    return { ok: true, network: makeNetwork(ip, 32) };
  }

  return { ok: false, error: "bad_format" };
}

export function broadcastOf(net: Ipv4Network): number {
  if (net.prefix === 32) return net.network;
  const hostBits = 32 - net.prefix;
  return u32(net.network | (u32(0xffffffff) >>> (32 - hostBits)));
}

export function describeNetwork(net: Ipv4Network): NetworkInfo {
  const broadcast = broadcastOf(net);
  const totalAddresses = 2 ** (32 - net.prefix);
  const wildcard = u32(~net.mask);

  let firstHost = net.network;
  let lastHost = broadcast;
  let usableHosts = totalAddresses;

  if (net.prefix === 32) {
    usableHosts = 1;
  } else if (net.prefix === 31) {
    usableHosts = 2;
  } else {
    firstHost = u32(net.network + 1);
    lastHost = u32(broadcast - 1);
    usableHosts = Math.max(0, totalAddresses - 2);
  }

  return {
    cidr: `${intToIp(net.network)}/${net.prefix}`,
    network: intToIp(net.network),
    broadcast: intToIp(broadcast),
    netmask: intToIp(net.mask),
    wildcard: intToIp(wildcard),
    firstHost: intToIp(firstHost),
    lastHost: intToIp(lastHost),
    totalAddresses,
    usableHosts,
    prefix: net.prefix,
  };
}

function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n >= 2 && (n & (n - 1)) === 0;
}

export type SplitSummary = {
  totalCount: number;
  firstCidr: string;
  lastCidr: string;
  truncated: boolean;
};
export type SplitOk = {
  ok: true;
  subnets: Ipv4Network[];
  summary: SplitSummary;
};
export type SplitErr = { ok: false; error: string };
export type SplitResult = SplitOk | SplitErr;

export function splitByPrefix(
  net: Ipv4Network,
  targetPrefix: number,
): SplitResult {
  if (!Number.isInteger(targetPrefix) || targetPrefix < 0 || targetPrefix > 32) {
    return { ok: false, error: "bad_prefix" };
  }
  if (targetPrefix <= net.prefix) return { ok: false, error: "prefix_not_longer" };
  if (net.prefix >= 32) return { ok: false, error: "cannot_split" };

  const count = 2 ** (targetPrefix - net.prefix);

  const size = 2 ** (32 - targetPrefix);
  const subnets: Ipv4Network[] = [];
  for (let i = 0; i < Math.min(count, MAX_DISPLAY); i += 1) {
    subnets.push(makeNetwork(u32(net.network + i * size), targetPrefix));
  }
  return {
    ok: true,
    subnets,
    summary: {
      totalCount: count,
      firstCidr: `${intToIp(net.network)}/${targetPrefix}`,
      lastCidr: `${intToIp(u32(net.network + (count - 1) * size))}/${targetPrefix}`,
      truncated: count > MAX_DISPLAY,
    },
  };
}

export function splitByCount(net: Ipv4Network, count: number): SplitResult {
  if (!Number.isInteger(count) || count < 2) return { ok: false, error: "bad_count" };
  if (!isPowerOfTwo(count)) return { ok: false, error: "count_not_power_of_two" };
  const extra = Math.log2(count);
  const targetPrefix = net.prefix + extra;
  if (targetPrefix > 32) return { ok: false, error: "cannot_split" };
  return splitByPrefix(net, targetPrefix);
}

export type MergeDiagnosticReason = "gap" | "different_size" | "not_aligned";
export type MergeDiagnostic = {
  left: string;
  right: string;
  reason: MergeDiagnosticReason;
};
export type SummarizeOk = {
  ok: true;
  networks: Ipv4Network[];
  diagnostics: MergeDiagnostic[];
};
export type SummarizeErr = { ok: false; error: string };
export type SummarizeResult = SummarizeOk | SummarizeErr;

function sameNet(a: Ipv4Network, b: Ipv4Network): boolean {
  return a.network === b.network && a.prefix === b.prefix;
}

function containsNet(outer: Ipv4Network, inner: Ipv4Network): boolean {
  if (sameNet(outer, inner)) return true;
  if (outer.prefix > inner.prefix) return false;
  const endOuter = broadcastOf(outer);
  const endInner = broadcastOf(inner);
  return inner.network >= outer.network && endInner <= endOuter;
}

function tryMergePair(a: Ipv4Network, b: Ipv4Network): Ipv4Network | null {
  if (a.prefix !== b.prefix || a.prefix === 0) return null;
  const parentPrefix = a.prefix - 1;
  const parentMask = prefixToMask(parentPrefix);
  if (u32(a.network & parentMask) !== u32(b.network & parentMask)) return null;
  const size = 2 ** (32 - a.prefix);
  const lo = Math.min(a.network, b.network);
  const hi = Math.max(a.network, b.network);
  if (u32(hi - lo) !== size) return null;
  if (u32(lo & parentMask) !== lo) return null;
  return makeNetwork(lo, parentPrefix);
}

function dropContained(nets: Ipv4Network[]): Ipv4Network[] {
  return nets.filter(
    (net, index) =>
      !nets.some(
        (other, otherIndex) =>
          otherIndex !== index && containsNet(other, net) && !sameNet(other, net),
      ),
  );
}

export function summarizeNetworks(inputs: Ipv4Network[]): SummarizeResult {
  if (inputs.length === 0) return { ok: false, error: "empty" };
  if (inputs.length > MAX_MERGE_LINES) return { ok: false, error: "too_many_lines" };

  const unique: Ipv4Network[] = [];
  for (const net of inputs) {
    if (!unique.some((u) => sameNet(u, net))) unique.push(net);
  }

  let current = dropContained(unique).sort(
    (a, b) => a.network - b.network || a.prefix - b.prefix,
  );

  let changed = true;
  while (changed) {
    changed = false;
    const next: Ipv4Network[] = [];
    let i = 0;
    while (i < current.length) {
      if (i + 1 < current.length) {
        const merged = tryMergePair(current[i], current[i + 1]);
        if (merged) {
          next.push(merged);
          i += 2;
          changed = true;
          continue;
        }
      }
      next.push(current[i]);
      i += 1;
    }
    current = dropContained(next).sort(
      (a, b) => a.network - b.network || a.prefix - b.prefix,
    );
  }

  const diagnostics: MergeDiagnostic[] = [];
  for (let i = 0; i + 1 < current.length; i += 1) {
    const left = current[i];
    const right = current[i + 1];
    const leftEnd = broadcastOf(left);
    let reason: MergeDiagnosticReason;
    if (u32(leftEnd + 1) !== right.network) reason = "gap";
    else if (left.prefix !== right.prefix) reason = "different_size";
    else reason = "not_aligned";
    diagnostics.push({
      left: `${intToIp(left.network)}/${left.prefix}`,
      right: `${intToIp(right.network)}/${right.prefix}`,
      reason,
    });
  }
  return { ok: true, networks: current, diagnostics };
}

export function mergeNetworks(inputs: Ipv4Network[]): SummarizeResult | { ok: true; network: Ipv4Network } {
  const summarized = summarizeNetworks(inputs);
  if (!summarized.ok) return summarized;
  if (summarized.networks.length !== 1) return { ok: false, error: "cannot_merge" };
  return { ok: true, network: summarized.networks[0] };
}

export type SmartSummarizeOptions = { allowSupernet?: boolean };
export type SmartSummarizeOk = {
  ok: true;
  networks: Ipv4Network[];
  diagnostics: MergeDiagnostic[];
  wastedAddresses: number;
};
export type SmartSummarizeResult = SmartSummarizeOk | SummarizeErr;

type AddrRange = { start: number; end: number };

function toRange(net: Ipv4Network): AddrRange {
  return { start: net.network, end: broadcastOf(net) };
}

function mergeRanges(ranges: AddrRange[]): AddrRange[] {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: AddrRange[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i += 1) {
    const cur = sorted[i];
    const last = out[out.length - 1];
    if (cur.start <= u32(last.end + 1) || (last.end === 0xffffffff && cur.start === 0)) {
      last.end = Math.max(last.end, cur.end) >>> 0;
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

function rangeSize(range: AddrRange): number {
  if (range.start === 0 && range.end === 0xffffffff) return 2 ** 32;
  return u32(range.end - range.start) + 1;
}

export function rangeToCidrs(start: number, end: number): Ipv4Network[] {
  const result: Ipv4Network[] = [];
  let cur = u32(start);
  const last = u32(end);
  if (cur > last) return result;
  while (cur <= last) {
    const remaining = last === 0xffffffff && cur === 0 ? 0x100000000 : u32(last - cur) + 1;
    let align = cur === 0 ? 0x80000000 : u32(cur & -cur);
    let size = align;
    while (size > remaining) size >>>= 1;
    if (size === 0) size = 1;
    const hostBits = Math.round(Math.log2(size));
    result.push(makeNetwork(cur, 32 - hostBits));
    if (u32(cur + size - 1) === last) break;
    const next = u32(cur + size);
    if (next <= cur && last !== 0xffffffff) break;
    cur = next;
  }
  return result;
}

export function coveringCidr(start: number, end: number): Ipv4Network {
  const a = u32(start);
  const b = u32(end);
  if (a === b) return makeNetwork(a, 32);
  const xor = u32(a ^ b);
  let hostBits = 32 - Math.clz32(xor);
  let prefix = 32 - hostBits;
  while (prefix > 0) {
    const net = makeNetwork(a, prefix);
    if (net.network <= a && broadcastOf(net) >= b) return net;
    prefix -= 1;
  }
  return makeNetwork(0, 0);
}

export function smartSummarize(
  inputs: Ipv4Network[],
  options: SmartSummarizeOptions = {},
): SmartSummarizeResult {
  if (inputs.length === 0) return { ok: false, error: "empty" };
  if (inputs.length > MAX_MERGE_LINES) return { ok: false, error: "too_many_lines" };

  const unique: Ipv4Network[] = [];
  for (const net of inputs) {
    if (!unique.some((u) => sameNet(u, net))) unique.push(net);
  }
  const ranges = mergeRanges(unique.map(toRange));
  const allowSupernet = options.allowSupernet === true;
  const networks: Ipv4Network[] = [];
  let wastedAddresses = 0;

  for (const range of ranges) {
    if (allowSupernet) {
      const cover = coveringCidr(range.start, range.end);
      const coverSize = 2 ** (32 - cover.prefix);
      const used = rangeSize(range);
      wastedAddresses += coverSize - used;
      networks.push(cover);
    } else {
      networks.push(...rangeToCidrs(range.start, range.end));
    }
  }

  const sorted = networks.sort((a, b) => a.network - b.network || a.prefix - b.prefix);
  const diagnostics: MergeDiagnostic[] = [];
  for (let i = 0; i + 1 < sorted.length; i += 1) {
    const left = sorted[i];
    const right = sorted[i + 1];
    const leftEnd = broadcastOf(left);
    let reason: MergeDiagnosticReason;
    if (u32(leftEnd + 1) !== right.network) reason = "gap";
    else if (left.prefix !== right.prefix) reason = "different_size";
    else reason = "not_aligned";
    diagnostics.push({
      left: `${intToIp(left.network)}/${left.prefix}`,
      right: `${intToIp(right.network)}/${right.prefix}`,
      reason,
    });
  }
  return { ok: true, networks: sorted, diagnostics, wastedAddresses };
}

export function excludeNetwork(outer: Ipv4Network, hole: Ipv4Network): Ipv4Network[] {
  const oStart = outer.network;
  const oEnd = broadcastOf(outer);
  const hStart = hole.network;
  const hEnd = broadcastOf(hole);
  const iStart = Math.max(oStart, hStart) >>> 0;
  const iEnd = Math.min(oEnd, hEnd) >>> 0;
  if (iStart > iEnd) return [outer];
  if (iStart <= oStart && iEnd >= oEnd) return [];
  const parts: Ipv4Network[] = [];
  if (oStart < iStart) {
    parts.push(...rangeToCidrs(oStart, u32(iStart - 1)));
  }
  if (iEnd < oEnd) {
    parts.push(...rangeToCidrs(u32(iEnd + 1), oEnd));
  }
  return parts;
}

export function excludeNetworks(outer: Ipv4Network, holes: Ipv4Network[]): Ipv4Network[] {
  let current: Ipv4Network[] = [outer];
  for (const hole of holes) {
    current = current.flatMap((chunk) => excludeNetwork(chunk, hole));
  }
  return current.sort((a, b) => a.network - b.network || a.prefix - b.prefix);
}

export type AddressClassId =
  | "unspecified"
  | "loopback"
  | "private"
  | "cgnat"
  | "link_local"
  | "multicast"
  | "documentation"
  | "public";

export function classifyIpv4(ip: number): AddressClassId {
  const v = u32(ip);
  if (v === 0) return "unspecified";
  if ((v >>> 24) === 127) return "loopback";
  if ((v >>> 24) === 10) return "private";
  if ((v >>> 20) === 0xac1) return "private";
  if ((v >>> 16) === 0xc0a8) return "private";
  if ((v >>> 22) === 0x191) return "cgnat";
  if ((v >>> 16) === 0xa9fe) return "link_local";
  if ((v >>> 28) === 0xe) return "multicast";
  if ((v >>> 8) === 0xc00002) return "documentation";
  if ((v >>> 8) === 0xc63364) return "documentation";
  if ((v >>> 8) === 0xcb0071) return "documentation";
  return "public";
}

export function formatBinaryIpv4(ip: number, prefix: number): { net: string; host: string; full: string } {
  const bits = u32(ip).toString(2).padStart(32, "0");
  const net = bits.slice(0, prefix);
  const host = bits.slice(prefix);
  return { net, host, full: bits };
}

export function reverseDnsIpv4(ip: number): string {
  const v = u32(ip);
  const a = (v >>> 24) & 255;
  const b = (v >>> 16) & 255;
  const c = (v >>> 8) & 255;
  const d = v & 255;
  return `${d}.${c}.${b}.${a}.in-addr.arpa`;
}

export function ipv4MappedIpv6(ip: number): string {
  return `::ffff:${intToIp(u32(ip))}`;
}

export function parseMergeList(
  text: string,
): SummarizeErr | { ok: true; networks: Ipv4Network[] } {
  const tokens = text
    .split(/[\n,;]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (tokens.length === 0) return { ok: false, error: "empty" };
  if (tokens.length > MAX_MERGE_LINES) return { ok: false, error: "too_many_lines" };

  const networks: Ipv4Network[] = [];
  for (const token of tokens) {
    const parsed = parseIpv4(token);
    if (!parsed.ok) return parsed;
    networks.push(parsed.network);
  }
  return { ok: true, networks };
}

export function containsIp(
  net: Ipv4Network,
  ipText: string,
): ParseResult | { ok: true; inside: boolean; ip: string } {
  const ip = ipToInt(ipText.trim());
  if (ip === null) return { ok: false, error: "bad_ip" };
  const end = broadcastOf(net);
  return { ok: true, inside: ip >= net.network && ip <= end, ip: intToIp(ip) };
}

export type FitHostsOk = {
  ok: true;
  requestedHosts: number;
  prefix: number;
  usableHosts: number;
  totalAddresses: number;
  network: Ipv4Network;
};
export type FitHostsResult = FitHostsOk | { ok: false; error: string };

export function fitHosts(hosts: number): FitHostsResult {
  if (!Number.isSafeInteger(hosts) || hosts < 1) {
    return { ok: false, error: "bad_hosts" };
  }
  for (let prefix = 32; prefix >= 0; prefix -= 1) {
    const totalAddresses = 2 ** (32 - prefix);
    const usableHosts =
      prefix === 32 ? 1 : prefix === 31 ? 2 : Math.max(0, totalAddresses - 2);
    if (usableHosts >= hosts) {
      return {
        ok: true,
        requestedHosts: hosts,
        prefix,
        usableHosts,
        totalAddresses,
        network: makeNetwork(ipToInt("192.0.2.0") ?? 0, prefix),
      };
    }
  }
  return { ok: false, error: "too_many_hosts" };
}

export function formatNetworkTable(info: NetworkInfo): string {
  return [
    `CIDR: ${info.cidr}`,
    `Network: ${info.network}`,
    `Netmask: ${info.netmask}`,
    `Wildcard: ${info.wildcard}`,
    `Broadcast: ${info.broadcast}`,
    `First host: ${info.firstHost}`,
    `Last host: ${info.lastHost}`,
    `Addresses: ${info.totalAddresses}`,
    `Usable hosts: ${info.usableHosts}`,
  ].join("\n");
}
