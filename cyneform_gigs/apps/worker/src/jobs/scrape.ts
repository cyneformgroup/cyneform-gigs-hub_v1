import {
  and,
  db,
  eq,
  getNumber,
  gt,
  harvestRunErrors,
  harvestRuns,
  isNull,
  leadSources,
  leads,
  newId,
} from "@cyneform/db";
import type { ScrapeJob } from "@cyneform/queue";
import { runSource, type Tuning } from "@cyneform/scraper";
import type { PreviewResult } from "@cyneform/types";
import { SourceInputSchema } from "@cyneform/validators";
import type { Job } from "bullmq";
import { env } from "../env";
import { emit } from "../events";
import { notifyAdmins } from "../notify";
import { publish, throttledProgress } from "../progress";
import { previewOpportunitySource, runOpportunitySource } from "./opportunity-run";

async function tuning(maxPages?: number | null, onPage?: Tuning["onPage"]): Promise<Tuning> {
  return {
    maxPages: maxPages ?? (await getNumber("harvest.max_pages")),
    delayMs: await getNumber("harvest.delay_ms"),
    concurrency: await getNumber("harvest.concurrency"),
    timeoutS: await getNumber("harvest.timeout_s"),
    retries: await getNumber("harvest.retries"),
    windowDays: await getNumber("harvest.window_days"),
    userAgent: env.BOT_USER_AGENT,
    onPage,
  };
}

export async function processScrape(job: Job<ScrapeJob>) {
  const d = job.data;
  return d.kind === "preview"
    ? preview(d.input)
    : runSourceJob(d.sourceId, d.trigger, d.by ?? null);
}

async function preview(raw: unknown): Promise<PreviewResult> {
  const input = SourceInputSchema.parse(raw);
  if (["feed", "api", "ocds", "watch"].includes(input.connector ?? "")) {
    return previewOpportunitySource(input);
  }
  const t = await tuning();
  const r = await runSource(
    {
      startUrls: input.startUrls,
      config: input.config,
      category: input.category ?? null,
      include: input.includeKeywords,
      exclude: input.excludeKeywords,
    },
    { ...t, maxPages: Math.min(5, t.maxPages) },
  );
  return {
    pages: r.pages,
    blocked: r.blocked,
    acceptedTotal: r.gigs.length,
    accepted: r.gigs.slice(0, 15).map(({ gig }) => ({
      title: gig.title,
      startsAt: gig.startsAt.toISOString(),
      venue: gig.venue,
      url: gig.eventUrl,
    })),
    rejectedTotal: r.rejected.length,
    rejected: r.rejected.slice(0, 15),
    errors: r.errors.slice(0, 10),
  };
}

