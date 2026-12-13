import { createHash } from "node:crypto";
import { decode } from "he";
import sanitizeHtml from "sanitize-html";
import type {
  Eligibility,
  LeadKind,
  NormalizedOpportunity,
  OpportunitySourceDefaults,
  RawOpportunity,
  RemoteValue,
  ServiceTerm,
} from "../types";

const TRACKING = /^(utm_.+|fbclid|gclid|ref|source)$/i;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const counties = [
  "mombasa",
  "kwale",
  "kilifi",
  "tana river",
  "lamu",
  "taita taveta",
  "garissa",
  "wajir",
  "mandera",
  "marsabit",
  "isiolo",
  "meru",
  "tharaka nithi",
  "embu",
  "kitui",
  "machakos",
  "makueni",
  "nyandarua",
  "nyeri",
  "kirinyaga",
  "murang'a",
  "kiambu",
  "turkana",
  "west pokot",
  "samburu",
  "trans nzoia",
  "uasin gishu",
  "elgeyo marakwet",
  "nandi",
  "baringo",
  "laikipia",
  "nakuru",
  "narok",
  "kajiado",
  "kericho",
  "bomet",
  "kakamega",
  "vihiga",
  "bungoma",
  "busia",
  "siaya",
  "kisumu",
  "homa bay",
  "migori",
  "kisii",
  "nyamira",
  "nairobi",
];
const procurement =
  /\b(tender|rfq|rfp|rfi|eoi|expression of interest|request for (?:quotation|proposal)|invitation to bid|consultancy)\b/i;
const freelance = /\b(freelance|contract|gig|project[- ]based)\b/i;
const scrubText = (value: unknown, max: number) => {
  if (typeof value !== "string") return "";
  return decode(sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} }))
    .replace(/\r/g, "")
    .replace(/[\t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim()
    .slice(0, max);
};

export function parseOpportunityDate(value?: string | Date, now = new Date()): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (!value?.trim()) return null;
  const s = value.trim();
  const relative = s.match(/^(\d+)\s+(day|hour|week)s?\s+ago$/i);
  if (relative) {
    const unit = relative[2].toLowerCase();
    const amount =
      Number(relative[1]) *
      (unit === "hour" ? 3_600_000 : unit === "week" ? 604_800_000 : 86_400_000);
    return new Date(now.getTime() - amount);
  }
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/);
  if (dmy) return parseDateParts(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]), dmy[4]);
  const mon = s.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})(.*)$/);
  if (mon) return parseDateParts(Number(mon[3]), monthNumber(mon[2]), Number(mon[1]), mon[4]);
  const monthFirst = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})(.*)$/);
  if (monthFirst)
    return parseDateParts(
      Number(monthFirst[3]),
      monthNumber(monthFirst[1]),
      Number(monthFirst[2]),
      monthFirst[4],
    );
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2}|GMT|UTC)$/i.test(s);
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? `${s}T00:00:00+03:00`
    : !hasZone && /^\d{4}-\d{2}-\d{2}T/.test(s)
      ? `${s}+03:00`
      : !hasZone && !/[T ]\d{1,2}:\d{2}/.test(s)
        ? `${s} 00:00:00 GMT+0300`
        : !hasZone
          ? `${s} GMT+0300`
          : s;
  const t = Date.parse(normalized);
  return Number.isNaN(t) ? null : new Date(t);
}

function monthNumber(m: string) {
  const i = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ].indexOf(m.toLowerCase().slice(0, 3));
  return i + 1;
}

function parseDateParts(year: number, month: number, day: number, tail: string): Date | null {
  if (!month || day < 1 || day > 31) return null;
  const suffix = tail.trim();
  const time = suffix.match(/^(?:[ T,]+)(\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?)(.*)$/i);
  const zone = time?.[2]?.trim() ?? "";
  const dateText = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const t = Date.parse(
    `${dateText}T${(time?.[1]?.trim() ?? "00:00:00").replace(/\s*(am|pm)$/i, " $1")}${zone ? ` ${zone}` : "+03:00"}`,
  );
  return Number.isNaN(t) ? null : new Date(t);
}

