export const VOLUME_UNITS = [
  "B",
  "KiB",
  "MiB",
  "GiB",
  "TiB",
  "PiB",
  "KB",
  "MB",
  "GB",
  "TB",
  "PB",
] as const;

export const SPEED_UNITS = [
  "bit",
  "kbit",
  "Mbit",
  "Gbit",
  "Tbit",
  "Pbit",
] as const;

export const UNIT_IDS = [...VOLUME_UNITS, ...SPEED_UNITS] as const;

export type VolumeUnit = (typeof VOLUME_UNITS)[number];
export type SpeedUnit = (typeof SPEED_UNITS)[number];
export type UnitId = (typeof UNIT_IDS)[number];
export type ConvertTab = "volume" | "speed" | "transfer";
/** How KB/MB/GB/TB/PB are scaled. KiB…PiB are always 1024. */
export type VolumeBase = "binary" | "decimal";

const IEC = {
  KiB: 8 * 1024,
  MiB: 8 * 1024 ** 2,
  GiB: 8 * 1024 ** 3,
  TiB: 8 * 1024 ** 4,
  PiB: 8 * 1024 ** 5,
} as const;

function jedecOrSi(base: VolumeBase): Record<"KB" | "MB" | "GB" | "TB" | "PB", number> {
  const step = base === "binary" ? 1024 : 1000;
  return {
    KB: 8 * step,
    MB: 8 * step ** 2,
    GB: 8 * step ** 3,
    TB: 8 * step ** 4,
    PB: 8 * step ** 5,
  };
}

export function bitsPerUnit(unit: UnitId, volumeBase: VolumeBase = "binary"): number {
  if (unit === "bit") return 1;
  if (unit === "B") return 8;
  if (unit === "kbit") return 1_000;
  if (unit === "Mbit") return 1_000_000;
  if (unit === "Gbit") return 1_000_000_000;
  if (unit === "Tbit") return 1_000_000_000_000;
  if (unit === "Pbit") return 1_000_000_000_000_000;
  if (unit in IEC) return IEC[unit as keyof typeof IEC];
  return jedecOrSi(volumeBase)[unit as "KB" | "MB" | "GB" | "TB" | "PB"];
}

export function isUnitId(value: string): value is UnitId {
  return (UNIT_IDS as readonly string[]).includes(value);
}

export function isVolumeUnit(value: string): value is VolumeUnit {
  return (VOLUME_UNITS as readonly string[]).includes(value);
}

export function isSpeedUnit(value: string): value is SpeedUnit {
  return (SPEED_UNITS as readonly string[]).includes(value);
}

export function unitsForTab(tab: ConvertTab): readonly UnitId[] {
  if (tab === "speed") return SPEED_UNITS;
  return VOLUME_UNITS;
}

export function tabForUnit(unit: UnitId): ConvertTab {
  return isVolumeUnit(unit) ? "volume" : "speed";
}

/** Parse user input: trim, drop thousand spaces, comma→dot, finite ≥ 0. */
export function parseAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withoutSpaces = trimmed.replace(/[\s\u00a0\u202f]/g, "");
  if (!withoutSpaces) return null;
  const normalized = withoutSpaces.replace(",", ".");
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function convertAmount(
  value: number,
  from: UnitId,
  to: UnitId,
  volumeBase: VolumeBase = "binary",
): number {
  return (value * bitsPerUnit(from, volumeBase)) / bitsPerUnit(to, volumeBase);
}

/** Plain amount for copy / math checks (no thousand separators). */
export function formatAmount(value: number): string {
  if (Object.is(value, -0) || value === 0) return "0";
  if (!Number.isFinite(value)) return "";

  const abs = Math.abs(value);
  let digits: number;
  if (abs >= 1e15) digits = 0;
  else if (abs >= 1) digits = 12;
  else digits = Math.min(18, Math.max(12, Math.ceil(-Math.log10(abs)) + 8));

  let s = value.toFixed(digits);
  if (s.includes(".")) {
    s = s.replace(/\.?0+$/, "");
  }
  if (s === "-0") return "0";
  return s;
}

/** Display amount with spaces as thousand separators in the integer part. */
export function formatAmountGrouped(value: number): string {
  const plain = formatAmount(value);
  if (!plain) return "";
  const neg = plain.startsWith("-");
  const body = neg ? plain.slice(1) : plain;
  const [intPart, frac] = body.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const out = frac !== undefined ? `${grouped}.${frac}` : grouped;
  return neg ? `-${out}` : out;
}

