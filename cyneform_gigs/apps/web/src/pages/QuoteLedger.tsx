import { computeWaterfall, format, type PartnerPoints, type Rates } from "@cyneform/finance";
import type { QuoteLineInput } from "@cyneform/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { Alert, Button, Card, Field } from "../components/ui";
import { api, apiBlob, messageOf } from "../lib/api";

type QuoteData = {
  id: string;
  number: string;
  title: string;
  clientName: string | null;
  status: string;
  version: number;
  lockedAt: string | null;
  notes: string | null;
  ratesSnapshot: string;
  partnerSnapshot: string;
  lines: (QuoteLineInput & {
    id: string;
    debitMinor: number;
    creditMinor: number;
    etimsReminder: boolean;
  })[];
  waterfall: ReturnType<typeof computeWaterfall>;
};
const kinds: QuoteLineInput["kind"][] = [
  "revenue",
  "bdp_commission",
  "developer_fee",
  "external_crew",
  "hard_cost",
  "other_expense",
];
const amount = (value: string) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number * 100)) : 0;
};

export function QuoteLedger() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const [lines, setLines] = useState<QuoteData["lines"]>([]);
  const linesRef = useRef<QuoteData["lines"]>([]);
  const undoStack = useRef<QuoteData["lines"][]>([]);
  const redoStack = useRef<QuoteData["lines"][]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [pasteText, setPasteText] = useState("");
  const [pasteMessage, setPasteMessage] = useState("");
  const [pasteStartIndex, setPasteStartIndex] = useState("0");
  const [title, setTitle] = useState("");
  const [client, setClient] = useState("");
  const [notes, setNotes] = useState("");
  const [changed, setChanged] = useState(false);
  const [revision, setRevision] = useState(0);
  const savedRevision = useRef(0);
  const [reason, setReason] = useState("");
  const [target, setTarget] = useState("396900");
  const [message, setMessage] = useState("");
  const loadedVersion = useRef<number | null>(null);
  const quote = useQuery({
    queryKey: ["quote", id],
    queryFn: () => api<QuoteData>(`/quotes/${id}`),
  });
  useEffect(() => {
    if (!quote.data || loadedVersion.current === quote.data.version) return;
    loadedVersion.current = quote.data.version;
    savedRevision.current = 0;
    setRevision(0);
    setTitle(quote.data.title);
    setClient(quote.data.clientName ?? "");
    setNotes(quote.data.notes ?? "");
    setLines(quote.data.lines);
    linesRef.current = quote.data.lines;
    undoStack.current = [];
    redoStack.current = [];
    setHistoryVersion((value) => value + 1);
    setChanged(false);
  }, [quote.data]);
  const rates = useMemo(
    () => (quote.data ? (JSON.parse(quote.data.ratesSnapshot) as Rates) : null),
    [quote.data],
  );
  const partnerPoints = useMemo(
    () =>
      quote.data
        ? (JSON.parse(quote.data.partnerSnapshot) as { points: PartnerPoints[] }).points
        : [],
    [quote.data],
  );
  const localWaterfall = useMemo(() => {
    if (!rates || !quote.data) return null;
    try {
      return computeWaterfall(
        lines.map((line) => ({
          id: line.id,
          kind: line.kind,
          qty: line.qtyX1000 / 1000,
          unitAmountMinor: line.unitAmountMinor,
          ...(line.pctOfGrossBp == null ? {} : { pctOfGrossBp: line.pctOfGrossBp }),
          whtApplies: line.whtApplies,
          included: line.included,
        })),
        rates,
        partnerPoints,
      );
    } catch {
      return null;
    }
  }, [lines, rates, partnerPoints, quote.data]);
  const markChanged = () => {
    setChanged(true);
    setRevision((current) => current + 1);
  };
  const save = useMutation({
    mutationFn: () =>
      api<QuoteData>(`/quotes/${id}`, {
        method: "PUT",
        body: {
          version: quote.data?.version,
          title,
          clientName: client || null,
          notes: notes || null,
          lines: lines.map(
            ({ debitMinor: _debit, creditMinor: _credit, etimsReminder: _etims, ...line }) => line,
          ),
        },
      }),
    onSuccess: (value) => {
      qc.setQueryData(["quote", id], value);
      loadedVersion.current = value.version;
      setChanged(false);
      savedRevision.current = revision;
      setMessage("Saved");
    },
    onError: (error) =>
      setMessage(
        error instanceof Error && error.message.includes("version")
          ? "Conflict: reload the current quote"
          : messageOf(error),
      ),
  });
  const status = useMutation({
    mutationFn: (value: string) =>
      api<QuoteData>(`/quotes/${id}/status`, { method: "POST", body: { status: value } }),
    onSuccess: (value) => {
      qc.setQueryData(["quote", id], value);
      loadedVersion.current = value.version;
    },
  });
  const reopen = useMutation({
    mutationFn: () => api<QuoteData>(`/quotes/${id}/reopen`, { method: "POST", body: { reason } }),
    onSuccess: (value) => {
      qc.setQueryData(["quote", id], value);
      loadedVersion.current = value.version;
      setReason("");
    },
  });
  const solve = useMutation({
    mutationFn: () =>
      api<{ requiredGrossMinor: number; requiredClientTotalMinor: number }>(`/quotes/${id}/solve`, {
        method: "POST",
        body: { target: { type: "netCash", amountMinor: amount(target) } },
      }),
  });
  const bulkPaste = useMutation({
    mutationFn: () =>
      api<QuoteData>(`/quotes/${id}/lines/bulk`, {
        method: "POST",
        body: {
          version: quote.data?.version,
          startIndex: Math.max(0, Number(pasteStartIndex) || 0),
          tsv: pasteText,
        },
      }),
    onSuccess: (value) => {
      qc.setQueryData(["quote", id], value);
      loadedVersion.current = value.version;
      linesRef.current = value.lines;
      setLines(value.lines);
      undoStack.current = [];
      redoStack.current = [];
      setHistoryVersion((current) => current + 1);
      setChanged(false);
      setPasteText("");
      setPasteMessage("Rows imported.");
    },
    onError: (error) => setPasteMessage(messageOf(error)),
  });
  useEffect(() => {
    if (
      !changed ||
      !quote.data ||
      quote.data.lockedAt ||
      save.isPending ||
      revision <= savedRevision.current
    )
      return;
    const timer = window.setTimeout(() => save.mutate(), 3000);
    return () => window.clearTimeout(timer);
  }, [changed, quote.data, save.isPending, save.mutate, revision]);
  function updateLine(index: number, patch: Partial<QuoteLineInput>) {
    replaceLines(
      linesRef.current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line,
      ),
    );
  }
  function replaceLines(next: QuoteData["lines"]) {
    undoStack.current.push(linesRef.current);
    if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = [];
    linesRef.current = next;
    setLines(next);
    setHistoryVersion((value) => value + 1);
    markChanged();
  }
  function moveLine(index: number, offset: -1 | 1) {
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= linesRef.current.length) return;
    const next = [...linesRef.current];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(targetIndex, 0, item);
    replaceLines(next);
  }
  function undo() {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(linesRef.current);
    linesRef.current = previous;
    setLines(previous);
    setHistoryVersion((value) => value + 1);
    markChanged();
  }
  function redo() {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(linesRef.current);
    linesRef.current = next;
    setLines(next);
    setHistoryVersion((value) => value + 1);
    markChanged();
  }
  async function exportFile(format: "pdf" | "csv", view: "internal" | "client") {
    try {
      const blob = await apiBlob(`/quotes/${id}/export?format=${format}&view=${view}`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${quote.data?.number ?? "quote"}-${view}.${format}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(messageOf(error));
    }
  }
  function addLine() {
    replaceLines([
      ...linesRef.current,
      {
        id: crypto.randomUUID(),
        title: "New line",
        description: "",
        kind: "revenue",
        qtyX1000: 1000,
        unit: "unit",
        unitAmountMinor: 0,
        debitMinor: 0,
        creditMinor: 0,
        etimsReminder: false,
        whtApplies: false,
        etimsRequired: false,
        included: true,
        placeholder: true,
      },
    ]);
  }
  if (quote.isLoading) return <Card>Loading quote…</Card>;
  if (quote.error || !quote.data) return <Alert tone="error">{messageOf(quote.error)}</Alert>;
  const locked = !!quote.data.lockedAt;
  const waterfall = localWaterfall ?? quote.data.waterfall;
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/quotes" className="text-sm text-primary hover:underline">
            ← Quotes
          </Link>
          <h1 className="mt-1 text-xl font-semibold">
            {quote.data.number} · {title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {client || "No client selected"} ·{" "}
            <span className="capitalize">{quote.data.status}</span> ·{" "}
            {save.isPending ? "Saving…" : changed ? "Unsaved changes" : message || "Saved"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={locked || historyVersion === 0 || undoStack.current.length === 0}
            onClick={undo}
          >
            Undo
          </Button>
          <Button
            variant="secondary"
            disabled={locked || historyVersion === 0 || redoStack.current.length === 0}
            onClick={redo}
          >
            Redo
          </Button>
          <Button variant="secondary" onClick={() => void exportFile("pdf", "internal")}>
            Internal PDF
          </Button>
          <Button variant="secondary" onClick={() => void exportFile("csv", "internal")}>
            CSV
          </Button>
          <Button variant="secondary" onClick={() => void exportFile("pdf", "client")}>
            Client PDF
          </Button>
          <Button
            variant="secondary"
            disabled={locked || save.isPending}
            onClick={() => save.mutate()}
          >
            Save
          </Button>
          {!locked && (
            <>
              <Button variant="secondary" onClick={() => status.mutate("sent")}>
                Mark sent
              </Button>
              <Button onClick={() => status.mutate("won")}>Won</Button>
              <Button variant="danger" onClick={() => status.mutate("lost")}>
                Lost
              </Button>
            </>
          )}
          {locked && (
            <Button
              variant="secondary"
              onClick={() => {
                if (reason.trim().length >= 3) reopen.mutate();
                else setMessage("Enter a reopen reason below.");
              }}
            >
              Reopen
            </Button>
          )}
        </div>
      </header>
      {locked && (
        <Alert tone="info">This quote is locked. Reopen it with a reason to edit its ledger.</Alert>
      )}
      {message?.startsWith("Conflict") && (
        <Alert tone="error">{message}. Reload the page before editing.</Alert>
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Title"
              value={title}
              disabled={locked}
              onChange={(event) => {
                setTitle(event.target.value);
                markChanged();
              }}
            />
            <Field
              label="Client"
              value={client}
              disabled={locked}
              onChange={(event) => {
                setClient(event.target.value);
                markChanged();
              }}
            />
            {locked && (
              <Field
                label="Notes"
                value={notes}
                onChange={(event) => {
                  setNotes(event.target.value);
                  markChanged();
                }}
              />
            )}
            {locked && (
              <Field
                label="Reason to reopen"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </Card>
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Ledger lines</h2>
              {!locked && (
                <Button variant="secondary" onClick={addLine}>
                  Add row
                </Button>
              )}
            </div>
            {!locked && (
              <section className="mb-4 rounded-md border border-border p-3">
                <label className="block text-xs text-muted-foreground" htmlFor="quote-tsv">
                  Paste tab-separated rows: title, description, kind, quantity, unit amount
                </label>
                <textarea
                  id="quote-tsv"
                  value={pasteText}
                  onChange={(event) => setPasteText(event.target.value)}
                  rows={4}
                  className="mt-2 w-full rounded-md border border-input bg-background p-2 font-mono text-sm text-foreground"
                  placeholder={"Homepage design\tResponsive layout\trevenue\t1\t80000.00"}
                />
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <Field
                    label="Insert before row"
                    type="number"
                    min="0"
                    max="300"
                    value={pasteStartIndex}
                    onChange={(event) => setPasteStartIndex(event.target.value)}
                    className="w-36"
                  />
                  <Button
                    variant="secondary"
                    disabled={!pasteText.trim() || bulkPaste.isPending}
                    onClick={() => bulkPaste.mutate()}
                  >
                    {bulkPaste.isPending ? "Importing…" : "Import TSV"}
                  </Button>
                  {pasteMessage && (
                    <span className="text-xs text-muted-foreground">{pasteMessage}</span>
                  )}
                </div>
              </section>
            )}
            <div className="space-y-2">
              {lines.map((line, index) => (
                <div
                  key={line.id ?? index}
                  className="grid gap-2 rounded-lg border border-border p-3 md:grid-cols-[minmax(150px,1.2fr)_130px_90px_130px_120px_80px]"
                >
                  <label className="text-xs text-muted-foreground">
                    Title
                    <input
                      value={line.title}
                      disabled={locked}
                      onChange={(event) => updateLine(index, { title: event.target.value })}
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                    />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Kind
                    <select
                      value={line.kind}
                      disabled={locked}
                      onChange={(event) =>
                        updateLine(index, { kind: event.target.value as QuoteLineInput["kind"] })
                      }
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                    >
                      {kinds.map((kind) => (
                        <option key={kind} value={kind}>
                          {kind.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Qty
                    <input
                      type="number"
                      min="0"
                      step="0.001"
                      value={line.qtyX1000 / 1000}
                      disabled={locked}
                      onChange={(event) =>
                        updateLine(index, {
                          qtyX1000: Math.round(Number(event.target.value) * 1000),
                        })
                      }
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                    />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Unit amount (KES)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={(line.unitAmountMinor / 100).toFixed(2)}
                      disabled={locked}
                      onChange={(event) =>
                        updateLine(index, { unitAmountMinor: amount(event.target.value) })
                      }
                      className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                    />
                  </label>
                  <div className="text-xs text-muted-foreground">
                    Debit / Credit
                    <p className="mt-2 text-sm text-foreground">
                      {format(line.debitMinor)} / {format(line.creditMinor)}
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={line.included}
                      disabled={locked}
                      onChange={(event) => updateLine(index, { included: event.target.checked })}
                    />
                    Include
                  </label>
                  {!locked && (
                    <div className="md:col-span-6">
                      <div className="flex flex-wrap gap-1">
                        <Button
                          className="h-8 px-3 text-xs"
                          variant="ghost"
                          disabled={index === 0}
                          onClick={() => moveLine(index, -1)}
                        >
                          Move up
                        </Button>
                        <Button
                          className="h-8 px-3 text-xs"
                          variant="ghost"
                          disabled={index === lines.length - 1}
                          onClick={() => moveLine(index, 1)}
                        >
                          Move down
                        </Button>
                        <Button
                          className="h-8 px-3 text-xs"
                          variant="ghost"
                          onClick={() =>
                            replaceLines(linesRef.current.filter((_, i) => i !== index))
                          }
                        >
                          Remove line
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
        <aside className="xl:sticky xl:top-20 xl:self-start">
          <Card>
            <h2 className="font-semibold">Waterfall summary</h2>
            {waterfall.warnings.includes("loss") && (
              <Alert className="mt-3" tone="error">
                This quote is below cost and shows a loss.
              </Alert>
            )}
            <dl className="mt-3 space-y-2 text-sm">
              {[
                ["Gross revenue", waterfall.grossMinor],
                ["VAT", waterfall.vatMinor],
                ["Client total", waterfall.clientTotalMinor],
                ["Contractor costs", waterfall.contractorTotalMinor],
                ["Hard costs", waterfall.hardCostsMinor],
                ["Taxable profit", waterfall.taxableProfitMinor],
                ["Corporate tax", waterfall.corpTaxMinor],
                ["Net after tax", waterfall.netAfterTaxMinor],
                ["Company vault", waterfall.vaultMinor],
                ["Distributable", waterfall.distributableMinor],
                ["Dividend WHT", waterfall.dividendWhtMinor],
                ["Net cash to partners", waterfall.netCashMinor],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex justify-between gap-3">
                  <dt>{label}</dt>
                  <dd className="font-medium tabular-nums">{format(Number(value))}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 border-t border-border pt-3">
              {waterfall.partnerSplit.map((partner) => (
                <p key={partner.partnerId} className="flex justify-between py-1 text-sm">
                  <span>
                    {partner.code} ({(partner.shareBp / 100).toFixed(2)}%)
                  </span>
                  <strong>{format(partner.netMinor)}</strong>
                </p>
              ))}
            </div>
          </Card>
          <Card className="mt-3">
            <h2 className="font-semibold">What should I quote?</h2>
            <Field
              className="mt-3"
              label="Target net cash (KES)"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
            <Button className="mt-3 w-full" variant="secondary" onClick={() => solve.mutate()}>
              Calculate required quote
            </Button>
            {solve.data && (
              <p className="mt-3 text-sm">
                Required gross: <strong>{format(solve.data.requiredGrossMinor)}</strong>
                <br />
                Client total: <strong>{format(solve.data.requiredClientTotalMinor)}</strong>
              </p>
            )}
            {solve.error && (
              <p className="mt-2 text-sm text-destructive">{messageOf(solve.error)}</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