export function inferEligibility(
  countryCode?: string | null,
  location = "",
  text = "",
): Eligibility {
  const s = `${location} ${text}`.toLowerCase();
  if (/\b(worldwide|anywhere|global)\b/.test(s)) return "worldwide";
  if (/\b(east africa|eac)\b/.test(s)) return "east_africa";
  if (/\b(africa|emea)\b/.test(s)) return "africa";
  if (
    countryCode?.toUpperCase() === "KE" ||
    /\bkenya\b|\bnairobi\b|\bmombasa\b/.test(s) ||
    counties.some((c) => new RegExp(`\\b${escapeRegex(c)}\\b`, "i").test(s))
  )
    return "kenya";
  if (
    /\b(?:us|usa|united states|uk|united kingdom|eu) only\b|\bmust reside in\s+(?!kenya|africa|uganda|tanzania|rwanda|ethiopia|somalia|burundi|south sudan)[a-z -]+/i.test(
      s,
    )
  )
    return "restricted";
  return "unknown";
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseOpportunityBudget(budget?: RawOpportunity["budget"]): {
  min: number | null;
  max: number | null;
  currency: string | null;
} {
  if (!budget) return { min: null, max: null, currency: null };
  if (budget.currency) {
    const currency = normalizeCurrency(budget.currency);
    return { min: finite(budget.min), max: finite(budget.max ?? budget.min), currency };
  }
  const s = budget.text ?? "";
  const m = s.match(
    /(KES|KSh|USD|EUR|GBP|\$|€|£)\s*([\d,.]+)\s*([kKmM])?(?:\s*[-–]\s*(?:KES|KSh|USD|EUR|GBP|\$|€|£)?\s*([\d,.]+)\s*([kKmM])?)?/i,
  );
  if (!m) return { min: null, max: null, currency: null };
  const currency = normalizeCurrency(m[1]);
  const multiplier = (unit?: string) =>
    /k/i.test(unit ?? "") ? 1_000 : /m/i.test(unit ?? "") ? 1_000_000 : 1;
  const first = Number(m[2].replace(/,/g, "")) * multiplier(m[3]);
  const second = m[4] ? Number(m[4].replace(/,/g, "")) * multiplier(m[5]) : first;
  return { min: Math.min(first, second), max: Math.max(first, second), currency };
}
function finite(n?: number) {
  return Number.isFinite(n) && n != null && n >= 0 ? n : null;
}
function normalizeCurrency(value: string) {
  const s = value.toUpperCase();
  return s === "$"
    ? "USD"
    : s === "€"
      ? "EUR"
      : s === "£"
        ? "GBP"
        : s.startsWith("KSH")
          ? "KES"
          : s;
}

export interface ScoreResult {
  score: number;
  categories: string[];
  reasons: Array<{ term: string; points: number }>;
}
export interface Classifier {
  score(
    opp: Pick<NormalizedOpportunity, "title" | "description" | "categories" | "eligibility">,
    terms: ServiceTerm[],
    source?: Pick<OpportunitySourceDefaults, "defaultCategories" | "priorityWeight">,
  ): Promise<ScoreResult>;
}
export class RuleClassifier implements Classifier {
  async score(
    opp: Pick<NormalizedOpportunity, "title" | "description" | "categories" | "eligibility">,
    terms: ServiceTerm[],
    source: Pick<OpportunitySourceDefaults, "defaultCategories" | "priorityWeight"> = {},
  ): Promise<ScoreResult> {
    const title = opp.title.toLowerCase();
    const desc = (opp.description ?? "").slice(0, 3000).toLowerCase();
    const categories = new Map<string, number>();
    const reasons: ScoreResult["reasons"] = [];
    let neutral = 0;
    let penalties = 0;
    for (const t of terms.filter((x) => x.active !== false)) {
      const needle = t.term.toLowerCase();
      const pattern = t.kind === "word" ? new RegExp(`\\b${escapeRegex(needle)}\\b`, "i") : null;
      const hit = (text: string) => (pattern ? pattern.test(text) : text.includes(needle));
      const multiplier = (hit(title) ? 2 : 0) + (hit(desc) ? 1 : 0);
      if (!multiplier) continue;
      const points = Math.round(
        t.weight * multiplier * (t.kind === "negative" && !hit(title) ? 0.5 : 1),
      );
      if (t.category === "procurement") neutral += points;
      else if (t.kind === "negative") penalties += points;
      else
        categories.set(
          t.category,
          Math.max(0, Math.min(60, (categories.get(t.category) ?? 0) + points)),
        );
      reasons.push({ term: t.term, points });
    }
    const placeBoost =
      opp.eligibility === "kenya" || opp.eligibility === "east_africa"
        ? 10
        : opp.eligibility === "worldwide"
          ? 5
          : 0;
    const negative = opp.eligibility === "restricted" ? -25 : 0;
    const prior = [...categories.keys()].some((c) => source.defaultCategories?.includes(c)) ? 5 : 0;
    const base =
      [...categories.values()].reduce((a, b) => a + b, 0) +
      Math.max(-15, Math.min(15, neutral)) +
      penalties +
      placeBoost +
      negative +
      prior +
      (source.priorityWeight ?? 0);
    if (placeBoost) reasons.push({ term: opp.eligibility, points: placeBoost });
    if (prior) reasons.push({ term: "source category prior", points: prior });
    if (negative) reasons.push({ term: "restricted eligibility", points: negative });
    if (source.priorityWeight)
      reasons.push({ term: "source priority", points: source.priorityWeight });
    const ranked = [...categories.entries()]
      .filter(([, points]) => points >= 15)
      .sort((a, b) => b[1] - a[1]);
    return {
      score: Math.max(0, Math.min(100, base)),
      categories: ranked.length
        ? ranked.map(([category]) => category)
        : (source.defaultCategories ?? []),
      reasons: reasons.sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 8),
    };
  }
}

