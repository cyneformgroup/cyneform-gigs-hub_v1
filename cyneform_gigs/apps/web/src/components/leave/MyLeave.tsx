import type { CreateLeaveInput, LeaveRequest } from "@cyneform/types";
import { CreateLeaveSchema } from "@cyneform/validators";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { ApiError, api, messageOf } from "../../lib/api";
import { readForm } from "../../lib/form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../kit/dialog";
import { Alert, Badge, Button, Card, Field } from "../ui";

const area =
  "mt-1 w-full rounded-lg border border-input bg-muted/40 px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none";

export function MyLeave() {
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [success, setSuccess] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["leave"] });

  const list = useQuery({
    queryKey: ["leave", "mine"],
    queryFn: () => api<LeaveRequest[]>("/leave/mine"),
  });
  const todayEAT = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });

  const create = useMutation({
    mutationFn: (body: CreateLeaveInput) => api<LeaveRequest>("/leave", { method: "POST", body }),
    onSuccess: () => {
      setFormOpen(false);
      setErrors({});
      setSuccess(true);
      refresh();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
    },
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api<LeaveRequest>(`/leave/${id}/cancel`, { method: "POST" }),
    onSuccess: refresh,
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readForm(event.currentTarget, CreateLeaveSchema);
    if (result.ok === false) return setErrors(result.errors);
    setErrors({});
    setSuccess(false);
    create.mutate(result.data);
  }

  const serverError =
    create.error && !(create.error instanceof ApiError && create.error.fields)
      ? create.error
      : null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">My leave</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Submit a request and track its status here.
          </p>
        </div>
        <Button
          onClick={() => {
            setErrors({});
            create.reset();
            setFormOpen(true);
          }}
        >
          Request leave
        </Button>
      </div>

      {success && <Alert tone="success">Request sent. You will see the decision here.</Alert>}
      {serverError && <Alert tone="error">{messageOf(serverError)}</Alert>}
      {cancel.error && <Alert tone="error">{messageOf(cancel.error)}</Alert>}

      <Card className="p-0">
        <ul className="divide-y divide-border">
          {list.data?.map((request) => (
            <li
              key={request.id}
              className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">
                    {request.startDate} <span aria-hidden="true">→</span> {request.endDate}
                  </p>
                  <span className="text-muted-foreground">
                    ({request.days} {request.days === 1 ? "day" : "days"})
                  </span>
                  <Badge value={request.status} />
                </div>
                <p className="break-words text-foreground/80">{request.reason}</p>
                {request.decisionNote && (
                  <p className="break-words text-muted-foreground">
                    Note from {request.decidedByName}: {request.decisionNote}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Requested{" "}
                  {new Date(request.createdAt).toLocaleDateString("en-KE", {
                    timeZone: "Africa/Nairobi",
                  })}
                </p>
              </div>
              {(request.status === "pending" ||
                (request.status === "approved" && request.startDate > todayEAT)) && (
                <Button
                  variant="secondary"
                  className="w-full shrink-0 sm:w-auto"
                  onClick={() => cancel.mutate(request.id)}
                  disabled={cancel.isPending}
                >
                  {cancel.isPending ? "Cancelling..." : "Cancel request"}
                </Button>
              )}
            </li>
          ))}
          {list.isLoading && (
            <li className="p-6 text-center text-sm text-muted-foreground">
              Loading leave requests...
            </li>
          )}
          {list.error && (
            <li className="p-4">
              <Alert tone="error">{messageOf(list.error)}</Alert>
            </li>
          )}
          {list.data?.length === 0 && (
            <li className="p-6 text-center text-sm text-muted-foreground">
              No leave requests yet.
            </li>
          )}
        </ul>
      </Card>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setErrors({});
        }}
      >
        <DialogContent className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] flex-col gap-4 overflow-hidden bg-popover p-4 sm:h-auto sm:max-h-[90dvh] sm:w-full sm:max-w-2xl sm:p-6">
          <DialogHeader className="shrink-0">
            <DialogTitle>Request leave</DialogTitle>
            <DialogDescription>
              Choose the dates and explain why you need leave. Your manager will review the request.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={onSubmit}
            noValidate
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain pr-1 scrollbar-none [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden">
              {serverError && <Alert tone="error">{messageOf(serverError)}</Alert>}
              <Field
                label="From"
                name="startDate"
                type="date"
                min={todayEAT}
                error={errors.startDate}
              />
              <Field label="To" name="endDate" type="date" min={todayEAT} error={errors.endDate} />
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Reason</span>
                <textarea
                  name="reason"
                  required
                  minLength={3}
                  maxLength={500}
                  rows={4}
                  aria-invalid={Boolean(errors.reason)}
                  className={`${area} ${errors.reason ? "border-destructive ring-1 ring-destructive/40" : ""}`}
                />
                {errors.reason && (
                  <span className="block text-xs text-destructive">{errors.reason}</span>
                )}
              </label>
            </div>
            <DialogFooter className="shrink-0 border-t border-border bg-popover pt-3 pb-[env(safe-area-inset-bottom)]">
              <Button
                variant="secondary"
                onClick={() => setFormOpen(false)}
                disabled={create.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Sending..." : "Send request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
