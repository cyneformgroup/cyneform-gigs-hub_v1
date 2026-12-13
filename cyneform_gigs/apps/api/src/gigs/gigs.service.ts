import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  leadClaims,
  leadEvents,
  leadSourceLinks,
  leadSources,
  leads,
  like,
  lte,
  ne,
  newId,
  or,
  serviceTerms,
} from "@cyneform/db";
import { normalizeOpportunity } from "@cyneform/scraper/pipeline";
import { DEFAULT_SERVICE_TERMS } from "@cyneform/scraper/pipeline/terms";
import type {
  GigItem,
  GigPage,
  GigQuery,
  LeadStatus,
  QuickAddInput,
  ReviewGigsInput,
  ReviewResult,
} from "@cyneform/types";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { SQL } from "drizzle-orm";
import { sql } from "drizzle-orm";
import type { AuthUser } from "../access/auth-user";
import { AuditService } from "../audit/audit.service";
import type { ClientInfo } from "../common/client-info";
import { badRequest, conflict } from "../common/errors";
import { DB, type Db } from "../database/database.module";
import { GigNotifier } from "./gig-notifier.service";

type Row = typeof leads.$inferSelect;
const toItem = (
  l: Row,
  sourceName: string | null,
  attributionRequired: boolean,
  me: string,
  claimExpiresAt: Date | null,
): GigItem => ({
  id: l.id,
  title: l.title,
  description: l.description,
  clientName: l.clientName,
  venue: l.venue,
  location: l.location,
  category: l.category,
  budget: l.budget,
  currency: l.currency,
  startsAt: (l.startsAt ?? l.deadlineAt ?? l.postedAt ?? l.createdAt).toISOString(),
  endsAt: l.endsAt?.toISOString() ?? null,
  eventUrl: l.eventUrl,
  contacts: JSON.parse(l.contacts),
  status: l.status,
  sourceName,
  createdAt: l.createdAt.toISOString(),
  publishedAt: l.publishedAt?.toISOString() ?? null,
  rejectReason: l.rejectReason,
  claimedByMe: l.claimedBy === me,
  claimExpiresAt: claimExpiresAt?.toISOString() ?? null,
  kind: l.kind as GigItem["kind"],
  organization: l.organization,
  postedAt: l.postedAt?.toISOString() ?? null,
  deadlineAt: l.deadlineAt?.toISOString() ?? null,
  budgetMin: l.budgetMin,
  budgetMax: l.budgetMax,
  budgetCurrency: l.budgetCurrency,
  locationText: l.locationText,
  countryCode: l.countryCode,
  remote: l.remote as GigItem["remote"],
  eligibility: l.eligibility as GigItem["eligibility"],
  applyUrl: l.applyUrl,
  relevanceScore: l.relevanceScore,
  scoreReasons: l.scoreReasons,
  priorityScore: l.priorityScore,
  categories: l.categories,
  sourceAttribution: l.sourceAttribution ?? (attributionRequired ? sourceName : null),
  attributionRequired,
  staleState: l.staleState as GigItem["staleState"],
});

@Injectable()
export class GigsService {
  private readonly log = new Logger(GigsService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(GigNotifier) private readonly notifier: GigNotifier,
  ) {}

