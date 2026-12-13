import {
  and,
  db,
  eq,
  getNumber,
  harvestRunErrors,
  harvestRuns,
  leadEvents,
  leadSourceLinks,
  leadSources,
  leads,
  newId,
  serviceTerms,
  sourceItemState,
} from "@cyneform/db";
import type {
  Connector,
  ConnectorContext,
  ConnectorResult,
  RawOpportunity,
  ServiceTerm,
} from "@cyneform/scraper";
import {
  ApiConfigSchema,
  apiConnector,
  DEFAULT_SERVICE_TERMS,
  FeedConfigSchema,
  feedConnector,
  normalizeOpportunity,
  OcdsConfigSchema,
  ocdsConnector,
  WatchConfigSchema,
  watchConnector,
} from "@cyneform/scraper";
import type { PreviewResult, SourceInput } from "@cyneform/types";
import { emit } from "../events";
import { huntFetch } from "../hunting";
import { notifyAdmins } from "../notify";
import { publish } from "../progress";

const connectors: Record<string, Connector<unknown>> = {
  feed: feedConnector,
  api: apiConnector,
  ocds: ocdsConnector,
  watch: watchConnector,
};
let termsCache: { at: number; terms: ServiceTerm[] } | undefined;

async function loadTerms(): Promise<ServiceTerm[]> {
  if (termsCache && Date.now() - termsCache.at < 60_000) return termsCache.terms;
  const rows = await db.select().from(serviceTerms).where(eq(serviceTerms.active, true));
  const terms = rows.length
    ? rows.map((r) => ({
        category: r.category,
        term: r.term,
        kind: r.kind as ServiceTerm["kind"],
        weight: r.weight,
        active: r.active,
      }))
    : DEFAULT_SERVICE_TERMS;
  termsCache = { at: Date.now(), terms };
  return terms;
}

