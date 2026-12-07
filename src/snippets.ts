export type SnippetKind = "cisco" | "mikrotik" | "iptables" | "nginx" | "terraform";

export function wildcardFromPrefix(prefix: number): string {
  if (prefix <= 0) return "255.255.255.255";
  if (prefix >= 32) return "0.0.0.0";
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  const wild = (~mask) >>> 0;
  return `${(wild >>> 24) & 255}.${(wild >>> 16) & 255}.${(wild >>> 8) & 255}.${wild & 255}`;
}

export function snippetCiscoAcl(cidr: string): string {
  const [net, prefixText] = cidr.split("/");
  const prefix = Number(prefixText);
  return `permit ip ${net} ${wildcardFromPrefix(prefix)}`;
}

export function snippetMikrotik(cidr: string): string {
  return `/ip firewall address-list add list=cidrkit address=${cidr}`;
}

export function snippetIptables(cidr: string): string {
  return `-s ${cidr}`;
}

export function snippetNginx(cidr: string): string {
  return `allow ${cidr};`;
}

export function snippetTerraform(cidr: string, newBits = 4): string {
  return `cidrsubnet("${cidr}", ${newBits}, 0)`;
}

export function snippetTerraformList(cidrs: string[]): string {
  return `[${cidrs.map((c) => `"${c}"`).join(", ")}]`;
}

export function buildSnippet(kind: SnippetKind, cidrs: string[]): string {
  if (cidrs.length === 0) return "";
  switch (kind) {
    case "cisco":
      return cidrs.map(snippetCiscoAcl).join("\n");
    case "mikrotik":
      return cidrs.map(snippetMikrotik).join("\n");
    case "iptables":
      return cidrs.map(snippetIptables).join("\n");
    case "nginx":
      return cidrs.map(snippetNginx).join("\n");
    case "terraform":
      return cidrs.length === 1
        ? snippetTerraform(cidrs[0])
        : snippetTerraformList(cidrs);
    default:
      return "";
  }
}