export function formatResultDisplay(
  value: number,
  from: UnitId,
  to: UnitId,
  labels: Record<UnitId, string>,
  volumeBase: VolumeBase = "binary",
): string {
  const out = convertAmount(value, from, to, volumeBase);
  return `${formatAmountGrouped(out)} ${labels[to]}`;
}

/** Copy payload: plain digits only (no spaces, no unit). */
export function formatResultCopy(
  value: number,
  from: UnitId,
  to: UnitId,
  volumeBase: VolumeBase = "binary",
): string {
  return formatAmount(convertAmount(value, from, to, volumeBase));
}

export function formatFormula(
  value: number,
  from: UnitId,
  to: UnitId,
  labels: Record<UnitId, string>,
  volumeBase: VolumeBase = "binary",
): string {
  const fromBits = bitsPerUnit(from, volumeBase);
  const toBits = bitsPerUnit(to, volumeBase);
  const out = convertAmount(value, from, to, volumeBase);
  return `${formatAmountGrouped(value)} ${labels[from]} × (${formatAmountGrouped(fromBits)} bit / ${formatAmountGrouped(toBits)} bit) = ${formatAmountGrouped(out)} ${labels[to]}`;
}

export type DurationParts = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
};

export function splitDuration(totalSeconds: number): DurationParts {
  const sec = Math.max(0, totalSeconds);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  return { days, hours, minutes, seconds, totalSeconds: sec };
}

export type TransferResult = {
  seconds: number;
  effectiveRateBitsPerSec: number;
  bitsPerDay: number;
  /** Channel bits/s needed to finish in `targetSeconds` with same overhead. */
  rateForTargetBitsPerSec: number | null;
};

/**
 * Transfer math: size and rate in bits; overheadPercent reduces useful throughput
 * (e.g. 8 → effective = rate × 0.92).
 */
export function computeTransfer(
  sizeBits: number,
  rateBitsPerSec: number,
  overheadPercent: number,
  targetSeconds: number | null = null,
): TransferResult | null {
  if (!(sizeBits >= 0) || !(rateBitsPerSec > 0)) return null;
  const oh = Math.min(95, Math.max(0, overheadPercent));
  const factor = 1 - oh / 100;
  if (factor <= 0) return null;
  const effective = rateBitsPerSec * factor;
  const seconds = sizeBits / effective;
  const bitsPerDay = effective * 86400;
  const rateForTargetBitsPerSec =
    targetSeconds !== null && targetSeconds > 0
      ? sizeBits / (targetSeconds * factor)
      : null;
  return {
    seconds,
    effectiveRateBitsPerSec: effective,
    bitsPerDay,
    rateForTargetBitsPerSec,
  };
}

export function parsePasteQuantity(
  raw: string,
): { value: number; unit: UnitId } | null {
  const trimmed = raw.trim();
  const m = trimmed.match(
    /^([\d\s\u00a0\u202f]+(?:[.,]\d+)?(?:e[+-]?\d+)?)\s*([A-Za-zА-Яа-я]+)$/u,
  );
  if (!m) return null;
  const value = parseAmount(m[1]);
  if (value === null) return null;
  const unitRaw = m[2];
  const map: Record<string, UnitId> = {
    b: "bit",
    bit: "bit",
    bits: "bit",
    B: "B",
    byte: "B",
    bytes: "B",
    KB: "KB",
    KiB: "KiB",
    MB: "MB",
    MiB: "MiB",
    GB: "GB",
    GiB: "GiB",
    TB: "TB",
    TiB: "TiB",
    PB: "PB",
    PiB: "PiB",
    kbit: "kbit",
    kbps: "kbit",
    Mbit: "Mbit",
    Mbps: "Mbit",
    mbps: "Mbit",
    Gbit: "Gbit",
    Gbps: "Gbit",
    gbps: "Gbit",
    Tbit: "Tbit",
    Tbps: "Tbit",
    Pbit: "Pbit",
    КБ: "KB",
    МБ: "MB",
    ГБ: "GB",
    ТБ: "TB",
    ПБ: "PB",
  };
  const unit = map[unitRaw] ?? map[unitRaw.toLowerCase()];
  if (!unit) return null;
  return { value, unit };
}
