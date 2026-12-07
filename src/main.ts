import "./style.css";
import {
  classifyIpv4,
  containsIp,
  describeNetwork,
  excludeNetworks,
  fitHosts,
  formatBinaryIpv4,
  formatNetworkTable,
  ipv4MappedIpv6,
  parseIpv4,
  parseMergeList,
  reverseDnsIpv4,
  smartSummarize,
  splitByCount,
  splitByPrefix,
  summarizeNetworks,
  type AddressClassId,
  type NetworkInfo,
} from "./cidr";
import {
  classifyIpv6,
  containsIpv6,
  describeIpv6,
  formatEui64,
  formatIpv6Expanded,
  parseIpv6,
  reverseDnsIpv6,
  splitIpv6ByCount,
  splitIpv6ByPrefix,
  type Ipv6AddressClassId,
  type Ipv6Info,
} from "./ipv6";
import { buildSnippet, type SnippetKind } from "./snippets";
import { detectLocale, t } from "./i18n";
import type { MessageKey } from "./i18n-keys";
import { registerServiceWorker } from "./register-sw";
import type { Locale } from "./site-config";

const APP_VERSION = "1.2.0";
const appVersionEl = document.getElementById("app-version");
if (appVersionEl) appVersionEl.textContent = APP_VERSION;

type Mode = "calc" | "split" | "merge" | "exclude" | "contains" | "fit";
type SplitMode = "prefix" | "count";

type AppState = {
  locale: Locale;
  mode: Mode;
  calcInput: string;
  calcMac: string;
  splitSource: string;
  splitMode: SplitMode;
  splitPrefix: string;
  splitCount: string;
  mergeInput: string;
  mergeSmart: boolean;
  mergeSupernet: boolean;
  excludeOuter: string;
  excludeHoles: string;
  containsIp: string;
  containsNet: string;
  fitHosts: string;
  snippetKind: SnippetKind;
  snippetCidrs: string[];
  copyPlain: string | null;
  exportData: ExportData | null;
};

type ExportValue = string | number | boolean;
type ExportRow = Record<string, ExportValue>;
type ExportData = { name: string; rows: ExportRow[] };

const MODES: Mode[] = ["calc", "split", "merge", "exclude", "contains", "fit"];

const state: AppState = {
  locale: "ru",
  mode: "calc",
  calcInput: "10.0.0.0/24",
  calcMac: "",
  splitSource: "10.0.0.0/24",
  splitMode: "prefix",
  splitPrefix: "26",
  splitCount: "4",
  mergeInput: "10.0.0.0/25\n10.0.0.128/25",
  mergeSmart: true,
  mergeSupernet: false,
  excludeOuter: "10.0.0.0/24",
  excludeHoles: "10.0.0.64/26",
  containsIp: "10.0.0.50",
  containsNet: "10.0.0.0/24",
  fitHosts: "50",
  snippetKind: "cisco",
  snippetCidrs: [],
  copyPlain: null,
  exportData: null,
};

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function setStatus(message: string, isError = false): void {
  const el = byId<HTMLElement>("status");
  el.textContent = message;
  el.classList.toggle("is-error", isError);
}

function clearFieldErrors(): void {
  for (const id of [
    "calc-error",
    "split-error",
    "merge-error",
    "exclude-error",
    "contains-error",
    "fit-error",
  ]) {
    const el = byId<HTMLElement>(id);
    el.hidden = true;
    el.textContent = "";
  }
}

function setFieldError(id: string, message: string): void {
  const el = byId<HTMLElement>(id);
  el.textContent = message;
  el.hidden = !message;
}

function errKey(code: string): MessageKey {
  const map: Record<string, MessageKey> = {
    empty: "errEmpty",
    bad_ip: "errBadIp",
    bad_prefix: "errBadPrefix",
    bad_mask: "errBadMask",
    bad_format: "errBadFormat",
    non_contiguous_mask: "errNonContiguous",
    prefix_not_longer: "errPrefixNotLonger",
    cannot_split: "errCannotSplit",
    too_many_subnets: "errTooManySubnets",
    count_not_power_of_two: "errCountNotPow2",
    bad_count: "errBadCount",
    too_many_lines: "errTooManyLines",
    overlap: "errOverlap",
    cannot_merge: "errCannotMerge",
    bad_ipv6: "errBadIpv6",
    bad_prefix_v6: "errBadPrefixV6",
    bad_hosts: "errBadHosts",
    too_many_hosts: "errTooManyHosts",
  };
  return map[code] ?? "errBadFormat";
}

async function copyText(text: string, okKey: "copied" | "shareCopied" = "copied"): Promise<void> {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    setStatus(t(state.locale, okKey), false);
  } catch {
    setStatus(t(state.locale, "copyError"), true);
  }
}

function classLabel(id: AddressClassId | Ipv6AddressClassId): string {
  const map: Record<string, MessageKey> = {
    private: "classPrivate",
    cgnat: "classCgnat",
    loopback: "classLoopback",
    link_local: "classLinkLocal",
    multicast: "classMulticast",
    documentation: "classDocumentation",
    unspecified: "classUnspecified",
    public: "classPublic",
    ula: "classUla",
    global: "classGlobal",
  };
  return t(state.locale, map[id] ?? "classPublic");
}

