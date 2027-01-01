import { computeWaterfall } from "./waterfall";

const ceilDiv = (n, d) => (n + d - 1n) / d;
const ceilScale = (amount, bp) => Number(ceilDiv(BigInt(amount) * 10000n, BigInt(bp)));
export function solveForTarget(lines, rates, partners, target) {
  const included = lines.filter((line) => line.included && line.kind !== "revenue");
  const pctBp = included.reduce((sum, line) => sum + (line.pctOfGrossBp ?? 0), 0);
  if (pctBp >= 10000)
    throw new Error("Cannot solve when percent-of-gross costs total 100% or more");
  let fixedMinor = 0;
  for (const line of included) {
    if (line.pctOfGrossBp !== undefined) continue;
    if (
      !Number.isFinite(line.qty) ||
      line.qty < 0 ||
      !Number.isSafeInteger(line.unitAmountMinor) ||
      line.unitAmountMinor < 0
    )
      throw new Error("Invalid cost line");
    fixedMinor += Number(
      (BigInt(line.unitAmountMinor) * BigInt(Math.round(line.qty * 1000)) + 500n) / 1000n,
    );
  }
  let taxableTarget;
  if (target.type === "breakEven") taxableTarget = 0;
  else if (target.type === "taxableProfit") {
    if (!Number.isSafeInteger(target.amountMinor) || target.amountMinor < 0)
      throw new Error("Target must be non-negative minor units");
    taxableTarget = target.amountMinor;
  } else if (target.type === "netCash") {
    if (!Number.isSafeInteger(target.amountMinor) || target.amountMinor < 0)
      throw new Error("Target must be non-negative minor units");
    const factorBp = Math.floor(
      ((10000 - rates.corpTaxBp) * (10000 - rates.vaultBp) * (10000 - rates.dividendWhtBp)) /
        10000 ** 2,
    );
    if (factorBp <= 0) throw new Error("Rates leave no distributable net cash");
    taxableTarget = ceilScale(target.amountMinor, factorBp);
  } else {
    if (!Number.isSafeInteger(target.bp) || target.bp < 0 || target.bp >= 10000)
      throw new Error("Margin must be integer basis points below 10000");
    const denominatorBp = 10000 - pctBp - target.bp;
    if (denominatorBp <= 0 && fixedMinor > 0)
      throw new Error("Requested margin is not achievable with these costs");
    const grossForMargin = denominatorBp === 0 ? 0 : ceilScale(fixedMinor, denominatorBp);
    taxableTarget = Math.max(0, Math.round((grossForMargin * target.bp) / 10000));
  }
  const grossMinor = ceilScale(fixedMinor + taxableTarget, 10000 - pctBp);
  const revenue = lines.filter((line) => line.kind === "revenue");
  const solvedLines = lines.map((line) => {
    if (line.kind !== "revenue") return line;
    if (revenue.length === 1)
      return { ...line, qty: 1, unitAmountMinor: grossMinor, pctOfGrossBp: undefined };
    return line;
  });
  if (revenue.length > 1) {
    const existingGross = revenue.reduce(
      (sum, line) =>
        sum +
        Number((BigInt(line.unitAmountMinor) * BigInt(Math.round(line.qty * 1000)) + 500n) / 1000n),
      0,
    );
    if (existingGross > 0) {
      let left = grossMinor;
      let revenueIndex = 0;
      for (let i = 0; i < solvedLines.length; i++) {
        const line = solvedLines[i];
        if (!line) continue;
        if (line.kind !== "revenue") continue;
        const current = Number(
          (BigInt(line.unitAmountMinor) * BigInt(Math.round(line.qty * 1000)) + 500n) / 1000n,
        );
        revenueIndex++;
        const part =
          revenueIndex === revenue.length
            ? left
            : Math.floor((grossMinor * current) / existingGross);
        solvedLines[i] = { ...line, qty: 1, unitAmountMinor: part, pctOfGrossBp: undefined };
        left -= part;
      }
    } else if (solvedLines.length > 0) {
      const first = solvedLines.findIndex((line) => line.kind === "revenue");
      const line = solvedLines[first];
      if (line) {
        solvedLines[first] = {
          ...line,
          qty: 1,
          unitAmountMinor: grossMinor,
          pctOfGrossBp: undefined,
        };
      }
    }
  }
  if (revenue.length === 0 && grossMinor > 0)
    solvedLines.push({
      id: "solver-revenue",
      kind: "revenue",
      qty: 1,
      unitAmountMinor: grossMinor,
      included: true,
    });
  const waterfall = computeWaterfall(solvedLines, rates, partners);
  if (target.type === "netCash" && waterfall.netCashMinor < target.amountMinor) {
    const bumped = grossMinor + 1;
    const bumpedLines = solvedLines.map((line, index) =>
      line.kind === "revenue" && index === solvedLines.findIndex((x) => x.kind === "revenue")
        ? { ...line, unitAmountMinor: line.unitAmountMinor + (bumped - grossMinor) }
        : line,
    );
    const adjusted = computeWaterfall(bumpedLines, rates, partners);
    return {
      requiredGrossMinor: bumped,
      requiredClientTotalMinor: adjusted.clientTotalMinor,
      waterfall: adjusted,
    };
  }
  return {
    requiredGrossMinor: grossMinor,
    requiredClientTotalMinor: waterfall.clientTotalMinor,
    waterfall,
  };
}
//# sourceMappingURL=solver.js.map
