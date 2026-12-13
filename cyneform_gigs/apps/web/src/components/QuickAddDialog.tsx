import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, messageOf } from "../lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./kit/dialog";
import { Button, Field, SelectField } from "./ui";

export function QuickAddDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<{ title: string }>("/gigs/quick-add", { method: "POST", body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["gigs"] });
      onOpenChange(false);
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-popover sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Quick Add opportunity</DialogTitle>
          <DialogDescription>
            Add a lead from email alerts, social groups, WhatsApp or another source that should not
            be crawled.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const value = (key: string) => String(form.get(key) ?? "").trim();
            add.mutate({
              title: value("title"),
              url: value("url"),
              note: value("note") || undefined,
              deadlineAt: value("deadlineAt") || undefined,
              eventStartAt: value("eventStartAt") || undefined,
              kind: value("kind"),
              foundOn: value("foundOn"),
            });
          }}
        >
          <Field label="Title" name="title" required minLength={5} className="sm:col-span-2" />
          <Field label="Original link" name="url" type="url" required className="sm:col-span-2" />
          <SelectField label="Kind" name="kind" defaultValue="job">
            <option value="tender">Tender</option>
            <option value="freelance">Freelance</option>
            <option value="job">Job</option>
            <option value="event">Event</option>
            <option value="signal">Signal</option>
          </SelectField>
          <Field
            label="Found on"
            name="foundOn"
            required
            placeholder="Email alert, Facebook group, WhatsApp…"
          />
          <Field label="Deadline (optional)" name="deadlineAt" placeholder="e.g. 31/12/2026" />
          <Field
            label="Event start (for events)"
            name="eventStartAt"
            placeholder="e.g. 31/12/2026"
          />
          <label className="block space-y-1.5 text-sm sm:col-span-2">
            <span className="font-medium">Notes</span>
            <textarea
              name="note"
              rows={4}
              maxLength={20000}
              className="w-full rounded-md border border-input bg-background px-3 py-2"
            />
          </label>
          {add.error && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {messageOf(add.error)}
            </p>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={add.isPending}>
              {add.isPending ? "Adding…" : "Add opportunity"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