  /** Reviewers see every status. BDPs see upcoming published gigs plus the one they hold. */
  async list(q: GigQuery, actor: AuthUser): Promise<GigPage> {
    const reviewer = actor.permissions.has("gigs.review");
    const status = reviewer ? q.status : "new";
    const now = new Date();
    const eventOpen = and(eq(leads.kind, "event"), gt(leads.eventStartAt, now));
    const opportunityOpen = and(
      ne(leads.kind, "event"),
      or(isNull(leads.deadlineAt), gt(leads.deadlineAt, now)),
    );
    const available = and(
      or(eventOpen, opportunityOpen),
      q.includeStale
        ? undefined
        : and(ne(leads.staleState, "stale"), ne(leads.staleState, "closed")),
    );
    const conds: (SQL | undefined)[] = [
      reviewer
        ? eq(leads.status, status)
        : or(
            and(eq(leads.status, "new"), available),
            and(eq(leads.status, "claimed"), eq(leads.claimedBy, actor.id)),
          ),
    ];
    if (q.sourceId) conds.push(eq(leads.sourceId, q.sourceId));
    if (q.kind) conds.push(eq(leads.kind, q.kind));
    if (q.category)
      conds.push(or(eq(leads.category, q.category), like(leads.categories, `%"${q.category}"%`)));
    if (q.eligibility) conds.push(eq(leads.eligibility, q.eligibility));
    if (q.minScore != null) conds.push(gt(leads.relevanceScore, q.minScore - 1));
    if (q.closingWithinDays)
      conds.push(
        and(
          gt(leads.deadlineAt, now),
          lte(leads.deadlineAt, new Date(now.getTime() + q.closingWithinDays * 86_400_000)),
        ),
      );
    if (!q.includeStale)
      conds.push(and(ne(leads.staleState, "stale"), ne(leads.staleState, "closed")));
    if (q.search)
      conds.push(
        or(
          like(leads.title, `%${q.search}%`),
          like(leads.organization, `%${q.search}%`),
          like(leads.venue, `%${q.search}%`),
          like(leads.description, `%${q.search}%`),
        ),
      );
    const where = and(...conds);

    const [t] = await this.db.select({ total: count() }).from(leads).where(where);
    const rows = await this.db
      .select({
        l: leads,
        sourceName: leadSources.name,
        attributionRequired: leadSources.attributionRequired,
        claimExpiresAt: leadClaims.expiresAt,
      })
      .from(leads)
      .leftJoin(leadSources, eq(leadSources.id, leads.sourceId))
      .leftJoin(leadClaims, eq(leadClaims.leadId, leads.id))
      .where(where)
      .orderBy(
        q.sort === "deadline"
          ? asc(leads.deadlineAt)
          : q.sort === "posted"
            ? desc(leads.postedAt)
            : q.sort === "score"
              ? desc(leads.relevanceScore)
              : desc(leads.priorityScore),
        asc(sql`COALESCE(${leads.deadlineAt}, ${leads.eventStartAt}, ${leads.startsAt})`),
      )
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize);

