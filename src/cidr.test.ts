import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_MERGE_LINES,
  MAX_SUBNETS,
  classifyIpv4,
  containsIp,
  describeNetwork,
  excludeNetwork,
  excludeNetworks,
  fitHosts,
  formatBinaryIpv4,
  ipv4MappedIpv6,
  parseIpv4,
  parseMergeList,
  rangeToCidrs,
  reverseDnsIpv4,
  smartSummarize,
  splitByCount,
  splitByPrefix,
  summarizeNetworks,
} from "./cidr.ts";
import {
  classifyIpv6,
  containsIpv6,
  describeIpv6,
  formatEui64,
  formatIpv6,
  formatIpv6Expanded,
  parseIpv6,
  reverseDnsIpv6,
  splitIpv6ByCount,
  splitIpv6ByPrefix,
} from "./ipv6.ts";
import {
  buildSnippet,
  snippetCiscoAcl,
  snippetIptables,
  snippetMikrotik,
  snippetNginx,
  snippetTerraform,
} from "./snippets.ts";

test("parse CIDR, mask, wildcard, bare IP", () => {
  const a = parseIpv4("10.0.0.5/24");
  assert.equal(a.ok, true);
  if (!a.ok) return;
  assert.equal(a.network.network >>> 0, 0x0a000000);
  assert.equal(a.network.prefix, 24);

  const b = parseIpv4("10.0.0.5 255.255.255.0");
  assert.equal(b.ok, true);
  if (!b.ok) return;
  assert.equal(b.network.prefix, 24);

  const wild = parseIpv4("10.0.0.5 0.0.0.255");
  assert.equal(wild.ok, true);
  if (!wild.ok) return;
  assert.equal(wild.network.prefix, 24);

  const bare = parseIpv4("8.8.8.8");
  assert.equal(bare.ok, true);
  if (!bare.ok) return;
  assert.equal(bare.network.prefix, 32);

  assert.equal(parseIpv4("").ok, false);
  assert.equal(parseIpv4("10.0.0.1/33").ok, false);
  assert.equal(parseIpv4("10.0.0.1 255.0.255.0").ok, false);
  assert.equal(parseIpv4("junk").ok, false);
});

test("/24 classic hosts", () => {
  const parsed = parseIpv4("192.168.1.0/24");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const info = describeNetwork(parsed.network);
  assert.equal(info.network, "192.168.1.0");
  assert.equal(info.broadcast, "192.168.1.255");
  assert.equal(info.firstHost, "192.168.1.1");
  assert.equal(info.lastHost, "192.168.1.254");
  assert.equal(info.usableHosts, 254);
  assert.equal(info.totalAddresses, 256);
  assert.equal(info.netmask, "255.255.255.0");
  assert.equal(info.wildcard, "0.0.0.255");
});

test("/32 single host", () => {
  const parsed = parseIpv4("8.8.8.8/32");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const info = describeNetwork(parsed.network);
  assert.equal(info.network, "8.8.8.8");
  assert.equal(info.broadcast, "8.8.8.8");
  assert.equal(info.firstHost, "8.8.8.8");
  assert.equal(info.lastHost, "8.8.8.8");
  assert.equal(info.usableHosts, 1);
  assert.equal(info.totalAddresses, 1);
});

test("/31 point to point", () => {
  const parsed = parseIpv4("10.0.0.0/31");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const info = describeNetwork(parsed.network);
  assert.equal(info.firstHost, "10.0.0.0");
  assert.equal(info.lastHost, "10.0.0.1");
  assert.equal(info.usableHosts, 2);
});

test("/0", () => {
  const parsed = parseIpv4("0.0.0.0/0");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const info = describeNetwork(parsed.network);
  assert.equal(info.totalAddresses, 2 ** 32);
  assert.equal(info.usableHosts, 2 ** 32 - 2);
  assert.equal(info.broadcast, "255.255.255.255");
});

