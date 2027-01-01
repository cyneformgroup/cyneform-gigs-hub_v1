import { safeNumber } from "./money";

export interface WeightedShare {
  partnerId: string;
  code: string;
  pointsX100: number;
}
export interface SplitPart extends WeightedShare {
  shareBp: number;
  amountMinor: number;
}

export function largestRemainder(
  amountMinor: number,
  weights: readonly WeightedShare[],
): SplitPart[] {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0)
    throw new Error("Split amount must be a non-negative safe integer");
  const total = weights.reduce((sum, item) => sum + item.pointsX100, 0);
  if (weights.some((item) => !Number.isSafeInteger(item.pointsX100) || item.pointsX100 < 0))
    throw new Error("Points must be non-negative integers");
  if (total === 0) return weights.map((item) => ({ ...item, shareBp: 0, amountMinor: 0 }));
  const rows = weights.map((item, index) => {
    const numerator = BigInt(amountMinor) * BigInt(item.pointsX100);
    return {
      ...item,
      index,
      base: numerator / BigInt(total),
      remainder: numerator % BigInt(total),
      shareBp: Number(
        (BigInt(item.pointsX100) * 10000n + BigInt(Math.floor(total / 2))) / BigInt(total),
      ),
    };
  });
  let remaining = BigInt(amountMinor) - rows.reduce((sum, item) => sum + item.base, 0n);
  const ranked = [...rows].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  for (let i = 0; remaining > 0n; i++, remaining--) {
    const row = ranked[i % ranked.length];
    if (row) row.base++;
  }
  return rows.map(({ index: _index, base, ...item }) => ({
    ...item,
    amountMinor: safeNumber(base),
  }));
}