function bindLangMenu(): void {
  const langRoot = document.querySelector<HTMLDetailsElement>(".lang");
  if (!langRoot) return;
  document.addEventListener("click", (event) => {
    if (!langRoot.open) return;
    const target = event.target;
    if (target instanceof Node && !langRoot.contains(target)) langRoot.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && langRoot.open) langRoot.open = false;
  });
}

function applyChrome(): void {
  const L = state.locale;
  byId("heading").textContent = t(L, "heading");
  byId("lead").textContent = t(L, "lead");
  byId("tab-calc").textContent = t(L, "tabCalc");
  byId("tab-split").textContent = t(L, "tabSplit");
  byId("tab-merge").textContent = t(L, "tabMerge");
  byId("tab-exclude").textContent = t(L, "tabExclude");
  byId("tab-contains").textContent = t(L, "tabContains");
  byId("tab-fit").textContent = t(L, "tabFit");
  byId("calc-input-label").textContent = t(L, "inputLabel");
  byId("calc-mac-label").textContent = t(L, "labelMac");
  byId("calc-hint").textContent = t(L, "calcHint");
  byId<HTMLInputElement>("calc-input").placeholder = t(L, "inputPlaceholder");
  byId<HTMLInputElement>("calc-mac").placeholder = t(L, "macPlaceholder");
  byId("split-source-label").textContent = t(L, "splitSourceLabel");
  byId("split-mode-label").textContent = t(L, "splitModeLabel");
  byId("split-mode-prefix-label").textContent = t(L, "splitModePrefix");
  byId("split-mode-count-label").textContent = t(L, "splitModeCount");
  byId("target-prefix-label").textContent = t(L, "targetPrefixLabel");
  byId("subnet-count-label").textContent = t(L, "subnetCountLabel");
  byId("merge-input-label").textContent = t(L, "mergeInputLabel");
  byId("merge-hint").textContent = t(L, "mergeHint");
  byId("merge-smart-label").textContent = t(L, "mergeSmart");
  byId("merge-supernet-label").textContent = t(L, "mergeSupernet");
  byId("exclude-outer-label").textContent = t(L, "excludeOuterLabel");
  byId("exclude-holes-label").textContent = t(L, "excludeHolesLabel");
  byId("exclude-hint").textContent = t(L, "excludeHint");
  byId("contains-ip-label").textContent = t(L, "containsIpLabel");
  byId("contains-net-label").textContent = t(L, "containsNetLabel");
  byId("fit-hosts-label").textContent = t(L, "fitHostsLabel");
  byId("fit-hint").textContent = t(L, "fitHint");
  byId("label-cidr").textContent = t(L, "labelCidr");
  byId("label-network").textContent = t(L, "labelNetwork");
  byId("label-netmask").textContent = t(L, "labelNetmask");
  byId("label-wildcard").textContent = t(L, "labelWildcard");
  byId("label-broadcast").textContent = t(L, "labelBroadcast");
  byId("label-first").textContent = t(L, "labelFirstHost");
  byId("label-last").textContent = t(L, "labelLastHost");
  byId("label-total").textContent = t(L, "labelTotal");
  byId("label-usable").textContent = t(L, "labelUsable");
  byId("label-compressed").textContent = t(L, "labelCompressed");
  byId("label-expanded").textContent = t(L, "labelExpanded");
  byId("label-class").textContent = t(L, "labelClass");
  byId("label-binary").textContent = t(L, "labelBinary");
  byId("label-ptr").textContent = t(L, "labelPtr");
  byId("label-mapped").textContent = t(L, "labelMapped");
  byId("label-eui64").textContent = t(L, "labelEui64");
  byId("split-table-title").textContent = t(L, "splitTableTitle");
  byId("th-cidr").textContent = t(L, "labelCidr");
  byId("th-network").textContent = t(L, "labelNetwork");
  byId("th-broadcast").textContent = t(L, "labelBroadcast");
  byId("th-hosts").textContent = t(L, "labelUsable");
  byId("share").textContent = t(L, "share");
  byId("copy-table").textContent = t(L, "copy");
  byId("export-csv").textContent = t(L, "exportCsv");
  byId("export-json").textContent = t(L, "exportJson");
  byId("merge-diagnostics-title").textContent = t(L, "mergeDiagnostics");
  byId("snippets-label").textContent = t(L, "snippetsLabel");
  byId("snippets-copy").textContent = t(L, "copy");
  const kind = byId<HTMLSelectElement>("snippets-kind");
  kind.options[0].text = t(L, "snippetCisco");
  kind.options[1].text = t(L, "snippetMikrotik");
  kind.options[2].text = t(L, "snippetIptables");
  kind.options[3].text = t(L, "snippetNginx");
  kind.options[4].text = t(L, "snippetTerraform");
  for (const btn of document.querySelectorAll<HTMLButtonElement>(".btn-copy-field")) {
    btn.title = t(L, "copyField");
    btn.setAttribute("aria-label", t(L, "copyField"));
    btn.hidden = false;
  }
  const noscript = document.querySelector<HTMLElement>("[data-i18n='noscript']");
  if (noscript) noscript.textContent = t(L, "noscript");
}