test("split by prefix and count", () => {
  const parsed = parseIpv4("10.0.0.0/24");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const byPrefix = splitByPrefix(parsed.network, 26);
  assert.equal(byPrefix.ok, true);
  if (!byPrefix.ok) return;
  assert.equal(byPrefix.subnets.length, 4);
  assert.equal(describeNetwork(byPrefix.subnets[0]).cidr, "10.0.0.0/26");
  assert.equal(describeNetwork(byPrefix.subnets[3]).cidr, "10.0.0.192/26");

  const byCount = splitByCount(parsed.network, 4);
  assert.equal(byCount.ok, true);
  if (!byCount.ok) return;
  assert.equal(byCount.subnets.length, 4);

  assert.equal(splitByCount(parsed.network, 3).ok, false);
  assert.equal(splitByPrefix(parsed.network, 24).ok, false);
  assert.equal(splitByPrefix(parsed.network, 33).ok, false);

  const big = parseIpv4("10.0.0.0/16");
  assert.equal(big.ok, true);
  if (!big.ok) return;
  const ok256 = splitByPrefix(big.network, 24);
  assert.equal(ok256.ok, true);
  if (!ok256.ok) return;
  assert.equal(ok256.subnets.length, MAX_SUBNETS);

  const many = parseIpv4("10.0.0.0/8");
  assert.equal(many.ok, true);
  if (!many.ok) return;
  const truncated = splitByPrefix(many.network, 24);
  assert.equal(truncated.ok, true);
  if (!truncated.ok) return;
  assert.equal(truncated.subnets.length, MAX_SUBNETS);
  assert.equal(truncated.summary.totalCount, 65536);
  assert.equal(truncated.summary.firstCidr, "10.0.0.0/24");
  assert.equal(truncated.summary.lastCidr, "10.255.255.0/24");
  assert.equal(truncated.summary.truncated, true);
});

test("summarize neighbors and nested", () => {
  const a = parseIpv4("10.0.0.0/25");
  const b = parseIpv4("10.0.0.128/25");
  assert.equal(a.ok && b.ok, true);
  if (!a.ok || !b.ok) return;
  const merged = summarizeNetworks([a.network, b.network]);
  assert.equal(merged.ok, true);
  if (!merged.ok) return;
  assert.equal(merged.networks.length, 1);
  assert.equal(describeNetwork(merged.networks[0]).cidr, "10.0.0.0/24");

  const parent = parseIpv4("10.0.0.0/24");
  const child = parseIpv4("10.0.0.0/25");
  assert.equal(parent.ok && child.ok, true);
  if (!parent.ok || !child.ok) return;
  const nested = summarizeNetworks([parent.network, child.network]);
  assert.equal(nested.ok, true);
  if (!nested.ok) return;
  assert.equal(nested.networks.length, 1);
  assert.equal(describeNetwork(nested.networks[0]).cidr, "10.0.0.0/24");

  const left = parseIpv4("10.0.0.0/25");
  const right = parseIpv4("10.0.1.0/25");
  assert.equal(left.ok && right.ok, true);
  if (!left.ok || !right.ok) return;
  const gap = summarizeNetworks([left.network, right.network]);
  assert.equal(gap.ok, true);
  if (!gap.ok) return;
  assert.equal(gap.networks.length, 2);
  assert.equal(gap.diagnostics[0].reason, "gap");

  const different = parseIpv4("10.0.0.0/25");
  const bigger = parseIpv4("10.0.0.128/26");
  assert.equal(different.ok && bigger.ok, true);
  if (!different.ok || !bigger.ok) return;
  const differentResult = summarizeNetworks([different.network, bigger.network]);
  assert.equal(differentResult.ok, true);
  if (!differentResult.ok) return;
  assert.equal(differentResult.diagnostics[0].reason, "different_size");

  const unalignedA = parseIpv4("10.0.0.64/26");
  const unalignedB = parseIpv4("10.0.0.128/26");
  assert.equal(unalignedA.ok && unalignedB.ok, true);
  if (!unalignedA.ok || !unalignedB.ok) return;
  const unaligned = summarizeNetworks([unalignedA.network, unalignedB.network]);
  assert.equal(unaligned.ok, true);
  if (!unaligned.ok) return;
  assert.equal(unaligned.diagnostics[0].reason, "not_aligned");

  const listed = parseMergeList(
    "10.0.0.0/26, 10.0.0.64/26; 10.0.0.128/26\n10.0.0.192/26",
  );
  assert.equal(listed.ok, true);
  if (!listed.ok || !("networks" in listed)) return;
  const m4 = summarizeNetworks(listed.networks);
  assert.equal(m4.ok, true);
  if (!m4.ok) return;
  assert.equal(m4.networks.length, 1);
  assert.equal(describeNetwork(m4.networks[0]).cidr, "10.0.0.0/24");
});