export function canonicalOpportunityUrl(
  input: string,
  base: string,
  allowHttp = false,
): string | null {
  try {
    const u = new URL(input, base);
    if (u.protocol === "http:" && !allowHttp) u.protocol = "https:";
    if (u.protocol !== "https:" && !(allowHttp && u.protocol === "http:")) return null;
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.hash = "";
    const s = u.toString().replace(/\/$/, "");
    return s.length <= 1000 ? s : null;
  } catch {
    return null;
  }
}

export function opportunityFingerprint(
  o: Pick<
    NormalizedOpportunity,
    "kind" | "title" | "organization" | "referenceNo" | "url" | "eventStartAt" | "locationText"
  >,
): string {
  if (o.kind === "event") {
    const date = o.eventStartAt
      ? new Date(o.eventStartAt.getTime() + 10_800_000).toISOString().slice(0, 10)
      : "";
    return hash(`${norm(o.title)}|${norm(o.locationText ?? "")}|${date}`);
  }
  const org = norm(o.organization ?? "");
  if (o.referenceNo) return hash(`${org}|${norm(o.referenceNo)}`);
  const host = new URL(o.url).hostname.toLowerCase().replace(/^www\./, "");
  return hash(`${norm(o.title)}|${org}|${host}`);
}
function hash(s: string) {
  return createHash("sha256").update(s).digest("hex");
}
function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter((x) => x && !["the", "and", "for", "with", "from", "request", "notice"].includes(x))
    .sort()
    .join(" ");
}

