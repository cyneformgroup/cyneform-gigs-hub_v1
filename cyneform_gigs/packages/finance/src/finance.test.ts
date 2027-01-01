import { describe, expect, test } from "bun:test";
import {
  computeWaterfall,
  fromMinor,
  largestRemainder,
  mulBp,
  solveForTarget,
  toMinor,
} from "./index";

const rates = {
  corpTaxBp: 3000,
  vaultBp: 1000,
  dividendWhtBp: 1000,
  contractorWhtBp: 500,
  vatBp: 1600,
  vatEnabled: false,
};
const partners = [
  { partnerId: "scg", code: "SCG", pointsX100: 4500 },
  { partnerId: "3pik", code: "3PIK", pointsX100: 4300 },
];
const goldenLines = [
  {
    id: "revenue",
    kind: "revenue" as const,
    qty: 1,
    unitAmountMinor: toMinor("1000000.00"),
    included: true,
  },
  {
    id: "developer",
    kind: "developer_fee" as const,
    qty: 1,
    unitAmountMinor: toMinor("200000.00"),
    whtApplies: true,
    included: true,
  },
  {
    id: "hard",
    kind: "hard_cost" as const,
    qty: 1,
    unitAmountMinor: toMinor("100000.00"),
    included: true,
  },
];

describe("money and quote waterfall", () => {
  test("converts integer minor units and rounds half up using BigInt", () => {
    expect(toMinor("0.01")).toBe(1);
    expect(fromMinor(1)).toBe("0.01");
    expect(toMinor("1000000000.00")).toBe(100000000000);
    expect(mulBp(1, 5000)).toBe(1);
    expect(mulBp(3, 5000)).toBe(2);
  });

  test("matches the exact golden vector", () => {
    const result = computeWaterfall(goldenLines, rates, partners);
    expect(result.contractorTotalMinor).toBe(20_000_000);
    expect(result.contractorWhtMemoMinor).toBe(1_000_000);
    expect(result.contractorNetPayableMinor).toBe(19_000_000);
    expect(result.taxableProfitMinor).toBe(70_000_000);
    expect(result.corpTaxMinor).toBe(21_000_000);
    expect(result.netAfterTaxMinor).toBe(49_000_000);
    expect(result.vaultMinor).toBe(4_900_000);
    expect(result.distributableMinor).toBe(44_100_000);
    expect(result.dividendWhtMinor).toBe(4_410_000);
    expect(result.netCashMinor).toBe(39_690_000);
    expect(result.partnerSplit.map((p) => p.netMinor)).toEqual([20_296_023, 19_393_977]);
  });

  test("solver reaches the requested golden net cash", () => {
    const result = solveForTarget(goldenLines.slice(1), rates, partners, {
      type: "netCash",
      amountMinor: 39_690_000,
    });
    expect(result.requiredGrossMinor).toBe(100_000_000);
    expect(result.waterfall.netCashMinor).toBeGreaterThanOrEqual(39_690_000);
  });

  test("largest remainder always preserves totals", () => {
    for (let amount = 0; amount < 1000; amount++) {
      const split = largestRemainder(amount, partners);
      expect(split.reduce((sum, row) => sum + row.amountMinor, 0)).toBe(amount);
    }
  });

  test("partner splits conserve totals across 10,000 deterministic cases", () => {
    let state = 991_827;
    const next = (max: number) => {
      state = (state * 48271) % 2_147_483_647;
      return state % max;
    };
    for (let index = 0; index < 10_000; index++) {
      const amount = next(10_000_000_000);
      const rows = [
        { partnerId: "a", code: "A", pointsX100: next(10000) },
        { partnerId: "b", code: "B", pointsX100: next(10000) },
        { partnerId: "c", code: "C", pointsX100: next(10000) },
      ];
      const split = largestRemainder(amount, rows);
      expect(split.reduce((sum, row) => sum + row.amountMinor, 0)).toBe(amount);
    }
  });

  test("solver round trips 5,000 net cash targets", () => {
    let state = 246_813;
    const next = (max: number) => {
      state = (state * 48271) % 2_147_483_647;
      return state % max;
    };
    for (let index = 0; index < 5000; index++) {
      const gross = 5_000_000 + next(250_000_000);
      const lineSet = [
        { id: "revenue", kind: "revenue" as const, qty: 1, unitAmountMinor: gross, included: true },
        {
          id: "fixed",
          kind: "hard_cost" as const,
          qty: 1,
          unitAmountMinor: next(Math.floor(gross / 3)),
          included: true,
        },
        {
          id: "pct",
          kind: "external_crew" as const,
          qty: 1,
          unitAmountMinor: 0,
          pctOfGrossBp: next(2500),
          whtApplies: true,
          included: true,
        },
      ];
      const requested = computeWaterfall(lineSet, rates, partners).netCashMinor;
      const solved = solveForTarget(lineSet.slice(1), rates, partners, {
        type: "netCash",
        amountMinor: requested,
      });
      expect(solved.waterfall.netCashMinor).toBeGreaterThanOrEqual(requested);
      expect(solved.waterfall.netCashMinor - requested).toBeLessThan(100);
    }
  });

  test("losses reserve and distribute nothing", () => {
    const result = computeWaterfall(
      [
        { id: "r", kind: "revenue", qty: 1, unitAmountMinor: 10_000_000, included: true },
        { id: "c", kind: "hard_cost", qty: 1, unitAmountMinor: 15_000_000, included: true },
      ],
      rates,
      partners,
    );
    expect(result.corpTaxMinor).toBe(0);
    expect(result.vaultMinor).toBe(0);
    expect(result.netCashMinor).toBe(0);
    expect(result.shortfallMinor).toBe(5_000_000);
    expect(result.warnings).toContain("loss");
  });
});