export async function runOpportunitySource(
  source: typeof leadSources.$inferSelect,
  runId: string,
  importedItems?: RawOpportunity[],
) {
  let result: ConnectorResult;
  if (importedItems) {
    result = { items: importedItems, pages: 1, errors: [], blocked: false };
  } else {
    const connector = connectors[source.connector];
    if (!connector) throw new Error(`Connector "${source.connector}" is not implemented yet`);
    const rawConfig = source.connectorConfig;
    const config = connector.configSchema.parse(rawConfig);
    const state: ConnectorContext["state"] = {
      async get(itemKey) {
        const [row] = await db
          .select()
          .from(sourceItemState)
          .where(and(eq(sourceItemState.sourceId, source.id), eq(sourceItemState.itemKey, itemKey)))
          .limit(1);
        return row ?? null;
      },
      async set(itemKey, value) {
        await db
          .insert(sourceItemState)
          .values({ sourceId: source.id, itemKey, ...value })
          .onDuplicateKeyUpdate({ set: { ...value, updatedAt: new Date() } });
      },
    };
    const ctx: ConnectorContext = {
      source: {
        id: source.id,
        name: source.name,
        startUrls: JSON.parse(source.startUrls),
        config: rawConfig,
        maxItemsPerRun: source.maxItemsPerRun,
      },
      fetch: huntFetch,
      state,
      maxPages: source.maxPages ?? 50,
    };
    result = await connector.run(ctx, config);
  }
  const terms = await loadTerms();
  const minScore = await getNumber("hunt.minScoreToStore");
  const autoApproveScore = await getNumber("hunt.autoApproveScore");
  const notifyScore = await getNumber("hunt.notifyScore");
  const rejectedByReason: Record<string, number> = {};
  const acceptedLeadIds: string[] = [];
  const notifyItems: Array<{
    id: string;
    title: string;
    kind: string;
    score: number;
    deadlineAt: string | null;
  }> = [];
  let added = 0;
  let duplicates = 0;

  for (const raw of result.items) {
    const normalized = await normalizeOpportunity(
      raw,
      {
        sourceUrl: source.startUrls ? JSON.parse(source.startUrls)[0] : "https://example.invalid/",
        name: source.name,
        defaultKind: source.defaultKind as RawOpportunity["kind"],
        defaultCategories: source.defaultCategories ?? [],
        priorityWeight: source.priorityWeight,
        attributionText: source.attributionText,
      },
      terms,
      {
        minScore,
        collectContactEmail:
          source.connector !== "api" ||
          (source.connectorConfig as { collectContactEmail?: boolean }).collectContactEmail !==
            false,
      },
    );
    if (!normalized.opportunity) {
      const reason = normalized.reason ?? "unknown";
      rejectedByReason[reason] = (rejectedByReason[reason] ?? 0) + 1;
      continue;
    }
    const opportunity = normalized.opportunity;
    const [existingUrl] = await db
      .select()
      .from(leads)
      .where(eq(leads.eventUrl, opportunity.url))
      .limit(1);
    const [existingKey] = opportunity.sourceItemId
      ? await db
          .select()
          .from(leads)
          .where(
            and(eq(leads.sourceId, source.id), eq(leads.sourceItemId, opportunity.sourceItemId)),
          )
          .limit(1)
      : [];
    const [existingFingerprint] = await db
      .select()
      .from(leads)
      .where(eq(leads.fingerprint, opportunity.fingerprint))
      .limit(1);
    const existing = existingKey ?? existingUrl ?? existingFingerprint;
    if (existing) {
      duplicates++;
      await db.update(leads).set({ lastSeenAt: new Date() }).where(eq(leads.id, existing.id));
      await db
        .insert(leadSourceLinks)
        .values({ leadId: existing.id, sourceId: source.id, url: opportunity.url })
        .onDuplicateKeyUpdate({ set: { url: opportunity.url, seenAt: new Date() } });
      continue;
    }
    const id = newId();
    const status = opportunity.relevanceScore >= autoApproveScore ? "new" : "pending_review";
    const contacts = {
      emails: opportunity.contactEmail ? [opportunity.contactEmail] : [],
      phones: [],
      handles: [],
      websites: [],
    };
    await db.insert(leads).values({
      id,
      sourceId: source.id,
      runId,
      title: opportunity.title,
      description: opportunity.description,
      clientName: opportunity.organization,
      organization: opportunity.organization,
      venue: null,
      location: opportunity.locationText,
      locationText: opportunity.locationText,
      category: opportunity.categories[0] ?? source.category,
      categories: opportunity.categories,
      budget: opportunity.budgetMin ?? opportunity.budgetMax,
      currency: opportunity.budgetCurrency,
      budgetMin: opportunity.budgetMin,
      budgetMax: opportunity.budgetMax,
      budgetCurrency: opportunity.budgetCurrency,
      startsAt: opportunity.eventStartAt,
      eventStartAt: opportunity.eventStartAt,
      endsAt: null,
      postedAt: opportunity.postedAt,
      deadlineAt: opportunity.deadlineAt,
      eventUrl: opportunity.url,
      applyUrl: opportunity.applyUrl,
      contactEmail: opportunity.contactEmail,
      referenceNo: opportunity.referenceNo,
      kind: opportunity.kind,
      countryCode: opportunity.countryCode,
      remote: opportunity.remote,
      eligibility: opportunity.eligibility,
      relevanceScore: opportunity.relevanceScore,
      scoreReasons: opportunity.scoreReasons,
      priorityScore: opportunity.priorityScore,
      sourceAttribution: opportunity.sourceAttribution,
      sourceItemId: opportunity.sourceItemId,
      firstSeenAt: new Date(),
      lastSeenAt: new Date(),
      staleState: "fresh",
      fingerprint: opportunity.fingerprint,
      contacts: JSON.stringify(contacts),
      status,
      publishedAt: status === "new" ? new Date() : null,
    });
    await db.insert(leadEvents).values({
      id: newId(),
      leadId: id,
      type: "created",
      data: {
        kind: opportunity.kind,
        relevanceScore: opportunity.relevanceScore,
        sourceId: source.id,
      },
    });
    await db
      .insert(leadSourceLinks)
      .values({ leadId: id, sourceId: source.id, url: opportunity.url });
    added++;
    if (status === "new") acceptedLeadIds.push(id);
    if (opportunity.relevanceScore >= notifyScore)
      notifyItems.push({
        id,
        title: opportunity.title,
        kind: opportunity.kind,
        score: opportunity.relevanceScore,
        deadlineAt: opportunity.deadlineAt?.toISOString() ?? null,
      });
  }

  const stats = {
    fetched: result.items.length,
    accepted: added,
    rejected: rejectedByReason,
    duplicates,
    errors: result.errors.length,
  };
  const errorCount = result.errors.length;
  const health = result.blocked
    ? "blocked"
    : result.pages === 0
      ? "failed"
      : errorCount || !added
        ? "degraded"
        : "healthy";
  const status = result.pages === 0 ? "failed" : errorCount ? "partial" : "success";
  await db
    .update(harvestRuns)
    .set({
      status,
      finishedAt: new Date(),
      pages: result.pages,
      found: result.items.length,
      added,
      duplicates,
      rejected: Object.values(rejectedByReason).reduce((sum, count) => sum + count, 0),
      errorCount,
      stats,
    })
    .where(eq(harvestRuns.id, runId));
  if (result.errors.length)
    await db.insert(harvestRunErrors).values(
      result.errors.slice(0, 100).map((e) => ({
        runId,
        url: e.url.slice(0, 500),
        stage: e.stage,
        message: e.message.slice(0, 500),
      })),
    );
  await db
    .update(leadSources)
    .set({
      health,
      lastRunAt: new Date(),
      lastSuccessAt: status === "success" ? new Date() : undefined,
      lastError: result.errors[0]?.message ?? null,
    })
    .where(eq(leadSources.id, source.id));
  publish({
    type: "run.finished",
    runId,
    sourceId: source.id,
    sourceName: source.name,
    status,
    pages: result.pages,
    found: result.items.length,
    added,
    duplicates,
    rejected: Object.values(rejectedByReason).reduce((sum, count) => sum + count, 0),
    error: result.errors[0]?.message,
  });
  if (acceptedLeadIds.length) await emit({ type: "lead.published", leadIds: acceptedLeadIds });
  for (const item of notifyItems) publish({ type: "opportunity.created", ...item });
  if (health !== "healthy" && health !== source.health)
    await notifyAdmins({
      title: `Source "${source.name}" is ${health}`,
      body: result.blocked
        ? "The site blocked access. Review its terms and access policy."
        : "Check the run history for details.",
      link: "/sources",
    });
  return { runId, added };
}