async function runSourceJob(sourceId: string, trigger: "schedule" | "manual", by: string | null) {
  const [src] = await db
    .select()
    .from(leadSources)
    .where(and(eq(leadSources.id, sourceId), isNull(leadSources.deletedAt)))
    .limit(1);
  if (!src) return { skipped: "source not found" };
  if (src.connector === "manual" || src.connector === "email") {
    return { skipped: "Manual and email sources are ingested through their dedicated workflows" };
  }
  if (
    src.connector !== "manual" &&
    src.connector !== "email" &&
    (src.automationAllowed !== "yes" || !src.tosCheckedAt)
  ) {
    return { skipped: "Terms not confirmed for this source" };
  }

  const recent = new Date(Date.now() - 30 * 60_000);
  const [busy] = await db
    .select({ id: harvestRuns.id })
    .from(harvestRuns)
    .where(
      and(
        eq(harvestRuns.sourceId, sourceId),
        eq(harvestRuns.status, "running"),
        gt(harvestRuns.startedAt, recent),
      ),
    )
    .limit(1);
  if (busy) return { skipped: "already running" };

  const runId = newId();
  await db
    .insert(harvestRuns)
    .values({ id: runId, sourceId, trigger, startedBy: by, status: "running" });
  publish({ type: "run.started", runId, sourceId, sourceName: src.name, trigger });

  try {
    if (["feed", "api", "ocds", "watch"].includes(src.connector)) {
      return await runOpportunitySource(src, runId);
    }
    const filters = JSON.parse(src.filters) as {
      include: string[];
      exclude: string[];
    };
    const r = await runSource(
      {
        startUrls: JSON.parse(src.startUrls),
        config: JSON.parse(src.config),
        category: src.category,
        include: filters.include,
        exclude: filters.exclude,
      },
      await tuning(src.maxPages, throttledProgress(runId, sourceId)),
    );

    let added = 0;
    let duplicates = 0;
    const publishedIds: string[] = [];
    for (const { gig, fingerprint, ownUrl } of r.gigs) {
      if (ownUrl) {
        const [hit] = await db
          .select({ id: leads.id })
          .from(leads)
          .where(eq(leads.eventUrl, gig.eventUrl))
          .limit(1);
        if (hit) {
          duplicates++;
          continue;
        }
      }
      const id = newId();
      const [res] = await db
        .insert(leads)
        .ignore()
        .values({
          id,
          sourceId,
          runId,
          fingerprint,
          title: gig.title,
          description: gig.description,
          clientName: gig.clientName,
          venue: gig.venue,
          location: gig.location,
          category: gig.category,
          budget: gig.budget,
          currency: gig.currency,
          startsAt: gig.startsAt,
          endsAt: gig.endsAt,
          eventUrl: gig.eventUrl,
          contacts: JSON.stringify(gig.contacts),
          status: src.autoPublish ? "new" : "pending_review",
          publishedAt: src.autoPublish ? new Date() : null,
        });
      if (res.affectedRows === 1) {
        added++;
        if (src.autoPublish) publishedIds.push(id);
      } else {
        duplicates++; // unique fingerprint = same gig already stored
      }
    }
    if (publishedIds.length) {
      await emit({ type: "lead.published", leadIds: publishedIds }).catch((e) =>
        console.error("[scrape] could not emit lead.published:", (e as Error).message),
      );
    }

    const alertPct = await getNumber("harvest.error_alert_pct");
    const rate = (100 * r.errors.length) / Math.max(1, r.pages + r.errors.length);
    const health = r.blocked
      ? "blocked"
      : r.pages === 0
        ? "failed"
        : rate > alertPct || r.found === 0
          ? "degraded"
          : "healthy";
    const status = r.pages === 0 ? "failed" : r.errors.length ? "partial" : "success";

    await db
      .update(harvestRuns)
      .set({
        status,
        finishedAt: new Date(),
        pages: r.pages,
        found: r.found,
        added,
        duplicates,
        rejected: r.rejected.length,
        errorCount: r.errors.length,
      })
      .where(eq(harvestRuns.id, runId));
    if (r.errors.length) {
      await db.insert(harvestRunErrors).values(
        r.errors.slice(0, 100).map((e) => ({
          runId,
          url: e.url.slice(0, 500),
          stage: e.stage,
          message: e.message,
        })),
      );
    }
    await db
      .update(leadSources)
      .set({ health, lastRunAt: new Date() })
      .where(eq(leadSources.id, sourceId));
    publish({
      type: "run.finished",
      runId,
      sourceId,
      sourceName: src.name,
      status,
      pages: r.pages,
      found: r.found,
      added,
      duplicates,
      rejected: r.rejected.length,
      error: r.errors[0]?.message,
    });

    if (health !== "healthy" && health !== src.health) {
      await notifyAdmins({
        title: `Source "${src.name}" is ${health}`,
        body: r.blocked
          ? "The site blocked access. Check its terms."
          : "Check the run history for details.",
        link: "/sources",
      });
    }
    console.log(
      `[scrape] ${src.name}: pages=${r.pages} found=${r.found} added=${added} dup=${duplicates} rejected=${r.rejected.length} errors=${r.errors.length} -> ${health}`,
    );
    return { runId, added };
  } catch (err) {
    const message = (err as Error).message.slice(0, 500);
    await db
      .update(harvestRuns)
      .set({ status: "failed", finishedAt: new Date(), errorCount: 1 })
      .where(eq(harvestRuns.id, runId));
    await db.insert(harvestRunErrors).values({ runId, url: null, stage: "crash", message });
    await db
      .update(leadSources)
      .set({ health: "failed", lastRunAt: new Date() })
      .where(eq(leadSources.id, sourceId));
    publish({
      type: "run.finished",
      runId,
      sourceId,
      sourceName: src.name,
      status: "failed",
      pages: 0,
      found: 0,
      added: 0,
      duplicates: 0,
      rejected: 0,
      error: message,
    });
    throw err;
  }
}
