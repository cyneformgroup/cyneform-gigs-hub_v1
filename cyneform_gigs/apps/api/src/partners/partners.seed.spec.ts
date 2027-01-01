import { describe, expect, it } from "vitest";
import { validateResponsibilitySeed } from "./partners.seed";

describe("responsibility scheme seed", () => {
  it("checks PDF category subtotals, partner totals and share percentages", () => {
    expect(validateResponsibilitySeed()).toEqual({
      scgPointsX100: 4500,
      threePikPointsX100: 4300,
      totalPointsX100: 8800,
    });
  });
});
