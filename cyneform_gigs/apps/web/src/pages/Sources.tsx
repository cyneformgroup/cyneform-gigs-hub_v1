import type { RunDetail, RunItem, SourceItem } from "@cyneform/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LiveRuns } from "../components/LiveRuns";
import { StatusPill } from "../components/StatusPill";
import { SourceForm } from "../components/sources/SourceForm";
import { Alert, Button, Card } from "../components/ui";
import { api, messageOf } from "../lib/api";
import { useAuth } from "../lib/auth";

const Pill = ({ v }: { v: string }) => <StatusPill value={v} />;
const when = (d: string | null) => (d ? new Date(d).toLocaleString("en-KE") : "—");

export function Sources() {
  const { can } = useAuth();
  const manage = can("sources.manage");
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<SourceItem | "new" | null>(null);
  const [openRun, setOpenRun] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sources = useQuery({
    queryKey: ["sources"],
    queryFn: () => api<SourceItem[]>("/sources"),
  });
  const runs = useQuery({
    queryKey: ["runs"],
    queryFn: () => api<RunItem[]>("/sources/runs"),
    refetchInterval: 10_000,
  });
  const detail = useQuery({
    queryKey: ["run", openRun],
    queryFn: () => api<RunDetail>(`/sources/runs/${openRun}`),
    enabled: !!openRun,
  });

  const runNow = useMutation({
    mutationFn: (id: string) => api<unknown>(`/sources/${id}/run`, { method: "POST" }),
    onSuccess: () => {
      setNotice("Run queued. It appears in the history below within seconds.");
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ["runs"] }), 3000);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/sources/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sources"] }),
  });

  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Lead sources</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sites the hunter reads for gigs. Only add sites whose terms allow it.
          </p>
        </div>
        {manage && !editing && <Button onClick={() => setEditing("new")}>Add source</Button>}
      </div>

      <div className="mt-4 space-y-2 empty:hidden">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(runNow.error || remove.error) && (
          <Alert tone="error">{messageOf(runNow.error ?? remove.error)}</Alert>
        )}
      </div>

      {can("sources.view") && <LiveRuns />}

      {editing && (
        <div className="mt-6">
          <SourceForm
            key={editing === "new" ? "new" : editing.id}
            initial={editing === "new" ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        </div>
      )}

      <Card className="mt-6 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-2">Source</th>
              <th>Method</th>
              <th>Schedule</th>
              <th>Next run</th>
              <th>Health</th>
              <th>Last run</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sources.data?.map((s) => (
              <tr key={s.id}>
                <td className="py-2">
                  <span className="font-medium">{s.name}</span>
                  {!s.enabled && (
                    <span className="ml-2 text-xs text-muted-foreground">disabled</span>
                  )}
                  {s.autoPublish && <span className="ml-2 text-xs text-primary">auto-publish</span>}
                </td>
                <td>{s.config.strategy}</td>
                <td>{s.schedule ?? "manual"}</td>
                <td>{when(s.nextRunAt)}</td>
                <td>
                  <Pill v={s.health} />
                </td>
                <td>{when(s.lastRunAt)}</td>
                <td className="space-x-3 whitespace-nowrap text-right">
                  {manage && (
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => runNow.mutate(s.id)}
                    >
                      Run now
                    </button>
                  )}
                  {manage && (
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => setEditing(s)}
                    >
                      Edit
                    </button>
                  )}
                  {manage && (
                    <button
                      type="button"
                      className="text-destructive hover:underline"
                      onClick={() => window.confirm(`Delete "${s.name}"?`) && remove.mutate(s.id)}
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {sources.data?.length === 0 && (
              <tr>
                <td colSpan={7} className="py-6 text-center text-muted-foreground">
                  No sources yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <Card className="mt-6 overflow-x-auto">
        <h2 className="font-semibold">Run history</h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-2">Source</th>
              <th>Started</th>
              <th>Status</th>
              <th>Pages</th>
              <th>Found</th>
              <th>Added</th>
              <th>Dup</th>
              <th>Rejected</th>
              <th>Errors</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {runs.data?.map((r) => (
              <tr
                key={r.id}
                className="cursor-pointer hover:bg-muted/60"
                onClick={() => setOpenRun(openRun === r.id ? null : r.id)}
              >
                <td className="py-2">
                  {r.sourceName ?? "—"}{" "}
                  <span className="text-xs text-muted-foreground">{r.trigger}</span>
                </td>
                <td>{when(r.startedAt)}</td>
                <td>
                  <Pill v={r.status} />
                </td>
                <td>{r.pages}</td>
                <td>{r.found}</td>
                <td>{r.added}</td>
                <td>{r.duplicates}</td>
                <td>{r.rejected}</td>
                <td>{r.errorCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {openRun && detail.data && (
          <ul className="mt-3 space-y-1 border-t border-border pt-3 text-xs text-destructive">
            {detail.data.errors.map((e) => (
              <li key={e.stage + e.message + e.url}>
                {e.stage}: {e.message} {e.url && `(${e.url})`}
              </li>
            ))}
            {detail.data.errors.length === 0 && (
              <li className="text-muted-foreground">No errors in this run.</li>
            )}
          </ul>
        )}
      </Card>
    </div>
  );
}
