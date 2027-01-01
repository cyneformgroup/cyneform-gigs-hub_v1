export function toMinor(value: string): number {
  const match = /^([+-]?)(\d+)(?:\.(\d{0,2}))?$/.exec(value.trim());
  if (!match) throw new Error("Money must be a decimal amount with at most two places");
  const sign = match[1] === "-" ? -1n : 1n;
  const wholePart = match[2];
  if (!wholePart) throw new Error("Money amount is missing a whole number");
  const whole = BigInt(wholePart);
  const cents = BigInt((match[3] ?? "").padEnd(2, "0") || "0");
  return safeNumber(sign * (whole * 100n + cents));
}

export function fromMinor(amount: number): string {
  assertMinor(amount);
  const value = BigInt(amount);
  const sign = value < 0n ? "-" : "";
  const abs = value < 0n ? -value : value;
  return `${sign}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
}

export function mulBp(amountMinor: number, bp: number): number {
  assertMinor(amountMinor);
  if (!Number.isSafeInteger(bp) || bp < 0)
    throw new Error("Basis points must be a non-negative integer");
  const product = BigInt(amountMinor) * BigInt(bp);
  const sign = product < 0n ? -1n : 1n;
  const abs = product < 0n ? -product : product;
  return safeNumber(sign * ((abs + 5000n) / 10000n));
}

export function format(amountMinor: number, currency = "KES"): string {
  const fixed = fromMinor(amountMinor);
  const [whole, cents] = fixed.split(".");
  const grouped = (whole ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${currency} ${grouped}.${cents}`;
}

export function assertMinor(value: number): void {
  if (!Number.isSafeInteger(value))
    throw new Error("Money must be a safe integer number of minor units");
}

export function safeNumber(value: bigint): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new Error("Money exceeds the safe integer range");
  return result;
}
