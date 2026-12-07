import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bitsPerUnit,
  computeTransfer,
  convertAmount,
  formatAmount,
  formatAmountGrouped,
  formatFormula,
  formatResultCopy,
  formatResultDisplay,
  parseAmount,
  parsePasteQuantity,
  splitDuration,
  type UnitId,
} from "./convert.ts";

const labels = {
  bit: "б",
  B: "Б",
  kbit: "кб",
  KB: "КБ",
  KiB: "KiB",
  Mbit: "мб",
  MB: "МБ",
  MiB: "MiB",
  Gbit: "гб",
  GB: "ГБ",
  GiB: "GiB",
  Tbit: "тб",
  TB: "ТБ",
  TiB: "TiB",
  Pbit: "пбит",
  PB: "ПБ",
  PiB: "PiB",
} as Record<UnitId, string>;

test("byte ladder 1024 including IEC and PB", () => {
  assert.equal(formatAmount(convertAmount(1024, "KB", "MB")), "1");
  assert.equal(formatAmount(convertAmount(1, "MiB", "KiB")), "1024");
  assert.equal(formatAmount(convertAmount(1024, "TB", "PB")), "1");
  assert.equal(bitsPerUnit("KB", "binary"), bitsPerUnit("KiB", "binary"));
  assert.equal(bitsPerUnit("KB", "decimal"), 8 * 1000);
  assert.equal(formatAmount(convertAmount(1000, "KB", "MB", "decimal")), "1");
});

test("bit ladder 1000", () => {
  assert.equal(formatAmount(convertAmount(1000, "kbit", "Mbit")), "1");
});

test("grouped display, copy, formula", () => {
  assert.equal(formatAmountGrouped(1_048_576), "1 048 576");
  assert.equal(formatResultDisplay(1, "MB", "B", labels), "1 048 576 Б");
  assert.equal(formatResultCopy(1, "MB", "B"), "1048576");
  assert.match(formatFormula(1, "MB", "Mbit", labels), /8 388 608 bit/);
});

test("transfer time with overhead", () => {
  // SI MB (1000² B) at 1 Mbit/s, 0% oh → 8 seconds
  const sizeBits = bitsPerUnit("MB", "decimal");
  const rateBits = bitsPerUnit("Mbit");
  const t0 = computeTransfer(sizeBits, rateBits, 0);
  assert.ok(t0);
  assert.equal(formatAmount(t0.seconds), "8");
  // 50% overhead doubles time
  const t1 = computeTransfer(sizeBits, rateBits, 50);
  assert.ok(t1);
  assert.equal(formatAmount(t1.seconds), "16");
  const parts = splitDuration(90);
  assert.equal(parts.minutes, 1);
  assert.equal(Math.floor(parts.seconds), 30);
});

test("parseAmount and paste", () => {
  assert.equal(parseAmount("1 024"), 1024);
  assert.deepEqual(parsePasteQuantity("1.5 GB"), { value: 1.5, unit: "GB" });
  assert.deepEqual(parsePasteQuantity("100 Mbps"), {
    value: 100,
    unit: "Mbit",
  });
});
