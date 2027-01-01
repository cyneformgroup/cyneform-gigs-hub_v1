import { largestRemainder } from "@cyneform/finance";
import type { ResponsibilityItemInput } from "@cyneform/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Alert, Button, Card, Field } from "../components/ui";
import { api, messageOf } from "../lib/api";

type Partner = { id: string; code: string; name: string; roleLabel: string; active: boolean };
type Item = ResponsibilityItemInput & { id: string; schemeId: string };
type SchemeView = {
  scheme: { id: string; version: number; status: string; reason: string };
  partners: Partner[];
  items: Item[];
  totals: { partnerId: string; code: string; name: string; pointsX100: number; shareBp: number }[];
  grandTotalX100: number;
};
type Version = { id: string; version: number; status: string; reason: string; createdAt: string };
const points = (value: number) => (value / 100).toFixed(value % 100 ? 2 : 0);

export function Partners() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<SchemeView | null>(null);
  const [draftDirty, setDraftDirty] = useState(false);
  const [sample, setSample] = useState("1000000");
  const [reason, setReason] = useState("");
  const active = useQuery({
    queryKey: ["responsibility", "active"],
    queryFn: () => api<SchemeView>("/responsibility/active"),
  });
  const versions = useQuery({
    queryKey: ["responsibility", "versions"],
    queryFn: () => api<Version[]>("/responsibility/versions"),
  });
  const view = draft ?? active.data;
  const liveTotals = useMemo(() => {
    if (!view) return [];
    const totals = view.partners.map((partner) => ({
      partnerId: partner.id,
      code: partner.code,
      name: partner.name,
      pointsX100: partner.active
        ? view.items
            .filter((item) => item.partnerId === partner.id && item.active)
            .reduce((sum, item) => sum + item.pointsX100, 0)
        : 0,
    }));
    const allPoints = totals.reduce((sum, partner) => sum + partner.pointsX100, 0);
    return totals.map((partner) => ({
      ...partner,
      shareBp: allPoints
        ? Math.floor((partner.pointsX100 * 10000 + Math.floor(allPoints / 2)) / allPoints)
        : 0,
    }));
  }, [view]);
  const sampleMinor = Math.max(0, Math.round((Number(sample) || 0) * 100));
  const beforeSplit = largestRemainder(
    sampleMinor,
    active.data?.totals.map(({ partnerId, code, pointsX100 }) => ({
      partnerId,
      code,
      pointsX100,
    })) ?? [],
  );
  const afterSplit = largestRemainder(
    sampleMinor,
    liveTotals.map(({ partnerId, code, pointsX100 }) => ({ partnerId, code, pointsX100 })),
  );
  const createDraft = useMutation({
    mutationFn: (fromVersionId?: string) =>
      api<SchemeView>("/responsibility/drafts", {
        method: "POST",
        body: fromVersionId ? { fromVersionId } : {},
      }),
    onSuccess: (value) => {
      setDraft(value);
      setDraftDirty(false);
      qc.invalidateQueries({ queryKey: ["responsibility", "versions"] });
    },
  });
  const saveDraft = useMutation({
    mutationFn: () =>
      api<SchemeView>(`/responsibility/drafts/${draft?.scheme.id}`, {
        method: "PUT",
        body: {
          items: draft?.items.map(({ id: _id, schemeId: _schemeId, ...item }) => item) ?? [],
        },
      }),
    onSuccess: (value) => {
      setDraft(value);
      setDraftDirty(false);
      qc.invalidateQueries({ queryKey: ["responsibility", "versions"] });
    },
  });
  const activate = useMutation({
    mutationFn: () =>
      api<SchemeView>(`/responsibility/drafts/${draft?.scheme.id}/activate`, {
        method: "POST",
        body: { reason },
      }),
    onSuccess: () => {
      setDraft(null);
      setDraftDirty(false);
      setReason("");
      qc.invalidateQueries({ queryKey: ["responsibility"] });
    },
  });
  const categories = useMemo(() => {
    if (!view) return [];
    return [
      ...new Map(
        view.items.map((item) => [
          `${item.partnerId}:${item.categoryCode}`,
          { partnerId: item.partnerId, code: item.categoryCode, name: item.categoryName },
        ]),
      ).values(),
    ];
  }, [view]);

  function updatePoints(itemId: string, raw: string) {
    if (!draft) return;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || Math.round(value * 2) !== value * 2) return;
    setDraft({
      ...draft,
      items: draft.items.map((item) =>
        item.id === itemId ? { ...item, pointsX100: Math.round(value * 100) } : item,
      ),
    });
    setDraftDirty(true);
  }

  if (active.isLoading) return <Card>Loading partner responsibility scheme…</Card>;
  if (active.error) return <Alert tone="error">{messageOf(active.error)}</Alert>;
  if (!active.data) return <Card>No active responsibility scheme is available yet.</Card>;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Partners</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Responsibility points determine each partner’s share of distributable profit.
          </p>
        </div>
        {!draft ? (
          <Button onClick={() => createDraft.mutate()}>Create draft</Button>
        ) : (
          <span className="rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
            Editing draft v{draft.scheme.version}: {draftDirty ? "unsaved changes" : "saved draft"}
          </span>
        )}
      </header>
      {(createDraft.error || saveDraft.error || activate.error) && (
        <Alert tone="error">
          {messageOf(createDraft.error ?? saveDraft.error ?? activate.error)}
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {liveTotals.map((partner) => (
          <Card key={partner.partnerId}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{partner.name}</h2>
                <p className="text-sm text-muted-foreground">
                  {partner.code} · {points(partner.pointsX100)} responsibility points
                </p>
              </div>
              <strong>{(partner.shareBp / 100).toFixed(2)}%</strong>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${partner.shareBp / 100}%` }}
              />
            </div>
          </Card>
        ))}
      </div>
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            Responsibility matrix ·{" "}
            {points(liveTotals.reduce((sum, partner) => sum + partner.pointsX100, 0))} total points
          </h2>
          <span className="text-sm text-muted-foreground">
            {draft ? "Changes are local until saved." : `Active version ${view?.scheme.version}`}
          </span>
        </div>
        <div className="space-y-5">
          {categories.map((category) => (
            <section key={`${category.partnerId}:${category.code}`}>
              <h3 className="mb-2 border-b border-border pb-2 text-sm font-semibold">
                {category.name}
              </h3>
              <div className="space-y-2">
                {view?.items
                  .filter(
                    (item) =>
                      item.partnerId === category.partnerId && item.categoryCode === category.code,
                  )
                  .map((item) => (
                    <div
                      key={item.id}
                      className="grid gap-2 rounded-md bg-muted/40 p-3 sm:grid-cols-[minmax(0,1fr)_100px] sm:items-center"
                    >
                      <div>
                        <p className="font-medium">{item.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{item.entails}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{item.rationale}</p>
                      </div>
                      {draft ? (
                        <label className="text-xs text-muted-foreground">
                          Points
                          <input
                            aria-label={`${item.name} points`}
                            type="number"
                            min="0"
                            step="0.5"
                            value={points(item.pointsX100)}
                            onChange={(event) => updatePoints(item.id, event.target.value)}
                            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                          />
                        </label>
                      ) : (
                        <strong className="text-right">{points(item.pointsX100)}</strong>
                      )}
                    </div>
                  ))}
              </div>
            </section>
          ))}
        </div>
      </Card>
      {draft && (
        <Card>
          <h2 className="font-semibold">What-if preview</h2>
          <div className="mt-3 max-w-xs">
            <Field
              label="Sample net cash (KES)"
              type="number"
              min="0"
              value={sample}
              onChange={(event) => setSample(event.target.value)}
            />
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {liveTotals.map((partner) => {
              const before = beforeSplit.find((item) => item.code === partner.code)?.amountMinor;
              const after = afterSplit.find((item) => item.code === partner.code)?.amountMinor;
              return (
                <p key={partner.partnerId} className="text-sm">
                  {partner.name}:{" "}
                  {before == null
                    ? "—"
                    : `KES ${(before / 100).toLocaleString("en-KE", { minimumFractionDigits: 2 })}`}{" "}
                  →{" "}
                  {after == null
                    ? "—"
                    : `KES ${(after / 100).toLocaleString("en-KE", { minimumFractionDigits: 2 })}`}
                </p>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={saveDraft.isPending}
              onClick={() => saveDraft.mutate()}
            >
              {saveDraft.isPending ? "Saving…" : "Save draft"}
            </Button>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Discard
            </Button>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Field
              label="Activation reason (at least 10 characters)"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <Button
              disabled={reason.trim().length < 10 || activate.isPending || draftDirty}
              onClick={() => activate.mutate()}
            >
              {activate.isPending
                ? "Activating…"
                : draftDirty
                  ? "Save before activation"
                  : "Activate scheme"}
            </Button>
          </div>
        </Card>
      )}
      <Card>
        <h2 className="font-semibold">Version history</h2>
        <div className="mt-3 divide-y divide-border">
          {versions.data?.map((version) => (
            <div
              key={version.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <div>
                <strong>v{version.version}</strong> · {version.status} · {version.reason}
                <span className="ml-2 text-xs text-muted-foreground">
                  {new Date(version.createdAt).toLocaleString()}
                </span>
              </div>
              <Button
                className="h-8 px-3 text-xs"
                variant="secondary"
                disabled={!!draft}
                onClick={() => createDraft.mutate(version.id)}
              >
                Restore as new draft
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
