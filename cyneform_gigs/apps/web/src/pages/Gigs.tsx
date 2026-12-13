import type { GigItem, GigPage, ReviewGigsInput, ReviewResult } from "@cyneform/types";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { Countdown, useMyClaims } from "../components/ClaimBlock";
import { OutreachModal } from "../components/OutreachModal";
import { PageHeader } from "../components/PageHeader";
import { ConfirmDialog } from "../components/PromptDialog";
import { QuickAddDialog } from "../components/QuickAddDialog";
import { StatusPill } from "../components/StatusPill";
import { Alert, Button, Card } from "../components/ui";
import { api, messageOf } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useOpportunityLive } from "../lib/useLive";

const TABS = [
  ["pending_review", "Pending review"],
  ["new", "Published"],
  ["claimed", "Claimed"],
  ["outreach_sent", "Outreach sent"],
  ["rejected", "Rejected"],
] as const;
const input =
  "h-9 rounded-lg border border-input bg-muted/40 px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none";
const money = (g: GigItem) =>
  g.budget != null ? `${g.currency ?? ""} ${g.budget.toLocaleString()}`.trim() : "—";

export function Gigs() {
  useOpportunityLive();
  const { can } = useAuth();
  const reviewer = can("gigs.review");
  const canClaim = can("gigs.claim");
  const canAssign = can("gigs.assign");
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<string>(reviewer ? "pending_review" : "new");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [eligibility, setEligibility] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [closingWithinDays, setClosingWithinDays] = useState("");
  const [sort, setSort] = useState("priority");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [outreachFor, setOutreachFor] = useState<GigItem | null>(null);
  const [releaseFor, setReleaseFor] = useState<GigItem | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const myClaims = useMyClaims();
  const hasClaim = (myClaims.data?.length ?? 0) > 0;

  const gigs = useQuery({
    queryKey: ["gigs", status, q, kind, eligibility, minScore, closingWithinDays, sort, page],
    queryFn: () =>
      api<GigPage>(
        `/gigs?${new URLSearchParams({ status, page: String(page), sort, minScore: String(minScore), ...(q ? { search: q } : {}), ...(kind ? { kind } : {}), ...(eligibility ? { eligibility } : {}), ...(closingWithinDays ? { closingWithinDays } : {}) })}`,
      ),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["gigs"] });
    queryClient.invalidateQueries({ queryKey: ["my-claims"] });
  };

  const review = useMutation({
    mutationFn: (body: ReviewGigsInput) =>
      api<ReviewResult>("/gigs/review", { method: "POST", body }),
    onSuccess: (r) => {
      setPicked(new Set());
      setReason("");
      setMsg(
        `${r.updated} updated${r.skipped ? `, ${r.skipped} skipped (already changed or event date passed)` : ""}.`,
      );
      refresh();
    },
  });
  const claim = useMutation({
    mutationFn: (id: string) => api<unknown>(`/gigs/${id}/claim`, { method: "POST" }),
    onSuccess: () => {
      setMsg("Lead claimed. Send your outreach before the timer runs out.");
      refresh();
    },
    onError: refresh, // someone else may have won: show the fresh list
  });
  const release = useMutation({
    mutationFn: (id: string) => api<void>(`/gigs/${id}/release`, { method: "POST" }),
    onSuccess: () => {
      setMsg("Lead released back to the pool.");
      refresh();
    },
  });

  const items = gigs.data?.items ?? [];
  const pages = Math.max(1, Math.ceil((gigs.data?.total ?? 0) / (gigs.data?.pageSize ?? 50)));
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const act = (action: "approve" | "reject") =>
    review.mutate({ ids: [...picked], action, reason: reason || undefined });
  const reviewable = status === "pending_review" || status === "new" || status === "rejected";
  const error = claim.error ?? release.error ?? review.error;
  const cols = reviewer ? 9 : 7;

  return (
    <div className="space-y-4">
      <PageHeader
        title={reviewer ? "Gigs" : "Available gigs"}
        description={
          reviewer
            ? "Review what the hunter found. Approving publishes gigs and notifies admins and BDPs."
            : "Claim a gig, then send your outreach before the timer ends."
        }
        actions={
          canClaim ? <Button onClick={() => setQuickAddOpen(true)}>Quick Add</Button> : undefined
        }
      />

      {reviewer && (
        <div className="mt-4 flex flex-wrap gap-2">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setStatus(key);
                setPage(1);
                setPicked(new Set());
              }}
              aria-pressed={status === key}
              className={`min-h-9 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
                status === key
                  ? "border-primary/30 bg-accent text-accent-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-muted/60"
              }`}
            >
              {label} ({gigs.data?.counts[key] ?? 0})
            </button>
          ))}
        </div>
      )}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(search);
          setPage(1);
        }}
      >
        <input
          className={`${input} w-full max-w-sm`}
          aria-label="Search gigs"
          placeholder="Search title or venue"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button type="submit">Search</Button>
        <select
          className={input}
          aria-label="Opportunity kind"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All kinds</option>
          <option value="tender">Tender</option>
          <option value="freelance">Freelance</option>
          <option value="job">Job</option>
          <option value="event">Event</option>
          <option value="signal">Signal</option>
        </select>
        <select
          className={input}
          aria-label="Eligibility"
          value={eligibility}
          onChange={(e) => {
            setEligibility(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Any eligibility</option>
          <option value="kenya">Kenya</option>
          <option value="east_africa">East Africa</option>
          <option value="africa">Africa</option>
          <option value="worldwide">Worldwide</option>
          <option value="restricted">Restricted</option>
          <option value="unknown">Unknown</option>
        </select>
        <select
          className={input}
          aria-label="Closing window"
          value={closingWithinDays}
          onChange={(e) => {
            setClosingWithinDays(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Any deadline</option>
          <option value="3">Closes in 3 days</option>
          <option value="7">7 days</option>
          <option value="14">14 days</option>
          <option value="30">30 days</option>
        </select>
        <label className="flex items-center gap-2 rounded-md border border-input px-3 text-xs">
          Minimum score{" "}
          <input
            aria-label="Minimum score"
            type="range"
            min="0"
            max="100"
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
          />{" "}
          {minScore}
        </label>
        <select
          className={input}
          aria-label="Sort opportunities"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="priority">Best match</option>
          <option value="deadline">Closing soon</option>
          <option value="posted">Newest</option>
          <option value="score">Highest score</option>
        </select>
      </form>

      <div className="mt-4 space-y-2 empty:hidden">
        {msg && !error && <Alert tone="success">{msg}</Alert>}
        {error && <Alert tone="error">{messageOf(error)}</Alert>}
        {gigs.error && <Alert tone="error">{messageOf(gigs.error)}</Alert>}
      </div>

      {reviewer && reviewable && picked.size > 0 && (
        <Card className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">{picked.size} selected</span>
          {status !== "new" && (
            <Button disabled={review.isPending} onClick={() => act("approve")}>
              Approve and publish
            </Button>
          )}
          {status !== "rejected" && (
            <>
              <input
                className={`${input} w-56`}
                placeholder="Reason (required to reject)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button
                variant="danger"
                disabled={review.isPending || reason.trim().length < 3}
                onClick={() => act("reject")}
              >
                {status === "new" ? "Unpublish" : "Reject"}
              </Button>
            </>
          )}
        </Card>
      )}

      <Card className="overflow-hidden p-0">
        <div className="divide-y divide-border lg:hidden">
          {items.map((g) => (
            <article key={g.id} className={`space-y-3 p-4 ${g.claimedByMe ? "bg-accent/40" : ""}`}>
              <div className="flex min-w-0 items-start gap-3">
                {reviewer && reviewable && (
                  <input
                    type="checkbox"
                    aria-label={`Select ${g.title}`}
                    checked={picked.has(g.id)}
                    onChange={() => toggle(g.id)}
                    className="mt-1 size-4 shrink-0 accent-primary"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="break-words text-left font-semibold text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
                    aria-expanded={open === g.id}
                    onClick={() => setOpen(open === g.id ? null : g.id)}
                  >
                    {g.title}
                  </button>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Date(g.startsAt).toLocaleString("en-KE", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </div>
                <StatusPill value={g.status} />
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 pl-7 text-sm">
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Venue</dt>
                  <dd className="break-words">{g.venue ?? "—"}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Category</dt>
                  <dd className="break-words">{g.category ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Budget</dt>
                  <dd className="tabular-nums">{money(g)}</dd>
                </div>
                {reviewer && (
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Source</dt>
                    <dd className="break-words">{g.sourceName ?? "—"}</dd>
                  </div>
                )}
              </dl>
              <div className="flex flex-wrap items-center gap-2 pl-7">
                {canClaim && g.status === "new" && (
                  <Button
                    disabled={claim.isPending || hasClaim}
                    title={hasClaim ? "Finish your current claim first" : undefined}
                    onClick={() => claim.mutate(g.id)}
                  >
                    Claim
                  </Button>
                )}
                {g.status === "claimed" && g.claimExpiresAt && (
                  <>
                    <span className="text-xs text-muted-foreground">
                      <Countdown to={g.claimExpiresAt} />
                    </span>
                    {g.claimedByMe && (
                      <Button onClick={() => setOutreachFor(g)}>Mark outreach sent</Button>
                    )}
                    {(g.claimedByMe || canAssign) && (
                      <button
                        type="button"
                        className="min-h-9 rounded-lg px-2 text-sm text-destructive hover:bg-destructive/10"
                        onClick={() => setReleaseFor(g)}
                      >
                        Release
                      </button>
                    )}
                  </>
                )}
              </div>
              {open === g.id && (
                <div className="space-y-2 rounded-lg bg-muted/40 p-3 text-sm text-foreground/90">
                  {g.description && <p className="whitespace-pre-line">{g.description}</p>}
                  <p className="break-words">
                    {[...g.contacts.emails, ...g.contacts.phones, ...g.contacts.handles].join(
                      " · ",
                    ) || "No contacts found"}
                  </p>
                  {g.contacts.websites.length > 0 && (
                    <p className="break-all">{g.contacts.websites.join(" · ")}</p>
                  )}
                  <p>
                    <a
                      className="text-primary hover:underline"
                      href={g.eventUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Original listing
                    </a>
                    {g.rejectReason && (
                      <span className="ml-2 text-destructive">Rejected: {g.rejectReason}</span>
                    )}
                  </p>
                </div>
              )}
            </article>
          ))}
          {items.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              {reviewer
                ? "Nothing here."
                : "No gigs are available right now. Please check back soon."}
            </p>
          )}
        </div>
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-card text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              <tr>
                {reviewer && (
                  <th scope="col" className="w-12 px-4 py-3">
                    {reviewable && (
                      <input
                        type="checkbox"
                        aria-label="Select all"
                        checked={items.length > 0 && picked.size === items.length}
                        onChange={(e) =>
                          setPicked(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())
                        }
                      />
                    )}
                  </th>
                )}
                <th scope="col" className="px-4 py-3">
                  Gig
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3">
                  Date
                </th>
                <th scope="col" className="px-4 py-3">
                  Venue
                </th>
                <th scope="col" className="px-4 py-3">
                  Category
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Budget
                </th>
                {reviewer && (
                  <th scope="col" className="px-4 py-3">
                    Source
                  </th>
                )}
                <th scope="col" className="px-4 py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((g) => (
                <Fragment key={g.id}>
                  <tr
                    className={`align-top transition-colors hover:bg-muted/60 ${g.claimedByMe ? "bg-accent/50" : ""}`}
                  >
                    {reviewer && (
                      <td className="px-4 py-3">
                        {reviewable && (
                          <input
                            type="checkbox"
                            aria-label={`Select ${g.title}`}
                            checked={picked.has(g.id)}
                            onChange={() => toggle(g.id)}
                          />
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        className="text-left font-medium text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
                        aria-expanded={open === g.id}
                        onClick={() => setOpen(open === g.id ? null : g.id)}
                      >
                        {g.title}
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="rounded-full bg-accent px-2 py-0.5 capitalize text-accent-foreground">
                          {g.kind}
                        </span>
                        {g.categories?.map((category) => (
                          <span
                            key={category}
                            className="rounded-full border border-border px-2 py-0.5 text-muted-foreground"
                          >
                            {category.replaceAll("_", " ")}
                          </span>
                        ))}
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${g.relevanceScore >= 70 ? "bg-emerald-100 text-emerald-800" : g.relevanceScore >= 40 ? "bg-amber-100 text-amber-800" : "bg-muted text-muted-foreground"}`}
                          title={g.scoreReasons?.map((x) => `${x.term}: ${x.points}`).join(" · ")}
                        >
                          {g.relevanceScore} match
                        </span>
                        <span className="rounded-full border border-border px-2 py-0.5">
                          {g.eligibility.replaceAll("_", " ")}
                        </span>
                        {g.sourceAttribution && (
                          <a
                            href={g.applyUrl ?? g.eventUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary underline"
                          >
                            {g.sourceAttribution}
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill value={g.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-foreground/90">
                      {g.kind === "event" ? "Starts " : g.deadlineAt ? "Closes " : "Posted "}
                      {new Date(
                        g.kind === "event"
                          ? g.startsAt
                          : (g.deadlineAt ?? g.postedAt ?? g.startsAt),
                      ).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}
                      {g.deadlineAt && (
                        <span
                          className={`mt-1 block text-xs ${new Date(g.deadlineAt).getTime() - Date.now() < 48 * 60 * 60 * 1000 ? "font-semibold text-destructive" : "text-muted-foreground"}`}
                        >
                          {new Date(g.deadlineAt).getTime() < Date.now()
                            ? "Closed"
                            : `Closes in ${Math.max(1, Math.ceil((new Date(g.deadlineAt).getTime() - Date.now()) / 86_400_000))} days`}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-foreground/90">{g.venue ?? "—"}</td>
                    <td className="px-4 py-3 text-foreground/90">{g.category ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{money(g)}</td>
                    {reviewer && (
                      <td className="px-4 py-3 text-foreground/90">{g.sourceName ?? "—"}</td>
                    )}
                    <td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">
                      {canClaim && g.status === "new" && (
                        <Button
                          disabled={claim.isPending || hasClaim}
                          title={hasClaim ? "Finish your current claim first" : undefined}
                          onClick={() => claim.mutate(g.id)}
                        >
                          Claim
                        </Button>
                      )}
                      {g.status === "claimed" && g.claimExpiresAt && (
                        <>
                          <span className="text-xs text-muted-foreground">
                            <Countdown to={g.claimExpiresAt} />
                          </span>
                          {g.claimedByMe && (
                            <Button onClick={() => setOutreachFor(g)}>Mark outreach sent</Button>
                          )}
                          {(g.claimedByMe || canAssign) && (
                            <button
                              type="button"
                              className="min-h-9 rounded-lg px-2 text-sm text-destructive hover:bg-destructive/10 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                              onClick={() => setReleaseFor(g)}
                            >
                              Release
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                  {open === g.id && (
                    <tr className="bg-muted/40">
                      <td colSpan={cols} className="space-y-2 px-4 py-4 text-sm text-foreground/90">
                        {g.description && <p className="whitespace-pre-line">{g.description}</p>}
                        <p>
                          {[...g.contacts.emails, ...g.contacts.phones, ...g.contacts.handles].join(
                            " · ",
                          ) || "No contacts found"}
                        </p>
                        <p>
                          {g.organization ?? g.clientName ?? "Organization not listed"}
                          {g.budgetMin != null || g.budgetMax != null
                            ? ` · ${g.budgetCurrency ?? ""} ${g.budgetMin ?? "?"}${g.budgetMax != null && g.budgetMax !== g.budgetMin ? `–${g.budgetMax}` : ""}`
                            : ""}
                        </p>
                        {g.sourceAttribution && (
                          <p>
                            <a
                              className="text-primary hover:underline"
                              href={g.applyUrl ?? g.eventUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Source: {g.sourceAttribution}
                            </a>
                          </p>
                        )}
                        {g.scoreReasons?.length ? (
                          <details>
                            <summary className="cursor-pointer text-xs text-muted-foreground">
                              Why this score?
                            </summary>
                            <ul className="mt-1 text-xs">
                              {g.scoreReasons.map((r) => (
                                <li key={`${r.term}-${r.points}`}>
                                  {r.term}: {r.points > 0 ? "+" : ""}
                                  {r.points}
                                </li>
                              ))}
                            </ul>
                          </details>
                        ) : null}
                        {g.contacts.websites.length > 0 && <p>{g.contacts.websites.join(" · ")}</p>}
                        <p>
                          <a
                            className="text-primary hover:underline"
                            href={g.eventUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Original listing
                          </a>
                          {g.rejectReason && (
                            <span className="ml-3 text-destructive">
                              Rejected: {g.rejectReason}
                            </span>
                          )}
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={cols} className="px-4 py-8 text-center text-muted-foreground">
                    {reviewer
                      ? "Nothing here."
                      : "No gigs are available right now. Please check back soon."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-3 text-xs text-muted-foreground sm:px-4">
          <span>{gigs.data?.total ?? 0} gigs</span>
          <span className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="min-h-9 rounded-lg px-2 hover:bg-muted/60 disabled:opacity-40"
            >
              Prev
            </button>
            <span>
              {page} / {pages}
            </span>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
              className="min-h-9 rounded-lg px-2 hover:bg-muted/60 disabled:opacity-40"
            >
              Next
            </button>
          </span>
        </div>
      </Card>
      {outreachFor && <OutreachModal gig={outreachFor} onClose={() => setOutreachFor(null)} />}
      <QuickAddDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} />
      <ConfirmDialog
        open={releaseFor !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setReleaseFor(null);
        }}
        title="Release this lead?"
        description="The lead will return to the available pool."
        confirmLabel="Release lead"
        destructive
        pending={release.isPending}
        onConfirm={() => {
          if (releaseFor) release.mutate(releaseFor.id);
          setReleaseFor(null);
        }}
      />
    </div>
  );
}
