import type { CurrentReport, ReportEditRequestItem, ReportItem } from "@cyneform/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/kit/dialog";
import { PromptDialog } from "../components/PromptDialog";
import { Alert, Badge, Button, Card } from "../components/ui";
import { api, apiBlob, messageOf } from "../lib/api";

const k = (n: number) => `${n.toLocaleString("en-KE", { maximumFractionDigits: 2 })} KES`;
const area =
  "mt-1 w-full rounded-lg border border-input bg-muted/40 px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none";
const FIELDS: [
  keyof Pick<
    ReportItem,
    "challenges" | "recommendations" | "feedback" | "setbacks" | "nextWeekCalls"
  >,
  string,
][] = [
  ["challenges", "Challenges faced this week"],
  ["recommendations", "Recommendations for improvement"],
  ["feedback", "Feedback for the team or management"],
  ["setbacks", "Setbacks or issues"],
  ["nextWeekCalls", "Calls and meetings planned for next week"],
];

function previousWeek(weekStart: string) {
  const date = new Date(`${weekStart}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 7);
  return date.toISOString().slice(0, 10);
}

export function WeeklyReport() {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editRequest, setEditRequest] = useState<ReportItem | null>(null);
  const [editReport, setEditReport] = useState<ReportItem | null>(null);
  const [weekStart, setWeekStart] = useState("");
  const cur = useQuery({
    queryKey: ["report-current"],
    queryFn: () => api<CurrentReport>("/reports/weekly/current"),
  });
  const mine = useQuery({
    queryKey: ["report-mine"],
    queryFn: () => api<ReportItem[]>("/reports/weekly/mine"),
  });
  const editRequests = useQuery({
    queryKey: ["report-edit-requests-mine"],
    queryFn: () => api<ReportEditRequestItem[]>("/reports/weekly/edit-requests/mine"),
  });
  const requestByReport = useMemo(() => {
    const latest = new Map<string, ReportEditRequestItem>();
    for (const request of editRequests.data ?? []) {
      if (!latest.has(request.reportId)) latest.set(request.reportId, request);
    }
    return latest;
  }, [editRequests.data]);
  const submittedWeeks = useMemo(
    () => new Set(mine.data?.map((r) => r.weekStart) ?? []),
    [mine.data],
  );
  const availableWeeks = useMemo(() => {
    if (!cur.data || !mine.data) return [];
    const prev = previousWeek(cur.data.weekStart);
    return [
      ...(!submittedWeeks.has(cur.data.weekStart) ? [cur.data.weekStart] : []),
      ...(cur.data.canSubmitPrevious && !submittedWeeks.has(prev) ? [prev] : []),
    ];
  }, [cur.data, mine.data, submittedWeeks]);

  const submit = useMutation({
    mutationFn: (body: unknown) =>
      api<{ onTime: boolean }>("/reports/weekly", { method: "POST", body }),
    onSuccess: (result) => {
      setFormOpen(false);
      setMsg({
        tone: "success",
        text: result.onTime
          ? "Report submitted. You earned the on-time points. A PDF copy was sent to your business email."
          : "Report submitted late. A PDF copy was sent to your business email.",
      });
      queryClient.invalidateQueries({ queryKey: ["report-current"] });
      queryClient.invalidateQueries({ queryKey: ["report-mine"] });
    },
    onError: (error) => setMsg({ tone: "error", text: messageOf(error) }),
  });
  const requestEdit = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api<{ requested: boolean }>(`/reports/weekly/${id}/edit-request`, {
        method: "POST",
        body: { reason },
      }),
    onSuccess: () => {
      setEditRequest(null);
      setMsg({ tone: "success", text: "Your edit request was sent to the report administrators." });
      queryClient.invalidateQueries({ queryKey: ["report-edit-requests-mine"] });
    },
    onError: (error) => setMsg({ tone: "error", text: messageOf(error) }),
  });
  const saveEdit = useMutation({
    mutationFn: ({ id, fields }: { id: string; fields: Record<string, string> }) =>
      api<{ updated: boolean }>(`/reports/weekly/${id}/edit`, { method: "POST", body: fields }),
    onSuccess: () => {
      setFormOpen(false);
      setEditReport(null);
      setMsg({
        tone: "success",
        text: "Your report was updated. The revised PDF was sent to your business email and the administrators.",
      });
      queryClient.invalidateQueries({ queryKey: ["report-current"] });
      queryClient.invalidateQueries({ queryKey: ["report-mine"] });
      queryClient.invalidateQueries({ queryKey: ["report-edit-requests-mine"] });
    },
    onError: (error) => setMsg({ tone: "error", text: messageOf(error) }),
  });

  async function openPdf(report: ReportItem) {
    const tab = window.open("about:blank", "_blank");
    try {
      const blob = await apiBlob(`/reports/weekly/${report.id}/pdf`);
      const url = URL.createObjectURL(blob);
      if (tab) {
        tab.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = `weekly-report-${report.weekStart}.pdf`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      }
    } catch (error) {
      tab?.close();
      setMsg({ tone: "error", text: messageOf(error) });
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const answers = Object.fromEntries(FIELDS.map(([key]) => [key, String(fields.get(key) ?? "")]));
    if (editReport) saveEdit.mutate({ id: editReport.id, fields: answers });
    else submit.mutate({ weekStart, ...answers });
  }

  useEffect(() => {
    if (formOpen && !weekStart && availableWeeks.length) setWeekStart(availableWeeks[0]);
  }, [availableWeeks, formOpen, weekStart]);

  const current = cur.data;
  if (cur.isLoading || mine.isLoading || editRequests.isLoading)
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  if (!current)
    return <p className="text-sm text-destructive">Could not load the weekly report.</p>;
  const stats = current.stats;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Weekly report</h1>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <Card>
        <h2 className="font-semibold">Week of {current.weekStart}</h2>
        <p className="text-xs text-muted-foreground">
          Due by{" "}
          {new Date(current.deadline).toLocaleString("en-KE", {
            timeZone: "Africa/Nairobi",
            dateStyle: "full",
            timeStyle: "short",
          })}{" "}
          EAT
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Outreach</dt>
            <dd className="font-semibold">{stats.outreach}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Deals closed</dt>
            <dd className="font-semibold">{stats.deals}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Revenue</dt>
            <dd className="font-semibold">{k(stats.revenue)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Commission</dt>
            <dd className="font-semibold">{k(stats.commission)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Pipeline</dt>
            <dd className="font-semibold">{k(stats.pipelineValue)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Points earned</dt>
            <dd className="font-semibold">{stats.pointsEarned}</dd>
          </div>
        </dl>
      </Card>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">Submitted reports</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Open a submitted report as a PDF or ask an administrator to allow an edit.
            </p>
          </div>
          <Button
            onClick={() => {
              setEditReport(null);
              setWeekStart(availableWeeks[0] ?? "");
              setFormOpen(true);
            }}
            disabled={!availableWeeks.length}
          >
            {availableWeeks.length ? "Submit weekly report" : "No report due"}
          </Button>
        </div>
        <ul className="mt-4 divide-y divide-border text-sm">
          {mine.data?.map((report) => (
            <li
              key={report.id}
              className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">Week of {report.weekStart}</span>
                <Badge value={report.onTime ? "on time" : "late"} />
                <span className="text-xs text-muted-foreground">
                  Submitted{" "}
                  {new Date(report.submittedAt).toLocaleDateString("en-KE", {
                    timeZone: "Africa/Nairobi",
                  })}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => void openPdf(report)}>
                  Open PDF
                </Button>
                {requestByReport.get(report.id)?.status === "approved" ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEditReport(report);
                      setWeekStart(report.weekStart);
                      setFormOpen(true);
                    }}
                  >
                    Edit report
                  </Button>
                ) : requestByReport.get(report.id)?.status === "pending" ? (
                  <Badge value="edit request pending" />
                ) : requestByReport.get(report.id)?.status === "used" ? (
                  <Badge value="edited" />
                ) : (
                  <Button variant="outline" onClick={() => setEditRequest(report)}>
                    {requestByReport.get(report.id)?.status === "declined"
                      ? "Request edit again"
                      : "Request edit"}
                  </Button>
                )}
              </div>
              {requestByReport.get(report.id)?.status === "declined" &&
                requestByReport.get(report.id)?.response && (
                  <p className="text-xs text-muted-foreground">
                    Admin response: {requestByReport.get(report.id)?.response}
                  </p>
                )}
            </li>
          ))}
          {mine.data?.length === 0 && (
            <li className="py-4 text-muted-foreground">No reports have been submitted yet.</li>
          )}
        </ul>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] flex-col gap-4 overflow-hidden bg-popover p-4 sm:h-auto sm:max-h-[90dvh] sm:w-full sm:max-w-2xl sm:p-6">
          <DialogHeader className="shrink-0">
            <DialogTitle>
              {editReport ? "Edit approved report" : "Submit weekly report"}
            </DialogTitle>
            <DialogDescription>
              {editReport
                ? "Make the approved corrections and resubmit once. The revised PDF will be emailed to you and the administrators."
                : "Your report is saved as a PDF and emailed to the report administrators and your business email."}
            </DialogDescription>
          </DialogHeader>
          <form
            key={editReport?.id ?? "new-report"}
            onSubmit={onSubmit}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain pr-1 [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden">
              {!editReport && (
                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium">Report week</span>
                  <select
                    value={weekStart}
                    onChange={(event) => setWeekStart(event.target.value)}
                    required
                    className={area}
                  >
                    {availableWeeks.map((week) => (
                      <option key={week} value={week}>
                        Week of {week}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {FIELDS.map(([key, label]) => (
                <label key={key} className="block text-sm">
                  <span className="font-medium">{label}</span>
                  <textarea
                    name={key}
                    defaultValue={editReport?.[key] ?? ""}
                    required
                    minLength={3}
                    maxLength={2000}
                    rows={3}
                    className={area}
                  />
                </label>
              ))}
            </div>
            <DialogFooter className="shrink-0 border-t border-border bg-popover pt-3 pb-[env(safe-area-inset-bottom)]">
              <Button
                variant="secondary"
                onClick={() => setFormOpen(false)}
                disabled={submit.isPending || saveEdit.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submit.isPending || saveEdit.isPending || (!editReport && !weekStart)}
              >
                {submit.isPending || saveEdit.isPending
                  ? "Saving..."
                  : editReport
                    ? "Save approved edit"
                    : "Submit report"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <PromptDialog
        open={editRequest !== null}
        onOpenChange={(open) => {
          if (!open && !requestEdit.isPending) setEditRequest(null);
        }}
        title="Request an edit"
        description={
          editRequest
            ? `Week of ${editRequest.weekStart}. An administrator will review your request.`
            : undefined
        }
        label="Why does this report need an edit?"
        placeholder="Describe the correction you need"
        confirmLabel="Send request"
        pending={requestEdit.isPending}
        onSubmit={(reason) => {
          if (editRequest) requestEdit.mutate({ id: editRequest.id, reason });
        }}
      />
    </div>
  );
}
