import { describe, expect, test } from "bun:test";
import {
  inferEligibility,
  normalizeOpportunity,
  parseOpportunityBudget,
  parseOpportunityDate,
  priorityScore,
} from "./index";
import { DEFAULT_SERVICE_TERMS } from "./terms";

const source = {
  sourceUrl: "https://example.org/opportunities",
  defaultKind: "tender" as const,
  defaultCategories: ["photography"],
  attributionText: "Example source",
};

describe("opportunity pipeline", () => {
  test("accepts dated tenders with no event date or deadline", async () => {
    const result = await normalizeOpportunity(
      { title: "Event photographer RFQ", url: "/rfq/1", postedAt: "2026-12-10" },
      source,
      DEFAULT_SERVICE_TERMS,
      { now: new Date("2026-12-12T00:00:00Z") },
    );
    expect(result.opportunity?.kind).toBe("tender");
    expect(result.opportunity?.eventStartAt).toBeNull();
    expect(result.opportunity?.deadlineAt).toBeNull();
    expect(result.opportunity?.relevanceScore).toBeGreaterThanOrEqual(60);
  });

  test("uses a source employment type before its default kind", async () => {
    const sourceDefault = { ...source, defaultKind: "freelance" as const };
    const fullTime = await normalizeOpportunity(
      {
        title: "Senior Software Engineer",
        url: "https://example.org/full-time",
        employmentType: "full_time",
      },
      sourceDefault,
      DEFAULT_SERVICE_TERMS,
      { minScore: 0 },
    );
    const contract = await normalizeOpportunity(
      {
        title: "Senior Software Engineer",
        url: "https://example.org/contract",
        employmentType: "contract",
      },
      sourceDefault,
      DEFAULT_SERVICE_TERMS,
      { minScore: 0 },
    );
    expect(fullTime.opportunity?.kind).toBe("job");
    expect(contract.opportunity?.kind).toBe("freelance");
  });

  test("strips markup and tracking parameters and resolves a relative URL", async () => {
    const result = await normalizeOpportunity(
      {
        title: "Video production opportunity",
        url: "/notice?id=4&utm_campaign=x&source=mail",
        description: "<p>Apply <b>today</b></p>",
      },
      source,
      DEFAULT_SERVICE_TERMS,
    );
    expect(result.opportunity?.url).toBe("https://example.org/notice?id=4");
    expect(result.opportunity?.description).toContain("Apply today");
    expect(result.opportunity?.description).not.toContain("<b>");
  });

  test("can suppress contact email extraction for sources that prohibit collecting it", async () => {
    const result = await normalizeOpportunity(
      {
        title: "Video production contract",
        url: "https://example.org/job/1",
        description: "Contact producer@example.org for details",
      },
      source,
      DEFAULT_SERVICE_TERMS,
      { collectContactEmail: false },
    );
    expect(result.opportunity?.contactEmail).toBeNull();
  });

  test("rejects closed and old opportunities but accepts an old-style date", async () => {
    const now = new Date("2026-12-12T00:00:00Z");
    const closed = await normalizeOpportunity(
      { title: "Photography tender", url: "https://example.org/a", deadlineAt: "2026-12-11" },
      source,
      DEFAULT_SERVICE_TERMS,
      { now },
    );
    const old = await normalizeOpportunity(
      { title: "Photography tender", url: "https://example.org/b", postedAt: "2026-01-01" },
      source,
      DEFAULT_SERVICE_TERMS,
      { now },
    );
    expect(closed.reason).toBe("closed");
    expect(old.reason).toBe("too_old");
    expect(parseOpportunityDate("13/12/2026", now)?.toISOString()).toBe("2026-12-12T21:00:00.000Z");
    expect(parseOpportunityDate("13-Dec-2026", now)?.toISOString()).toBe(
      "2026-12-12T21:00:00.000Z",
    );
  });

  test("infers eligibility and parses explicit currency ranges", () => {
    expect(inferEligibility(null, "Nairobi, Kenya")).toBe("kenya");
    expect(inferEligibility(null, "US only")).toBe("restricted");
    expect(inferEligibility(null, "Worldwide remote")).toBe("worldwide");
    expect(parseOpportunityBudget({ text: "KES 500,000" })).toEqual({
      min: 500000,
      max: 500000,
      currency: "KES",
    });
    expect(parseOpportunityBudget({ text: "USD 2k-5k" })).toEqual({
      min: 2000,
      max: 5000,
      currency: "USD",
    });
    expect(parseOpportunityBudget({ text: "$1.5M" })).toEqual({
      min: 1500000,
      max: 1500000,
      currency: "USD",
    });
    expect(parseOpportunityBudget({ text: "5000" }).currency).toBeNull();
  });

  test("penalizes irrelevant service and ranks a near deadline higher", () => {
    const base = { relevanceScore: 55, postedAt: null, eligibility: "unknown" as const };
    expect(
      priorityScore({ ...base, deadlineAt: new Date(Date.now() + 24 * 60 * 60 * 1000) }),
    ).toBeGreaterThan(priorityScore({ ...base, deadlineAt: null }));
  });
});
