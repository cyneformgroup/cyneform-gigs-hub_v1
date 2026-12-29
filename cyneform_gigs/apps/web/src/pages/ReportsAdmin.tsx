import type {
  AdminReport,
  BdpOption,
  ReportEditRequestItem,
  SubmissionItem,
} from "@cyneform/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { PromptDialog } from "../components/PromptDialog";
import { Alert, Badge, Button, Card } from "../components/ui";
import { api, apiBlob, messageOf } from "../lib/api";

const k = (n: number) => n.toLocaleString("en-KE", { maximumFractionDigits: 0 });
const iso = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
const inp = "rounded border border-input px-2 py-2 text-sm";

export function ReportsAdmin() {
  const queryClient = useQueryClient();
  const today = new Date();
  const [from, setFrom] = useState(iso(new Date(today.getTime() - 6 * 86_400_000)));
  const [to, setTo] = useState(iso(today));
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [declining, setDeclining] = useState<ReportEditRequestItem | null>(null);
  const qs = new URLSearchParams({
    from,
    to,
    ...(picked.length ? { userIds: picked.join(",") } : {}),
  }).toString();

  const report = useQuery({
    queryKey: ["admin-report", qs],
    queryFn: () => api<AdminReport>(`/reports/admin?${qs}`),
  });
  const subs = useQuery({
    queryKey: ["report-subs"],
    queryFn: () => api<SubmissionItem[]>("/reports/submissions"),
  });
  const editRequests = useQuery({
    queryKey: ["report-edit-requests"],
    queryFn: () => api<ReportEditRequestItem[]>("/reports/admin/edit-requests"),
  });
  const bdps = useQuery({
    queryKey: ["points-bdps"],
    queryFn: () => api<BdpOption[]>("/points/bdps"),
  });
  const email = useMutation({
    mutationFn: () => api<void>(`/reports/admin/email?${qs}`, { method: "POST" }),
    onSuccess: () => setMsg({ tone: "success", text: "Report emailed to you." }),
    onError: (e) => setMsg({ tone: "error", text: messageOf(e) }),
  });
  const decide = useMutation({
    mutationFn: ({
      id,
      decision,
      response,
    }: {
      id: string;
      decision: "approved" | "declined";
      response?: string;
    }) =>
      api<{ decision: string }>(`/reports/admin/edit-requests/${id}/decision`, {
        method: "POST",
        body: { decision, response },
      }),
    onSuccess: (_result, variables) => {
      setDeclining(null);
      setMsg({
        tone: "success",
        text:
          variables.decision === "approved" ? "Edit permission granted." : "Edit request declined.",
      });
      queryClient.invalidateQueries({ queryKey: ["report-edit-requests"] });
    },
    onError: (error) => setMsg({ tone: "error", text: messageOf(error) }),
  });

  function preset(days: number) {
    setFrom(iso(new Date(today.getTime() - (days - 1) * 86_400_000)));
    setTo(iso(today));
  }
  async function pdf() {
    try {
      const blob = await apiBlob(`/reports/admin/pdf?${qs}`);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `report-${from}-${to}.pdf`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setMsg({ tone: "error", text: messageOf(e) });
    }
  }

  async function openWeeklyPdf(id: string) {
    const tab = window.open("about:blank", "_blank");
    try {
      const blob = await apiBlob(`/reports/admin/weekly/${id}/pdf`);
      const url = URL.createObjectURL(blob);
      if (tab) {
        tab.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = `weekly-report-${id.slice(-8)}.pdf`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      }
    } catch (error) {
      tab?.close();
      setMsg({ tone: "error", text: messageOf(error) });
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Reports</h1>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Card>
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <label className="text-sm">
            From
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={`${inp} block w-full sm:w-auto`}
            />
          </label>
          <label className="text-sm">
            To
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={`${inp} block w-full sm:w-auto`}
            />
          </label>
          <Button onClick={() => preset(1)}>Today</Button>
          <Button onClick={() => preset(7)}>7 days</Button>
          <Button onClick={() => preset(30)}>30 days</Button>
          <select
            multiple
            value={picked}
            onChange={(e) => setPicked(Array.from(e.target.selectedOptions, (o) => o.value))}
            className={`${inp} h-20 w-full sm:w-48`}
            title="Hold Ctrl to pick several. Empty means all BDPs."
          >
            {bdps.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.fullName}
              </option>
            ))}
          </select>
          <Button onClick={pdf}>Download PDF</Button>
          <Button onClick={() => email.mutate()} disabled={email.isPending}>
            Email me the PDF
          </Button>
        </div>
      </Card>
      <Card>
        <ul className="divide-y divide-border lg:hidden">
          {report.data?.rows.map((r, i) => (
            <li key={r.userId} className="space-y-3 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 break-words font-medium">{r.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">#{i + 1}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-muted-foreground">Outreach</dt>
                  <dd>{r.outreach}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Deals</dt>
                  <dd>{r.deals}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Revenue</dt>
                  <dd>{k(r.revenue)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Commission</dt>
                  <dd>{k(r.commission)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Points</dt>
                  <dd>{r.points}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Reports</dt>
                  <dd>{r.reports}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1">#</th>
                <th>BDP</th>
                <th className="text-right">Outreach</th>
                <th className="text-right">Deals</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Commission</th>
                <th className="text-right">Points</th>
                <th className="text-right">Reports</th>
              </tr>
            </thead>
            <tbody>
              {report.data?.rows.map((r, i) => (
                <tr key={r.userId} className="border-t border-border">
                  <td className="py-1">{i + 1}</td>
                  <td>{r.name}</td>
                  <td className="text-right">{r.outreach}</td>
                  <td className="text-right">{r.deals}</td>
                  <td className="text-right">{k(r.revenue)}</td>
                  <td className="text-right">{k(r.commission)}</td>
                  <td className="text-right">{r.points}</td>
                  <td className="text-right">{r.reports}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {report.data?.rows.length === 0 && (
          <p className="py-4 text-sm text-muted-foreground">No data for this selection.</p>
        )}
      </Card>
      <Card>
        <h2 className="font-semibold">This week's submissions</h2>
        <ul className="mt-2 divide-y divide-border text-sm">
          {subs.data?.map((s) => (
            <li
              key={s.userId}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span>
                {s.name} <Badge value={s.submitted ? (s.onTime ? "on time" : "late") : "missing"} />
              </span>
              {s.submitted && s.reportId && (
                <Button
                  variant="secondary"
                  onClick={() => void openWeeklyPdf(s.reportId as string)}
                >
                  Open submitted PDF
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="font-semibold">Report edit requests</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Approving grants the BDP one opportunity to update and resubmit that report.
        </p>
        <ul className="mt-3 divide-y divide-border text-sm">
          {editRequests.data?.map((request) => (
            <li key={request.id} className="space-y-3 py-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium">
                    {request.name ?? "BDP"} · Week of {request.weekStart}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{request.reason}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Requested{" "}
                    {new Date(request.requestedAt).toLocaleString("en-KE", {
                      timeZone: "Africa/Nairobi",
                    })}
                  </p>
                </div>
                <Badge value="pending" />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => void openWeeklyPdf(request.reportId)}>
                  Open report PDF
                </Button>
                <Button
                  onClick={() => decide.mutate({ id: request.id, decision: "approved" })}
                  disabled={decide.isPending}
                >
                  Approve edit
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setDeclining(request)}
                  disabled={decide.isPending}
                >
                  Decline
                </Button>
              </div>
            </li>
          ))}
          {editRequests.data?.length === 0 && (
            <li className="py-3 text-muted-foreground">No pending edit requests.</li>
          )}
        </ul>
      </Card>
      <PromptDialog
        open={declining !== null}
        onOpenChange={(open) => {
          if (!open && !decide.isPending) setDeclining(null);
        }}
        title="Decline edit request"
        description={
          declining ? `${declining.name ?? "BDP"} · week of ${declining.weekStart}` : undefined
        }
        label="Response to the BDP"
        placeholder="Explain why the request is being declined"
        confirmLabel="Decline request"
        pending={decide.isPending}
        onSubmit={(response) => {
          if (declining) decide.mutate({ id: declining.id, decision: "declined", response });
        }}
      />
    </div>
  );
}