    const counts: Record<string, number> = {};
    if (reviewer) {
      for (const g of await this.db
        .select({ status: leads.status, n: count() })
        .from(leads)
        .groupBy(leads.status))
        counts[g.status] = Number(g.n);
    }
    return {
      items: rows.map((r) =>
        toItem(r.l, r.sourceName, r.attributionRequired ?? false, actor.id, r.claimExpiresAt),
      ),
      total: Number(t?.total ?? 0),
      page: q.page,
      pageSize: q.pageSize,
      counts,
    };
  }

  async quickAdd(input: QuickAddInput, actor: AuthUser, client?: ClientInfo) {
    const termsRows = await this.db
      .select()
      .from(serviceTerms)
      .where(eq(serviceTerms.active, true));
    const terms = termsRows.length
      ? termsRows.map((r) => ({
          category: r.category,
          term: r.term,
          kind: r.kind as "phrase" | "word" | "negative",
          weight: r.weight,
          active: r.active,
        }))
      : DEFAULT_SERVICE_TERMS;
    const normalized = await normalizeOpportunity(
      {
        title: input.title,
        url: input.url,
        applyUrl: input.url,
        description: input.note,
        deadlineAt: input.deadlineAt,
        eventStartAt: input.eventStartAt,
        kind: input.kind,
        contactEmail: input.note,
      },
      {
        sourceUrl: "https://manual.invalid/",
        name: "Manual",
        defaultKind: input.kind,
        attributionText: input.foundOn,
      },
      terms,
      { minScore: 0 },
    );
    if (!normalized.opportunity)
      throw badRequest(
        "INVALID_OPPORTUNITY",
        normalized.reason ?? "This opportunity could not be saved.",
      );
    const opportunity = normalized.opportunity;
    const manualSourceId = "00000000-0000-4000-8000-000000000013";
    const [duplicate] = await this.db
      .select({ id: leads.id })
      .from(leads)
      .where(
        or(eq(leads.eventUrl, opportunity.url), eq(leads.fingerprint, opportunity.fingerprint)),
      )
      .limit(1);
    if (duplicate)
      throw conflict("DUPLICATE_OPPORTUNITY", "This opportunity is already in the hunter.");

    const id = newId();
    const now = new Date();
    await this.db.insert(leads).values({
      id,
      sourceId: manualSourceId,
      title: opportunity.title,
      description: opportunity.description,
      kind: opportunity.kind,
      organization: null,
      clientName: null,
      venue: null,
      location: opportunity.locationText,
      locationText: opportunity.locationText,
      category: opportunity.categories[0] ?? null,
      categories: opportunity.categories,
      budget: opportunity.budgetMin ?? opportunity.budgetMax,
      currency: opportunity.budgetCurrency,
      budgetMin: opportunity.budgetMin,
      budgetMax: opportunity.budgetMax,
      budgetCurrency: opportunity.budgetCurrency,
      startsAt: opportunity.eventStartAt,
      eventStartAt: opportunity.eventStartAt,
      deadlineAt: opportunity.deadlineAt,
      postedAt: opportunity.postedAt,
      eventUrl: opportunity.url,
      applyUrl: opportunity.applyUrl,
      contacts: JSON.stringify({
        emails: opportunity.contactEmail ? [opportunity.contactEmail] : [],
        phones: [],
        handles: [],
        websites: [],
      }),
      contactEmail: opportunity.contactEmail,
      referenceNo: null,
      countryCode: opportunity.countryCode,
      remote: opportunity.remote,
      eligibility: opportunity.eligibility,
      relevanceScore: opportunity.relevanceScore,
      scoreReasons: opportunity.scoreReasons,
      priorityScore: opportunity.priorityScore,
      sourceAttribution: input.foundOn,
      firstSeenAt: now,
      lastSeenAt: now,
      staleState: "fresh",
      fingerprint: opportunity.fingerprint,
      status: "new",
      publishedAt: now,
    });
    await this.db.insert(leadEvents).values({
      id: newId(),
      leadId: id,
      type: "created",
      data: { kind: opportunity.kind, source: "manual", actorId: actor.id },
    });
    await this.db
      .insert(leadSourceLinks)
      .values({ leadId: id, sourceId: manualSourceId, url: opportunity.url });
    await this.audit.record({
      actor,
      action: "gigs.quick_added",
      targetType: "gig",
      targetId: id,
      details: { kind: opportunity.kind, foundOn: input.foundOn },
      client,
    });
    await this.notifier.announce([id]);
    return { id, title: opportunity.title, score: opportunity.relevanceScore };
  }

  async review(
    input: ReviewGigsInput,
    actor: AuthUser,
    client?: ClientInfo,
  ): Promise<ReviewResult> {
    const approve = input.action === "approve";
    const from: LeadStatus[] = approve ? ["pending_review", "rejected"] : ["pending_review", "new"];
    const now = new Date();

    const rows = await this.db
      .select({ id: leads.id, startsAt: leads.startsAt })
      .from(leads)
      .where(and(inArray(leads.id, input.ids), inArray(leads.status, from)));
    const ids = rows.filter((r) => !approve || !r.startsAt || r.startsAt > now).map((r) => r.id); // never publish past events

    if (ids.length > 0) {
      await this.db
        .update(leads)
        .set(
          approve
            ? {
                status: "new",
                publishedAt: now,
                reviewedBy: actor.id,
                reviewedAt: now,
                rejectReason: null,
              }
            : {
                status: "rejected",
                publishedAt: null,
                reviewedBy: actor.id,
                reviewedAt: now,
                rejectReason: input.reason ?? null,
              },
        )
        .where(inArray(leads.id, ids));
      await this.audit.record({
        actor,
        action: approve ? "gigs.approved" : "gigs.rejected",
        targetType: "gig",
        targetId: ids[0] ?? "batch",
        details: {
          count: ids.length,
          ids: ids.slice(0, 50),
          reason: input.reason,
        },
        client,
      });
      if (approve)
        void this.notifier
          .announce(ids)
          .catch((e) => this.log.error(`Announce failed: ${(e as Error).message}`));
    }
    return { updated: ids.length, skipped: input.ids.length - ids.length };
  }
}