export async function normalizeOpportunity(
  raw: RawOpportunity,
  source: OpportunitySourceDefaults,
  terms: ServiceTerm[],
  options: {
    now?: Date;
    minScore?: number;
    eventWindowDays?: number;
    maxAgeDays?: number;
    collectContactEmail?: boolean;
    classifier?: Classifier;
  } = {},
): Promise<{ opportunity?: NormalizedOpportunity; reason?: string }> {
  const now = options.now ?? new Date();
  const title = scrubText(raw.title, 255);
  if (title.length < 5) return { reason: "no_title" };
  const url = canonicalOpportunityUrl(
    raw.url || raw.applyUrl || "",
    source.sourceUrl,
    source.allowHttp,
  );
  if (!url) return { reason: "no_url" };
  const description = scrubText(raw.description, 20_000) || null;
  const postedAt = parseOpportunityDate(raw.postedAt, now);
  const deadlineAt = parseOpportunityDate(raw.deadlineAt, now);
  const eventStartAt = parseOpportunityDate(raw.eventStartAt, now);
  const allText = `${title} ${description ?? ""} ${(raw.tags ?? []).join(" ")}`;
  const employmentKind = raw.employmentType
    ? /\b(?:contract|freelance|project[- ]based|gig)\b/i.test(raw.employmentType)
      ? "freelance"
      : "job"
    : undefined;
  const kind: LeadKind =
    raw.kind ??
    employmentKind ??
    source.defaultKind ??
    (eventStartAt && !deadlineAt
      ? "event"
      : procurement.test(allText)
        ? "tender"
        : freelance.test(allText)
          ? "freelance"
          : "job");
  if (kind === "event") {
    if (!eventStartAt) return { reason: "no_event_date" };
    const delta = eventStartAt.getTime() - now.getTime();
    if (delta <= 0) return { reason: "closed" };
    if (delta > (options.eventWindowDays ?? 180) * 86_400_000) return { reason: "too_old" };
  } else {
    if (deadlineAt && deadlineAt <= now) return { reason: "closed" };
    if (postedAt && postedAt < new Date(now.getTime() - (options.maxAgeDays ?? 90) * 86_400_000))
      return { reason: "too_old" };
  }
  const countryCode = raw.countryCode?.trim().toUpperCase().slice(0, 2) || null;
  const locationText = scrubText(raw.location, 255) || null;
  const eligibility = inferEligibility(countryCode, locationText ?? "", allText);
  const budget = parseOpportunityBudget(raw.budget);
  const email =
    options.collectContactEmail === false
      ? null
      : ((raw.contactEmail ?? `${raw.description ?? ""} ${raw.raw ? JSON.stringify(raw.raw) : ""}`)
          .match(EMAIL)?.[0]
          ?.toLowerCase() ?? null);
  const contactEmail = email && !/^(?:no-?reply|donotreply)@/i.test(email) ? email : null;
  const remote: RemoteValue =
    raw.remote === true
      ? "yes"
      : raw.remote === false
        ? "no"
        : (raw.remote ?? (/\bremote|worldwide|anywhere\b/i.test(allText) ? "yes" : "unknown"));
  const provisional = {
    sourceItemId: raw.sourceItemId?.slice(0, 255) ?? null,
    title,
    url,
    applyUrl: canonicalOpportunityUrl(
      raw.applyUrl || raw.url || "",
      source.sourceUrl,
      source.allowHttp,
    ),
    description,
    organization: scrubText(raw.organization, 255) || null,
    postedAt,
    deadlineAt,
    eventStartAt,
    kind,
    locationText,
    countryCode,
    remote,
    eligibility,
    budgetMin: budget.min,
    budgetMax: budget.max,
    budgetCurrency: budget.currency,
    referenceNo: scrubText(raw.referenceNo, 120) || null,
    contactEmail,
    categories: source.defaultCategories ?? [],
    sourceAttribution: source.attributionText ?? null,
    relevanceScore: 0,
    scoreReasons: [],
    fingerprint: "",
    priorityScore: 0,
    staleState: "fresh" as const,
  };
  const classifier = options.classifier ?? new RuleClassifier();
  const scored = await classifier.score(provisional, terms, source);
  if (scored.score < (options.minScore ?? 20)) return { reason: "irrelevant" };
  const opportunity: NormalizedOpportunity = {
    ...provisional,
    categories: scored.categories,
    relevanceScore: scored.score,
    scoreReasons: scored.reasons,
  };
  opportunity.fingerprint = opportunityFingerprint(opportunity);
  opportunity.priorityScore = priorityScore(opportunity, now);
  return { opportunity };
}

export function priorityScore(
  o: Pick<NormalizedOpportunity, "deadlineAt" | "postedAt" | "eligibility" | "relevanceScore">,
  now = new Date(),
): number {
  const hours = o.deadlineAt ? (o.deadlineAt.getTime() - now.getTime()) / 3_600_000 : Infinity;
  const urgency = hours <= 0 ? -1000 : hours <= 48 ? 25 : hours <= 168 ? 15 : hours <= 504 ? 8 : 0;
  const ageDays = o.postedAt ? (now.getTime() - o.postedAt.getTime()) / 86_400_000 : Infinity;
  const freshness = ageDays <= 3 ? 10 : ageDays <= 14 ? 5 : 0;
  const eligibility = (
    {
      kenya: 10,
      east_africa: 8,
      africa: 6,
      worldwide: 5,
      restricted: -25,
      unknown: 0,
    } satisfies Record<Eligibility, number>
  )[o.eligibility];
  return Math.max(0, Math.min(1000, o.relevanceScore + urgency + freshness + eligibility));
}

export function classifyStale(
  deadlineAt: Date | null,
  lastSeenAt: Date,
  staleAfterDays: number,
  now = new Date(),
): NormalizedOpportunity["staleState"] {
  if (deadlineAt && deadlineAt <= now) return "closed";
  const age = (now.getTime() - lastSeenAt.getTime()) / 86_400_000;
  if (age > staleAfterDays) return "stale";
  if (age > staleAfterDays / 2) return "aging";
  return "fresh";
}
