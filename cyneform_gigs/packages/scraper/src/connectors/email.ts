import * as cheerio from "cheerio";
import { z } from "zod";
import type { RawOpportunity } from "../types";

export const EmailConfigSchema = z.object({
  fromMatch: z.array(z.string().min(1)).min(1),
  subjectMatch: z.string().optional(),
  parser: z.enum(["generic", "upwork", "linkedin", "googlealerts", "commsradar", "freelancer"]),
});
export type EmailConfig = z.infer<typeof EmailConfigSchema>;
const blockedLinkHost = /(?:unsubscribe|preferences|tracking|pixel|mailchimp|sendgrid)/i;
const stripText = (s: string) => s.replace(/\s+/g, " ").trim();

export function parseAlertEmail(input: {
  html?: string;
  text?: string;
  parser: EmailConfig["parser"];
  receivedAt?: Date;
}): RawOpportunity[] {
  const $ = cheerio.load(input.html ?? `<div>${(input.text ?? "").replace(/\n/g, "<br>")}</div>`);
  const records: RawOpportunity[] = [];
  const seen = new Set<string>();
  $("a[href]").each((_, element) => {
    const anchor = $(element);
    const title = stripText(anchor.text());
    if (title.length < 12) return;
    const href = anchor.attr("href");
    if (!href) return;
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      return;
    }
    if (blockedLinkHost.test(url.hostname) || /unsubscribe|preferences|pixel/i.test(href)) return;
    if (
      input.parser === "googlealerts" &&
      url.hostname.endsWith("google.com") &&
      url.pathname === "/url"
    ) {
      const target = url.searchParams.get("q");
      if (target) {
        try {
          url = new URL(target);
        } catch {
          return;
        }
      }
    }
    if (url.protocol !== "https:") return;
    const target = url.toString();
    if (seen.has(target)) return;
    seen.add(target);
    const container = anchor.closest("tr, li, article, section, div").first();
    const description = stripText(container.text()).replace(title, "").slice(0, 5000) || undefined;
    const budgetLine = description?.match(
      /(?:KES|KSh|USD|EUR|GBP|\$|€|£)\s*[\d,.]+(?:\s*[-–]\s*(?:KES|KSh|USD|EUR|GBP|\$|€|£)?\s*[\d,.]+)?\s*[kKmM]?/i,
    )?.[0];
    const location = description?.match(
      /(?:client location|location|based in)\s*[:-]\s*([^\n,;]+)/i,
    )?.[1];
    records.push({
      sourceItemId: target,
      title,
      url: target,
      applyUrl: target,
      description,
      location,
      budget: budgetLine ? { text: budgetLine } : undefined,
      postedAt: input.receivedAt,
      kind: input.parser === "upwork" || input.parser === "freelancer" ? "freelance" : "job",
    });
  });
  return records;
}