function syncTabs(): void {
  for (const mode of MODES) {
    const tab = byId<HTMLButtonElement>(`tab-${mode}`);
    const pane = byId<HTMLElement>(`pane-${mode}`);
    const selected = state.mode === mode;
    tab.setAttribute("aria-selected", selected ? "true" : "false");
    pane.hidden = !selected;
  }
  byId("split-prefix-field").hidden = state.splitMode !== "prefix";
  byId("split-count-field").hidden = state.splitMode !== "count";
  byId<HTMLInputElement>("split-mode-prefix").checked = state.splitMode === "prefix";
  byId<HTMLInputElement>("split-mode-count").checked = state.splitMode === "count";
  byId<HTMLInputElement>("merge-smart").checked = state.mergeSmart;
  byId<HTMLInputElement>("merge-supernet").checked = state.mergeSupernet;
  byId<HTMLInputElement>("merge-supernet").disabled = !state.mergeSmart;
}

function syncUrl(): void {
  const url = new URL(window.location.href);
  url.searchParams.set("mode", state.mode);
  for (const key of [
    "cidr",
    "n",
    "prefix",
    "list",
    "ip",
    "net",
    "split",
    "smode",
    "hosts",
    "smart",
    "supernet",
    "outer",
    "holes",
    "mac",
  ]) {
    url.searchParams.delete(key);
  }
  if (state.mode === "calc") {
    url.searchParams.set("cidr", state.calcInput.trim());
    if (state.calcMac.trim()) url.searchParams.set("mac", state.calcMac.trim());
  } else if (state.mode === "split") {
    url.searchParams.set("cidr", state.splitSource.trim());
    url.searchParams.set("smode", state.splitMode);
    if (state.splitMode === "prefix") url.searchParams.set("prefix", state.splitPrefix.trim());
    else url.searchParams.set("n", state.splitCount.trim());
  } else if (state.mode === "merge") {
    url.searchParams.set("list", state.mergeInput.trim());
    if (state.mergeSmart) url.searchParams.set("smart", "1");
    if (state.mergeSupernet) url.searchParams.set("supernet", "1");
  } else if (state.mode === "exclude") {
    url.searchParams.set("outer", state.excludeOuter.trim());
    url.searchParams.set("holes", state.excludeHoles.trim());
  } else if (state.mode === "contains") {
    url.searchParams.set("ip", state.containsIp.trim());
    url.searchParams.set("net", state.containsNet.trim());
  } else {
    url.searchParams.set("hosts", state.fitHosts.trim());
  }
  history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

function hideAllResultPanels(): void {
  byId("calc-grid").hidden = true;
  byId("split-table-wrap").hidden = true;
  byId("merge-result").hidden = true;
  byId("contains-result").hidden = true;
  byId("merge-diagnostics").hidden = true;
  byId("snippets-panel").hidden = true;
  byId("split-summary").hidden = true;
  byId("contains-result").classList.remove("is-ok", "is-no");
  byId("contains-answer").textContent = "";
  byId("contains-detail").textContent = "";
  byId("merge-result").textContent = "";
  byId("merge-diagnostics-list").innerHTML = "";
  byId<HTMLTableSectionElement>("split-tbody").innerHTML = "";
  byId("snippets-out").textContent = "";
  state.snippetCidrs = [];
  for (const id of [
    "row-expanded",
    "row-class",
    "row-binary",
    "row-ptr",
    "row-mapped",
    "row-eui64",
  ]) {
    byId(id).hidden = true;
  }
}

function hideResults(): void {
  hideAllResultPanels();
  byId("result-block").hidden = true;
  state.copyPlain = null;
  state.exportData = null;
}

function setText(id: string, value: string): void {
  byId(id).textContent = value;
}

function showSnippets(cidrs: string[]): void {
  state.snippetCidrs = cidrs;
  if (cidrs.length === 0) {
    byId("snippets-panel").hidden = true;
    return;
  }
  byId("snippets-panel").hidden = false;
  byId("snippets-out").textContent = buildSnippet(state.snippetKind, cidrs);
}

function fillCalcGrid(info: NetworkInfo): void {
  for (const id of ["row-netmask", "row-wildcard", "row-broadcast", "row-usable"]) {
    byId(id).hidden = false;
  }
  byId("row-compressed").hidden = true;
  setText("val-cidr", info.cidr);
  setText("val-network", info.network);
  setText("val-netmask", info.netmask);
  setText("val-wildcard", info.wildcard);
  setText("val-broadcast", info.broadcast);
  setText("val-first", info.firstHost);
  setText("val-last", info.lastHost);
  setText("val-total", String(info.totalAddresses));
  setText("val-usable", String(info.usableHosts));
}

function fillIpv4Analytics(info: NetworkInfo, hostIp: number): void {
  const klass = classifyIpv4(hostIp);
  byId("row-class").hidden = false;
  setText("val-class", classLabel(klass));
  const bin = formatBinaryIpv4(hostIp, info.prefix);
  byId("row-binary").hidden = false;
  byId("val-binary").innerHTML =
    `<span class="bin-net">${bin.net}</span><span class="bin-host">${bin.host}</span>`;
  byId("row-ptr").hidden = false;
  setText("val-ptr", reverseDnsIpv4(hostIp));
  byId("row-mapped").hidden = false;
  setText("val-mapped", ipv4MappedIpv6(hostIp));
  byId("row-expanded").hidden = true;
  byId("row-eui64").hidden = true;
}

function fillIpv6Grid(info: Ipv6Info, address: bigint): void {
  for (const id of ["row-netmask", "row-wildcard", "row-broadcast", "row-usable"]) {
    byId(id).hidden = true;
  }
  byId("row-compressed").hidden = false;
  byId("row-binary").hidden = true;
  byId("row-mapped").hidden = true;
  setText("val-cidr", info.cidr);
  setText("val-network", info.network);
  setText("val-first", info.firstAddress);
  setText("val-last", info.lastAddress);
  setText("val-total", info.totalAddresses);
  setText("val-compressed", info.compressed);
  byId("row-expanded").hidden = false;
  setText("val-expanded", formatIpv6Expanded(address));
  byId("row-class").hidden = false;
  setText("val-class", classLabel(classifyIpv6(address)));
  byId("row-ptr").hidden = false;
  setText("val-ptr", reverseDnsIpv6(address));
  const eui = state.calcMac.trim() ? formatEui64(state.calcMac) : null;
  if (info.prefix === 64 && eui) {
    byId("row-eui64").hidden = false;
    const hextets = formatIpv6Expanded(address & ~((1n << 64n) - 1n))
      .split(":")
      .slice(0, 4)
      .join(":");
    setText("val-eui64", `${hextets}:${eui}`);
  } else {
    byId("row-eui64").hidden = true;
  }
}

function ipv6Plain(info: Ipv6Info): string {
  return [
    `CIDR: ${info.cidr}`,
    `Network: ${info.network}`,
    `First address: ${info.firstAddress}`,
    `Last address: ${info.lastAddress}`,
    `Addresses: ${info.totalAddresses}`,
    `Compressed: ${info.compressed}`,
  ].join("\n");
}

function showResultShell(title: string): void {
  hideAllResultPanels();
  byId("result-block").hidden = false;
  byId("result-title").textContent = title;
}

function renderCalc(): void {
  clearFieldErrors();
  if (state.calcInput.includes(":")) {
    const parsed = parseIpv6(state.calcInput);
    if (!parsed.ok) {
      hideResults();
      if (state.calcInput.trim()) {
        const msg = t(state.locale, errKey(parsed.error));
        setFieldError("calc-error", msg);
        setStatus(msg, true);
      } else setStatus("");
      return;
    }
    const info = describeIpv6(parsed.network);
    showResultShell(t(state.locale, "labelCidr"));
    byId("calc-grid").hidden = false;
    fillIpv6Grid(info, parsed.address);
    state.copyPlain = ipv6Plain(info);
    state.exportData = { name: "cidrkit-calc-ipv6", rows: [{ ...info }] };
    showSnippets([info.cidr]);
    setStatus("");
    return;
  }
  const parsed = parseIpv4(state.calcInput);
  if (!parsed.ok) {
    hideResults();
    if (state.calcInput.trim()) {
      const msg = t(state.locale, errKey(parsed.error));
      setFieldError("calc-error", msg);
      setStatus(msg, true);
    } else setStatus("");
    return;
  }
  const info = describeNetwork(parsed.network);
  showResultShell(t(state.locale, "labelCidr"));
  byId("calc-grid").hidden = false;
  fillCalcGrid(info);
  const hostIp = parseIpv4(state.calcInput.trim().split(/[\s/]/)[0]);
  const ipInt = hostIp.ok ? hostIp.network.network : parsed.network.network;
  fillIpv4Analytics(info, ipInt);
  state.copyPlain = formatNetworkTable(info);
  state.exportData = { name: "cidrkit-calc-ipv4", rows: [{ ...info }] };
  showSnippets([info.cidr]);
  setStatus("");
}

function renderSplit(): void {
  clearFieldErrors();
  if (state.splitSource.includes(":")) {
    const parsed = parseIpv6(state.splitSource);
    if (!parsed.ok) {
      hideResults();
      if (state.splitSource.trim()) {
        const msg = t(state.locale, errKey(parsed.error));
        setFieldError("split-error", msg);
        setStatus(msg, true);
      } else setStatus("");
      return;
    }
    const result =
      state.splitMode === "prefix"
        ? splitIpv6ByPrefix(parsed.network, Number(state.splitPrefix.trim()))
        : splitIpv6ByCount(parsed.network, Number(state.splitCount.trim()));
    if (!result.ok) {
      hideResults();
      const msg = t(state.locale, errKey(result.error));
      setFieldError("split-error", msg);
      setStatus(msg, true);
      return;
    }
    showResultShell(t(state.locale, "splitTableTitle"));
    const tbody = byId<HTMLTableSectionElement>("split-tbody");
    tbody.innerHTML = "";
    const lines: string[] = [];
    const rows: ExportRow[] = [];
    result.subnets.forEach((net, index) => {
      const info = describeIpv6(net);
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${index + 1}</td><td>${info.cidr}</td><td>${info.network}</td><td>${info.lastAddress}</td><td>${info.totalAddresses}</td>`;
      tbody.appendChild(tr);
      lines.push(info.cidr);
      rows.push({
        index: index + 1,
        cidr: info.cidr,
        network: info.network,
        lastAddress: info.lastAddress,
        totalAddresses: info.totalAddresses,
      });
    });
    byId("split-table-wrap").hidden = false;
    const summary = byId("split-summary");
    summary.hidden = !result.summary.truncated;
    summary.textContent = result.summary.truncated
      ? `${t(state.locale, "splitSummary")}: ${result.summary.totalCount}; ${result.summary.firstCidr} … ${result.summary.lastCidr}`
      : "";
    state.copyPlain = lines.join("\n");
    state.exportData = {
      name: "cidrkit-split-ipv6",
      rows: result.summary.truncated
        ? rows.concat({
            summary: true,
            totalCount: result.summary.totalCount,
            firstCidr: result.summary.firstCidr,
            lastCidr: result.summary.lastCidr,
          })
        : rows,
    };
    showSnippets(lines);
    setStatus("");
    return;
  }
  const parsed = parseIpv4(state.splitSource);
  if (!parsed.ok) {
    hideResults();
    if (state.splitSource.trim()) {
      const msg = t(state.locale, errKey(parsed.error));
      setFieldError("split-error", msg);
      setStatus(msg, true);
    } else setStatus("");
    return;
  }
  const result =
    state.splitMode === "prefix"
      ? splitByPrefix(parsed.network, Number(state.splitPrefix.trim()))
      : splitByCount(parsed.network, Number(state.splitCount.trim()));
  if (!result.ok) {
    hideResults();
    const msg = t(state.locale, errKey(result.error));
    setFieldError("split-error", msg);
    setStatus(msg, true);
    return;
  }
  showResultShell(t(state.locale, "splitTableTitle"));
  const tbody = byId<HTMLTableSectionElement>("split-tbody");
  tbody.innerHTML = "";
  const lines: string[] = [];
  const rows: ExportRow[] = [];
  result.subnets.forEach((net, index) => {
    const info = describeNetwork(net);
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${index + 1}</td><td>${info.cidr}</td><td>${info.network}</td><td>${info.broadcast}</td><td>${info.usableHosts}</td>`;
    tbody.appendChild(tr);
    lines.push(info.cidr);
    rows.push({
      index: index + 1,
      cidr: info.cidr,
      network: info.network,
      broadcast: info.broadcast,
      usableHosts: info.usableHosts,
    });
  });
  byId("split-table-wrap").hidden = false;
  const summary = byId("split-summary");
  summary.hidden = !result.summary.truncated;
  summary.textContent = result.summary.truncated
    ? `${t(state.locale, "splitSummary")}: ${result.summary.totalCount}; ${result.summary.firstCidr} … ${result.summary.lastCidr}`
    : "";
  state.copyPlain = lines.join("\n");
  state.exportData = {
    name: "cidrkit-split",
    rows: result.summary.truncated
      ? rows.concat({
          summary: true,
          totalCount: result.summary.totalCount,
          firstCidr: result.summary.firstCidr,
          lastCidr: result.summary.lastCidr,
        })
      : rows,
  };
  showSnippets(lines);
  setStatus("");
}

function renderMerge(): void {
  clearFieldErrors();
  const listed = parseMergeList(state.mergeInput);
  if (!listed.ok) {
    hideResults();
    if (state.mergeInput.trim()) {
      const msg = t(state.locale, errKey(listed.error));
      setFieldError("merge-error", msg);
      setStatus(msg, true);
    } else setStatus("");
    return;
  }
  if (!("networks" in listed)) return;
  const summarized = state.mergeSmart
    ? smartSummarize(listed.networks, { allowSupernet: state.mergeSupernet })
    : summarizeNetworks(listed.networks);
  if (!summarized.ok) {
    hideResults();
    const msg = t(state.locale, errKey(summarized.error));
    setFieldError("merge-error", msg);
    setStatus(msg, true);
    return;
  }
  const cidrs = summarized.networks.map((net) => describeNetwork(net).cidr);
  showResultShell(t(state.locale, "mergeResultTitle"));
  if (summarized.networks.length === 1) {
    const info = describeNetwork(summarized.networks[0]);
    byId("calc-grid").hidden = false;
    fillCalcGrid(info);
    byId("merge-result").hidden = false;
    byId("merge-result").textContent = info.cidr;
    state.copyPlain = formatNetworkTable(info);
  } else {
    byId("merge-result").hidden = false;
    byId("merge-result").textContent = cidrs.join("\n");
    state.copyPlain = cidrs.join("\n");
  }
  const wasted =
    "wastedAddresses" in summarized &&
    typeof summarized.wastedAddresses === "number" &&
    summarized.wastedAddresses > 0
      ? summarized.wastedAddresses
      : 0;
  if (summarized.diagnostics.length > 0 || wasted > 0) {
    const box = byId("merge-diagnostics");
    const list = byId<HTMLUListElement>("merge-diagnostics-list");
    box.hidden = false;
    if (wasted > 0) {
      const li = document.createElement("li");
      li.textContent = `${t(state.locale, "mergeWasted")}: ${wasted}`;
      list.appendChild(li);
    }
    for (const diagnostic of summarized.diagnostics) {
      const key: MessageKey =
        diagnostic.reason === "gap"
          ? "diagGap"
          : diagnostic.reason === "different_size"
            ? "diagDifferentSize"
            : "diagNotAligned";
      const li = document.createElement("li");
      li.textContent = `${diagnostic.left} + ${diagnostic.right}: ${t(state.locale, key)}`;
      list.appendChild(li);
    }
  }
  state.exportData = {
    name: "cidrkit-merge",
    rows: [
      ...summarized.networks.map((net) => {
        const info = describeNetwork(net);
        return { type: "network", cidr: info.cidr, network: info.network, prefix: info.prefix };
      }),
      ...summarized.diagnostics.map((diagnostic) => ({
        type: "diagnostic",
        left: diagnostic.left,
        right: diagnostic.right,
        reason: diagnostic.reason,
      })),
      ...(wasted > 0 ? [{ type: "wasted", wastedAddresses: wasted }] : []),
    ],
  };
  showSnippets(cidrs);
  setStatus("");
}

function renderExclude(): void {
  clearFieldErrors();
  const outer = parseIpv4(state.excludeOuter);
  if (!outer.ok) {
    hideResults();
    if (state.excludeOuter.trim()) {
      const msg = t(state.locale, errKey(outer.error));
      setFieldError("exclude-error", msg);
      setStatus(msg, true);
    } else setStatus("");
    return;
  }
  const holesListed = parseMergeList(state.excludeHoles);
  if (!holesListed.ok) {
    hideResults();
    if (state.excludeHoles.trim()) {
      const msg = t(state.locale, errKey(holesListed.error));
      setFieldError("exclude-error", msg);
      setStatus(msg, true);
    } else setStatus("");
    return;
  }
  if (!("networks" in holesListed)) return;
  const remaining = excludeNetworks(outer.network, holesListed.networks);
  const cidrs = remaining.map((net) => describeNetwork(net).cidr);
  showResultShell(t(state.locale, "tabExclude"));
  byId("merge-result").hidden = false;
  byId("merge-result").textContent = cidrs.length ? cidrs.join("\n") : "∅";
  state.copyPlain = cidrs.join("\n");
  state.exportData = {
    name: "cidrkit-exclude",
    rows: remaining.map((net) => {
      const info = describeNetwork(net);
      return { cidr: info.cidr, network: info.network, prefix: info.prefix };
    }),
  };
  showSnippets(cidrs);
  setStatus("");
}

function renderContains(): void {
  clearFieldErrors();
  if (state.containsNet.includes(":") || state.containsIp.includes(":")) {
    const net = parseIpv6(state.containsNet);
    if (!net.ok) {
      hideResults();
      if (state.containsNet.trim()) {
        const msg = t(state.locale, errKey(net.error));
        setFieldError("contains-error", msg);
        setStatus(msg, true);
      } else setStatus("");
      return;
    }
    const check = containsIpv6(net.network, state.containsIp);
    if (!check.ok) {
      hideResults();
      const msg = t(state.locale, errKey(check.error));
      setFieldError("contains-error", msg);
      setStatus(msg, true);
      return;
    }
    const info = describeIpv6(net.network);
    showResultShell(t(state.locale, "tabContains"));
    const box = byId("contains-result");
    box.hidden = false;
    box.classList.toggle("is-ok", check.inside);
    box.classList.toggle("is-no", !check.inside);
    byId("contains-answer").textContent = check.inside
      ? t(state.locale, "containsYes")
      : t(state.locale, "containsNo");
    const mark = check.inside ? "∈" : "∉";
    byId("contains-detail").textContent = `${check.address} ${mark} ${info.cidr}`;
    state.copyPlain = `${check.address} ${mark} ${info.cidr}`;
    state.exportData = {
      name: "cidrkit-contains-ipv6",
      rows: [{ address: check.address, cidr: info.cidr, inside: check.inside }],
    };
    showSnippets([info.cidr]);
    setStatus("");
    return;
  }
  const net = parseIpv4(state.containsNet);
  if (!net.ok) {
    hideResults();
    if (state.containsNet.trim()) {
      const msg = t(state.locale, errKey(net.error));
      setFieldError("contains-error", msg);
      setStatus(msg, true);
    } else setStatus("");
    return;
  }
  const check = containsIp(net.network, state.containsIp);
  if (!check.ok) {
    hideResults();
    const msg = t(state.locale, errKey(check.error));
    setFieldError("contains-error", msg);
    setStatus(msg, true);
    return;
  }
  if (!("inside" in check)) return;
  const info = describeNetwork(net.network);
  showResultShell(t(state.locale, "tabContains"));
  const box = byId("contains-result");
  box.hidden = false;
  box.classList.toggle("is-ok", check.inside);
  box.classList.toggle("is-no", !check.inside);
  byId("contains-answer").textContent = check.inside
    ? t(state.locale, "containsYes")
    : t(state.locale, "containsNo");
  const mark = check.inside ? "∈" : "∉";
  byId("contains-detail").textContent = `${check.ip} ${mark} ${info.cidr}`;
  state.copyPlain = `${check.ip} ${mark} ${info.cidr}`;
  state.exportData = {
    name: "cidrkit-contains-ipv4",
    rows: [{ address: check.ip, cidr: info.cidr, inside: check.inside }],
  };
  showSnippets([info.cidr]);
  setStatus("");
}

function renderFit(): void {
  clearFieldErrors();
  const result = fitHosts(Number(state.fitHosts.trim()));
  if (!result.ok) {
    hideResults();
    if (state.fitHosts.trim()) {
      const msg = t(state.locale, errKey(result.error));
      setFieldError("fit-error", msg);
      setStatus(msg, true);
    } else setStatus("");
    return;
  }
  const info = describeNetwork(result.network);
  showResultShell(t(state.locale, "fitResultTitle"));
  byId("calc-grid").hidden = false;
  fillCalcGrid(info);
  byId("merge-result").hidden = false;
  byId("merge-result").textContent = `${t(state.locale, "labelPrefix")}: /${result.prefix}`;
  state.copyPlain = [
    `${t(state.locale, "labelRequestedHosts")}: ${result.requestedHosts}`,
    `${t(state.locale, "labelPrefix")}: /${result.prefix}`,
    `${t(state.locale, "labelUsable")}: ${result.usableHosts}`,
    `${t(state.locale, "fitResultTitle")}: ${info.cidr}`,
  ].join("\n");
  state.exportData = {
    name: "cidrkit-fit-hosts",
    rows: [{
      requestedHosts: result.requestedHosts,
      prefix: result.prefix,
      usableHosts: result.usableHosts,
      totalAddresses: result.totalAddresses,
      exampleCidr: info.cidr,
    }],
  };
  showSnippets([info.cidr]);
  setStatus("");
}

function render(): void {
  syncTabs();
  if (state.mode === "calc") renderCalc();
  else if (state.mode === "split") renderSplit();
  else if (state.mode === "merge") renderMerge();
  else if (state.mode === "exclude") renderExclude();
  else if (state.mode === "contains") renderContains();
  else renderFit();
  syncUrl();
}

function readUrl(): void {
  const url = new URL(window.location.href);
  const mode = url.searchParams.get("mode");
  if (mode && (MODES as string[]).includes(mode)) state.mode = mode as Mode;
  const cidr = url.searchParams.get("cidr");
  if (cidr) {
    state.calcInput = cidr;
    state.splitSource = cidr;
  }
  const mac = url.searchParams.get("mac");
  if (mac) state.calcMac = mac;
  const smode = url.searchParams.get("smode");
  if (smode === "prefix" || smode === "count") state.splitMode = smode;
  const prefix = url.searchParams.get("prefix");
  if (prefix) state.splitPrefix = prefix;
  const n = url.searchParams.get("n");
  if (n) state.splitCount = n;
  const list = url.searchParams.get("list");
  if (list) state.mergeInput = list;
  if (url.searchParams.has("smart")) state.mergeSmart = url.searchParams.get("smart") !== "0";
  else if (url.searchParams.get("mode") === "merge") state.mergeSmart = true;
  state.mergeSupernet = url.searchParams.get("supernet") === "1";
  const outer = url.searchParams.get("outer");
  if (outer) state.excludeOuter = outer;
  const holes = url.searchParams.get("holes");
  if (holes) state.excludeHoles = holes;
  const ip = url.searchParams.get("ip");
  if (ip) state.containsIp = ip;
  const net = url.searchParams.get("net");
  if (net) state.containsNet = net;
  const hosts = url.searchParams.get("hosts");
  if (hosts) state.fitHosts = hosts;
}

function downloadResult(format: "csv" | "json"): void {
  if (!state.exportData) return;
  const { name, rows } = state.exportData;
  let content: string;
  let type: string;
  if (format === "json") {
    content = JSON.stringify({ result: rows }, null, 2);
    type = "application/json";
  } else {
    const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
    const escape = (value: ExportValue | undefined): string => {
      const text = value === undefined ? "" : String(value);
      return `"${text.replaceAll('"', '""')}"`;
    };
    content = [
      headers.map(escape).join(","),
      ...rows.map((row) => headers.map((header) => escape(row[header])).join(",")),
    ].join("\r\n");
    type = "text/csv";
  }
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${name}.${format}`;
  anchor.click();
  URL.revokeObjectURL(url);
  setStatus(t(state.locale, "exported"));
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

function bindInputs(): void {
  byId<HTMLInputElement>("calc-input").value = state.calcInput;
  byId<HTMLInputElement>("calc-mac").value = state.calcMac;
  byId<HTMLInputElement>("split-source").value = state.splitSource;
  byId<HTMLInputElement>("split-prefix").value = state.splitPrefix;
  byId<HTMLInputElement>("split-count").value = state.splitCount;
  byId<HTMLTextAreaElement>("merge-input").value = state.mergeInput;
  byId<HTMLInputElement>("exclude-outer").value = state.excludeOuter;
  byId<HTMLTextAreaElement>("exclude-holes").value = state.excludeHoles;
  byId<HTMLInputElement>("contains-ip").value = state.containsIp;
  byId<HTMLInputElement>("contains-net").value = state.containsNet;
  byId<HTMLInputElement>("fit-hosts").value = state.fitHosts;

  for (const mode of MODES) {
    byId(`tab-${mode}`).addEventListener("click", () => {
      state.mode = mode;
      clearFieldErrors();
      setStatus("");
      hideResults();
      render();
    });
  }
  byId<HTMLInputElement>("calc-input").addEventListener("input", (e) => {
    state.calcInput = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLInputElement>("calc-mac").addEventListener("input", (e) => {
    state.calcMac = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLInputElement>("split-source").addEventListener("input", (e) => {
    state.splitSource = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLInputElement>("split-prefix").addEventListener("input", (e) => {
    state.splitPrefix = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLInputElement>("split-count").addEventListener("input", (e) => {
    state.splitCount = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLTextAreaElement>("merge-input").addEventListener("input", (e) => {
    state.mergeInput = (e.target as HTMLTextAreaElement).value;
    render();
  });
  byId<HTMLInputElement>("merge-smart").addEventListener("change", (e) => {
    state.mergeSmart = (e.target as HTMLInputElement).checked;
    if (!state.mergeSmart) state.mergeSupernet = false;
    render();
  });
  byId<HTMLInputElement>("merge-supernet").addEventListener("change", (e) => {
    state.mergeSupernet = (e.target as HTMLInputElement).checked;
    render();
  });
  byId<HTMLInputElement>("exclude-outer").addEventListener("input", (e) => {
    state.excludeOuter = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLTextAreaElement>("exclude-holes").addEventListener("input", (e) => {
    state.excludeHoles = (e.target as HTMLTextAreaElement).value;
    render();
  });
  byId<HTMLInputElement>("contains-ip").addEventListener("input", (e) => {
    state.containsIp = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLInputElement>("contains-net").addEventListener("input", (e) => {
    state.containsNet = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLInputElement>("fit-hosts").addEventListener("input", (e) => {
    state.fitHosts = (e.target as HTMLInputElement).value;
    render();
  });
  byId<HTMLInputElement>("split-mode-prefix").addEventListener("change", () => {
    state.splitMode = "prefix";
    render();
  });
  byId<HTMLInputElement>("split-mode-count").addEventListener("change", () => {
    state.splitMode = "count";
    render();
  });
  byId<HTMLSelectElement>("snippets-kind").addEventListener("change", (e) => {
    state.snippetKind = (e.target as HTMLSelectElement).value as SnippetKind;
    if (state.snippetCidrs.length) {
      byId("snippets-out").textContent = buildSnippet(state.snippetKind, state.snippetCidrs);
    }
  });
  byId("snippets-copy").addEventListener("click", () => {
    void copyText(byId("snippets-out").textContent ?? "");
  });
  for (const btn of document.querySelectorAll<HTMLButtonElement>(".btn-copy-field")) {
    btn.addEventListener("click", () => {
      const target = btn.dataset.copyTarget;
      if (!target) return;
      const el = document.getElementById(target);
      void copyText(el?.textContent ?? "");
    });
  }
  byId("copy-table").addEventListener("click", () => {
    void copyText(state.copyPlain ?? "");
  });
  byId("share").addEventListener("click", () => {
    void copyText(window.location.href, "shareCopied");
  });
  byId("export-csv").addEventListener("click", () => downloadResult("csv"));
  byId("export-json").addEventListener("click", () => downloadResult("json"));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setStatus("");
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      byId("share").focus();
      return;
    }
    if (isTypingTarget(event.target)) return;
    if (event.key >= "1" && event.key <= "6") {
      const index = Number(event.key) - 1;
      if (MODES[index]) {
        state.mode = MODES[index];
        clearFieldErrors();
        setStatus("");
        hideResults();
        render();
      }
    }
  });
}

function boot(): void {
  state.locale = detectLocale();
  readUrl();
  applyChrome();
  bindLangMenu();
  bindInputs();
  render();
  void registerServiceWorker();
}

boot();