test("summarize rejects too many lines", () => {
  const lines = Array.from({ length: MAX_MERGE_LINES + 1 }, (_, i) => {
    const a = (i >> 8) & 255;
    const b = i & 255;
    return `10.${a}.${b}.0/32`;
  }).join("\n");
  assert.equal(parseMergeList(lines).ok, false);
});

test("smart summarize merges dirty nested overlapping lists", () => {
  const listed = parseMergeList(
    "10.0.0.0/25, 10.0.0.0/26, 10.0.0.128/25, 10.0.0.10, 10.0.0.0/25",
  );
  assert.equal(listed.ok, true);
  if (!listed.ok || !("networks" in listed)) return;
  const smart = smartSummarize(listed.networks);
  assert.equal(smart.ok, true);
  if (!smart.ok) return;
  assert.equal(smart.networks.length, 1);
  assert.equal(describeNetwork(smart.networks[0]).cidr, "10.0.0.0/24");
  assert.equal(smart.wastedAddresses, 0);
});

test("smart summarize supernet covers unequal adjacent blocks", () => {
  const a = parseIpv4("10.0.0.0/25");
  const b = parseIpv4("10.0.0.128/26");
  assert.equal(a.ok && b.ok, true);
  if (!a.ok || !b.ok) return;
  const exact = smartSummarize([a.network, b.network]);
  assert.equal(exact.ok, true);
  if (!exact.ok) return;
  assert.ok(exact.networks.length >= 2);

  const superNet = smartSummarize([a.network, b.network], { allowSupernet: true });
  assert.equal(superNet.ok, true);
  if (!superNet.ok) return;
  assert.equal(superNet.networks.length, 1);
  assert.equal(describeNetwork(superNet.networks[0]).cidr, "10.0.0.0/24");
  assert.equal(superNet.wastedAddresses, 64);
});

test("rangeToCidrs exact cover", () => {
  const cidrs = rangeToCidrs(0x0a000000, 0x0a0000ff);
  assert.equal(cidrs.length, 1);
  assert.equal(describeNetwork(cidrs[0]).cidr, "10.0.0.0/24");
});

test("excludeNetwork punches a hole", () => {
  const outer = parseIpv4("10.0.0.0/24");
  const hole = parseIpv4("10.0.0.64/26");
  const leftHole = parseIpv4("10.0.0.0/26");
  assert.equal(outer.ok && hole.ok && leftHole.ok, true);
  if (!outer.ok || !hole.ok || !leftHole.ok) return;
  const left = excludeNetwork(outer.network, hole.network).map((n) => describeNetwork(n).cidr);
  assert.deepEqual(left, ["10.0.0.0/26", "10.0.0.128/25"]);

  const multi = excludeNetworks(outer.network, [hole.network, leftHole.network]);
  assert.deepEqual(
    multi.map((n) => describeNetwork(n).cidr),
    ["10.0.0.128/25"],
  );
});

test("classify and reverse DNS IPv4", () => {
  assert.equal(classifyIpv4(0x0a000001), "private");
  assert.equal(classifyIpv4(0x64400001), "cgnat");
  assert.equal(classifyIpv4(0x7f000001), "loopback");
  assert.equal(classifyIpv4(0xa9fe0001), "link_local");
  assert.equal(classifyIpv4(0xe0000001), "multicast");
  assert.equal(classifyIpv4(0xc0000201), "documentation");
  assert.equal(classifyIpv4(0x08080808), "public");
  assert.equal(reverseDnsIpv4(0x08080808), "8.8.8.8.in-addr.arpa");
  assert.equal(ipv4MappedIpv6(0x08080808), "::ffff:8.8.8.8");
  const bin = formatBinaryIpv4(0xc0a80100, 24);
  assert.equal(bin.net.length, 24);
  assert.equal(bin.host.length, 8);
  assert.equal(bin.full.length, 32);
});

test("contains", () => {
  const net = parseIpv4("10.0.0.0/24");
  assert.equal(net.ok, true);
  if (!net.ok) return;
  const yes = containsIp(net.network, "10.0.0.50");
  assert.equal(yes.ok, true);
  if (!yes.ok || !("inside" in yes)) return;
  assert.equal(yes.inside, true);
  const no = containsIp(net.network, "10.0.1.1");
  assert.equal(no.ok, true);
  if (!no.ok || !("inside" in no)) return;
  assert.equal(no.inside, false);
});