export async function previewOpportunitySource(input: SourceInput): Promise<PreviewResult> {
  const connectorId =
    input.connector ?? (input.config.strategy === "selectors" ? "html" : input.config.strategy);
  const connector = connectors[connectorId];
  if (!connector)
    throw new Error(
      `Connector "${connectorId}" cannot be previewed through the opportunity pipeline`,
    );
  const config = connector.configSchema.parse(input.connectorConfig ?? {});
  const previewSource = {
    id: "preview",
    name: input.name,
    startUrls: input.startUrls,
    config: input.connectorConfig ?? {},
    maxItemsPerRun: 25,
  };
  const ctx: ConnectorContext = {
    source: previewSource,
    fetch: huntFetch,
    state: { get: async () => null, set: async () => undefined },
    maxPages: 5,
  };
  const result = await connector.run(ctx, config);
  const scored: NonNullable<PreviewResult["scored"]> = [];
  const accepted: PreviewResult["accepted"] = [];
  const rejected: PreviewResult["rejected"] = [];
  const terms = await loadTerms();
  const minScore = await getNumber("hunt.minScoreToStore");
  for (const raw of result.items.slice(0, 25)) {
    const normalized = await normalizeOpportunity(
      raw,
      {
        sourceUrl: input.startUrls[0] ?? "https://preview.invalid/",
        name: input.name,
        defaultKind: input.defaultKind,
        defaultCategories: input.defaultCategories,
        priorityWeight: input.priorityWeight,
        attributionText: input.attributionText,
      },
      terms,
      {
        minScore,
        collectContactEmail:
          connectorId !== "api" ||
          (input.connectorConfig as { collectContactEmail?: boolean }).collectContactEmail !==
            false,
      },
    );
    const title = normalized.opportunity?.title ?? (raw.title ?? "(untitled)").slice(0, 255);
    const kind = normalized.opportunity?.kind ?? raw.kind ?? input.defaultKind;
    const score = normalized.opportunity?.relevanceScore ?? 0;
    scored.push({
      title,
      kind,
      score,
      accepted: !!normalized.opportunity,
      reason: normalized.reason ?? null,
      categories: normalized.opportunity?.categories ?? [],
    });
    if (normalized.opportunity) {
      const o = normalized.opportunity;
      accepted.push({
        title: o.title,
        startsAt: (o.eventStartAt ?? o.deadlineAt ?? o.postedAt)?.toISOString() ?? "",
        venue: o.locationText,
        url: o.applyUrl ?? o.url,
      });
    } else rejected.push({ title, reason: normalized.reason ?? "Rejected" });
  }
  return {
    pages: result.pages,
    blocked: result.blocked,
    acceptedTotal: accepted.length,
    accepted,
    rejectedTotal: rejected.length,
    rejected,
    errors: result.errors.slice(0, 10),
    scored,
  };
}

export function parseConnectorConfig(connector: string, value: unknown) {
  if (connector === "feed") return FeedConfigSchema.parse(value);
  if (connector === "api") return ApiConfigSchema.parse(value);
  if (connector === "ocds") return OcdsConfigSchema.parse(value);
  if (connector === "watch") return WatchConfigSchema.parse(value);
  return value;
}
