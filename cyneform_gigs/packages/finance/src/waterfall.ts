import { mulBp } from "./money";
import { largestRemainder, type WeightedShare } from "./split";

export type LineKind =
  | "revenue"
  | "bdp_commission"
  | "developer_fee"
  | "external_crew"
  | "hard_cost"
  | "other_expense";
export interface LedgerLine {
  id: string;
  kind: LineKind;
  qty: number;
  unitAmountMinor: number;
  pctOfGrossBp?: number;
  whtApplies?: boolean;
  included: boolean;
}
export interface Rates {
  corpTaxBp: number;
  vaultBp: number;
  dividendWhtBp: number;
  contractorWhtBp: number;
  vatBp: number;
  vatEnabled: boolean;
}
export interface PartnerPoints extends WeightedShare {}
export interface PartnerSplit {
  partnerId: string;
  code: string;
  shareBp: number;
  dividendMinor: number;
  whtMinor: number;
  netMinor: number;
}
export interface Waterfall {
  grossMinor: number;
  vatMinor: number;
  clientTotalMinor: number;
  contractorTotalMinor: number;
  contractorByKind: Partial<Record<LineKind, number>>;
  contractorWhtMemoMinor: number;
  contractorNetPayableMinor: number;
  hardCostsMinor: number;
  taxableProfitMinor: number;
  corpTaxMinor: number;
  netAfterTaxMinor: number;
  vaultMinor: number;
  distributableMinor: number;
  dividendWhtMinor: number;
  netCashMinor: number;
  partnerSplit: PartnerSplit[];
  marginBp: number;
  netCashPctOfGrossBp: number;
  shortfallMinor: number;
  warnings: ("loss" | "pct_costs_exceed_100" | "no_revenue")[];
}

const contractorKinds = new Set<LineKind>(["bdp_commission", "developer_fee", "external_crew"]);
function amount(line: LedgerLine, gross: number): number {
  if (!Number.isFinite(line.qty) || line.qty < 0 || Math.round(line.qty * 1000) !== line.qty * 1000)
    throw new Error("Quantity must be non-negative with at most three decimal places");
  if (!Number.isSafeInteger(line.unitAmountMinor) || line.unitAmountMinor < 0)
    throw new Error("Line amount must be a non-negative safe integer");
  if (line.pctOfGrossBp !== undefined) {
    if (line.kind === "revenue") throw new Error("Revenue lines cannot use percent-of-gross");
    if (
      !Number.isSafeInteger(line.pctOfGrossBp) ||
      line.pctOfGrossBp < 0 ||
      line.pctOfGrossBp > 10000
    )
      throw new Error("Invalid percent-of-gross");
    return mulBp(gross, line.pctOfGrossBp);
  }
  return Math.round(line.qty * 1000) === 0
    ? 0
    : Number((BigInt(line.unitAmountMinor) * BigInt(Math.round(line.qty * 1000)) + 500n) / 1000n);
}

export function computeWaterfall(
  lines: LedgerLine[],
  rates: Rates,
  partners: PartnerPoints[],
): Waterfall {
  for (const rate of [
    rates.corpTaxBp,
    rates.vaultBp,
    rates.dividendWhtBp,
    rates.contractorWhtBp,
    rates.vatBp,
  ])
    if (!Number.isSafeInteger(rate) || rate < 0 || rate > 10000)
      throw new Error("Rates must be integer basis points between 0 and 10000");
  if (lines.length > 300) throw new Error("A quote cannot have more than 300 lines");
  const included = lines.filter((line) => line.included);
  const grossMinor = included
    .filter((line) => line.kind === "revenue")
    .reduce((sum, line) => sum + amount(line, 0), 0);
  const pctTotal = included
    .filter((line) => line.kind !== "revenue")
    .reduce((sum, line) => sum + (line.pctOfGrossBp ?? 0), 0);
  if (pctTotal >= 10000) throw new Error("Percent-of-gross costs must total less than 100%");
  const contractorByKind: Partial<Record<LineKind, number>> = {};
  let contractorTotalMinor = 0,
    contractorWhtMemoMinor = 0,
    hardCostsMinor = 0,
    other = 0;
  for (const line of included) {
    if (line.kind === "revenue") continue;
    const lineAmount = amount(line, grossMinor);
    if (contractorKinds.has(line.kind)) {
      contractorByKind[line.kind] = (contractorByKind[line.kind] ?? 0) + lineAmount;
      contractorTotalMinor += lineAmount;
      if (line.whtApplies) contractorWhtMemoMinor += mulBp(lineAmount, rates.contractorWhtBp);
    } else if (line.kind === "hard_cost") hardCostsMinor += lineAmount;
    else other += lineAmount;
  }
  const taxableProfitMinor = grossMinor - contractorTotalMinor - hardCostsMinor - other;
  const corpTaxMinor = taxableProfitMinor > 0 ? mulBp(taxableProfitMinor, rates.corpTaxBp) : 0;
  const netAfterTaxMinor = taxableProfitMinor - corpTaxMinor;
  const vaultMinor = netAfterTaxMinor > 0 ? mulBp(netAfterTaxMinor, rates.vaultBp) : 0;
  const distributableMinor = Math.max(0, netAfterTaxMinor - vaultMinor);
  const dividendWhtMinor = mulBp(distributableMinor, rates.dividendWhtBp);
  const netCashMinor = Math.max(0, distributableMinor - dividendWhtMinor);
  const dividendShares = largestRemainder(distributableMinor, partners);
  const netShares = largestRemainder(netCashMinor, partners);
  const partnerSplit = dividendShares.map((item, i) => ({
    partnerId: item.partnerId,
    code: item.code,
    shareBp: item.shareBp,
    dividendMinor: item.amountMinor,
    whtMinor: item.amountMinor - (netShares[i]?.amountMinor ?? 0),
    netMinor: netShares[i]?.amountMinor ?? 0,
  }));
  const vatMinor = rates.vatEnabled ? mulBp(grossMinor, rates.vatBp) : 0;
  const warnings: Waterfall["warnings"] = [];
  if (grossMinor === 0) warnings.push("no_revenue");
  if (taxableProfitMinor < 0) warnings.push("loss");
  if (pctTotal > 10000) warnings.push("pct_costs_exceed_100");
  return {
    grossMinor,
    vatMinor,
    clientTotalMinor: grossMinor + vatMinor,
    contractorTotalMinor,
    contractorByKind,
    contractorWhtMemoMinor,
    contractorNetPayableMinor: contractorTotalMinor - contractorWhtMemoMinor,
    hardCostsMinor,
    taxableProfitMinor,
    corpTaxMinor,
    netAfterTaxMinor,
    vaultMinor,
    distributableMinor,
    dividendWhtMinor,
    netCashMinor,
    partnerSplit,
    marginBp: grossMinor === 0 ? 0 : Math.round((taxableProfitMinor * 10000) / grossMinor),
    netCashPctOfGrossBp: grossMinor === 0 ? 0 : Math.round((netCashMinor * 10000) / grossMinor),
    shortfallMinor: Math.max(0, -taxableProfitMinor),
    warnings,
  };
}