test("fit hosts uses classic, /31, and /32 rules", () => {
  const one = fitHosts(1);
  assert.equal(one.ok, true);
  if (!one.ok) return;
  assert.equal(one.prefix, 32);
  assert.equal(one.usableHosts, 1);

  const two = fitHosts(2);
  assert.equal(two.ok, true);
  if (!two.ok) return;
  assert.equal(two.prefix, 31);
  assert.equal(two.usableHosts, 2);

  const three = fitHosts(3);
  assert.equal(three.ok, true);
  if (!three.ok) return;
  assert.equal(three.prefix, 29);
  assert.equal(three.usableHosts, 6);
  assert.equal(fitHosts(0).ok, false);
});

test("IPv6 parses, compresses, describes, and checks containment", () => {
  const parsed = parseIpv6("2001:0db8:0000:0000:0000:0000:0000:1234/64");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const info = describeIpv6(parsed.network);
  assert.equal(info.cidr, "2001:db8::/64");
  assert.equal(info.firstAddress, "2001:db8::");
  assert.equal(info.lastAddress, "2001:db8::ffff:ffff:ffff:ffff");
  assert.equal(info.totalAddresses, "18446744073709551616");
  assert.equal(formatIpv6(parsed.address), "2001:db8::1234");

  const compressed = parseIpv6("::1");
  assert.equal(compressed.ok, true);
  if (!compressed.ok) return;
  assert.equal(describeIpv6(compressed.network).cidr, "::1/128");

  const yes = containsIpv6(parsed.network, "2001:db8::abcd");
  assert.equal(yes.ok, true);
  if (!yes.ok) return;
  assert.equal(yes.inside, true);
  const no = containsIpv6(parsed.network, "2001:db9::1");
  assert.equal(no.ok, true);
  if (!no.ok) return;
  assert.equal(no.inside, false);

  assert.equal(parseIpv6("2001:::1/64").ok, false);
  assert.equal(parseIpv6("2001:db8::/129").ok, false);

  assert.equal(formatIpv6Expanded(parsed.address), "2001:0db8:0000:0000:0000:0000:0000:1234");
  assert.equal(classifyIpv6(parsed.network.network), "documentation");
  assert.equal(classifyIpv6(1n), "loopback");
  assert.ok(reverseDnsIpv6(1n).endsWith(".ip6.arpa"));
  assert.equal(formatEui64("00:11:22:33:44:55"), "211:22ff:fe33:4455");
});

test("IPv6 split by prefix and count", () => {
  const parsed = parseIpv6("2001:db8::/32");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const byPrefix = splitIpv6ByPrefix(parsed.network, 34);
  assert.equal(byPrefix.ok, true);
  if (!byPrefix.ok) return;
  assert.equal(byPrefix.subnets.length, 4);
  assert.equal(describeIpv6(byPrefix.subnets[0]).cidr, "2001:db8::/34");
  assert.equal(byPrefix.summary.totalCount, "4");

  const byCount = splitIpv6ByCount(parsed.network, 4);
  assert.equal(byCount.ok, true);
  if (!byCount.ok) return;
  assert.equal(byCount.subnets.length, 4);
  assert.equal(splitIpv6ByCount(parsed.network, 3).ok, false);
});

test("config snippets", () => {
  assert.equal(snippetCiscoAcl("10.0.0.0/24"), "permit ip 10.0.0.0 0.0.0.255");
  assert.equal(
    snippetMikrotik("10.0.0.0/24"),
    "/ip firewall address-list add list=cidrkit address=10.0.0.0/24",
  );
  assert.equal(snippetIptables("10.0.0.0/24"), "-s 10.0.0.0/24");
  assert.equal(snippetNginx("10.0.0.0/24"), "allow 10.0.0.0/24;");
  assert.equal(snippetTerraform("10.0.0.0/16"), 'cidrsubnet("10.0.0.0/16", 4, 0)');
  assert.equal(
    buildSnippet("nginx", ["10.0.0.0/24", "10.0.1.0/24"]),
    "allow 10.0.0.0/24;\nallow 10.0.1.0/24;",
  );
});
