import type { TrainingItem, ViewSession } from "@cyneform/types";
import { DEFAULT_WATERMARK } from "@cyneform/validators";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/kit/dialog";
import { ConfirmDialog } from "../components/PromptDialog";
import { TrainingViewer } from "../components/TrainingViewer";
import { Alert, Badge, Button, Card, Field } from "../components/ui";
import { api, messageOf } from "../lib/api";
import { useAuth } from "../lib/auth";

const categories = [
  ["onboarding", "Onboarding & company culture"],
  ["products-services", "Products & services"],
  ["sales-business-development", "Sales & business development"],
  ["crm-lead-management", "CRM & lead management"],
  ["client-communication", "Client communication & negotiation"],
  ["policies-compliance", "Policies, ethics & compliance"],
  ["tools-systems", "Tools & systems"],
  ["professional-development", "Professional development"],
  ["reference", "Reference materials"],
] as const;
const field =
  "w-full rounded-lg border border-input bg-muted/40 px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none";

type BatchUpload = {
  files: File[];
  folder: string;
  description: string;
  watermark: string;
};

function fileTitle(file: File) {
  const name = file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  return (name.length >= 3 ? name : `Training material ${name}`).slice(0, 150);
}

export function Training() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [session, setSession] = useState<(ViewSession & { id: string }) | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [removeTarget, setRemoveTarget] = useState<TrainingItem | null>(null);
  const files = useQuery({
    queryKey: ["training"],
    queryFn: () => api<TrainingItem[]>("/training"),
  });
  const open = useMutation({
    mutationFn: (id: string) =>
      api<ViewSession>(`/training/${id}/view`, { method: "POST" }).then((value) => ({
        ...value,
        id,
      })),
    onSuccess: (value) => {
      setSession(value);
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
    onError: (error) => setMessage({ tone: "error", text: messageOf(error) }),
  });
  const upload = useMutation({
    mutationFn: async (input: BatchUpload) => {
      let uploaded = 0;
      for (const file of input.files) {
        setUploadProgress(`Uploading ${uploaded + 1} of ${input.files.length}: ${file.name}`);
        const form = new FormData();
        form.set("title", fileTitle(file));
        form.set("folder", input.folder);
        form.set("description", input.description);
        form.set("watermark", input.watermark);
        form.set("file", file);
        try {
          await api<{ id: string }>("/training", { method: "POST", body: form });
        } catch (error) {
          throw new Error(
            `Upload stopped at ${file.name}. ${uploaded} of ${input.files.length} files were already uploaded. ${messageOf(error)}`,
          );
        }
        uploaded += 1;
      }
      return uploaded;
    },
    onSuccess: (count) => {
      setUploadOpen(false);
      setUploadProgress("");
      setMessage({
        tone: "success",
        text: `${count} training ${count === 1 ? "item was" : "items were"} uploaded. BDPs were notified.`,
      });
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
    onError: (error) => {
      setUploadProgress("");
      setMessage({ tone: "error", text: messageOf(error) });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/training/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setRemoveTarget(null);
      void qc.invalidateQueries({ queryKey: ["training"] });
    },
    onError: (error) => setMessage({ tone: "error", text: messageOf(error) }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const selected = data
      .getAll("files")
      .filter((item): item is File => item instanceof File && item.size > 0);
    if (selected.length === 0) {
      setMessage({ tone: "error", text: "Choose at least one training file." });
      return;
    }
    if (selected.length > 20) {
      setMessage({ tone: "error", text: "Upload no more than 20 files in one batch." });
      return;
    }
    setMessage(null);
    upload.mutate(
      {
        files: selected,
        folder: String(data.get("folder") ?? "onboarding"),
        description: String(data.get("description") ?? ""),
        watermark: String(data.get("watermark") ?? DEFAULT_WATERMARK),
      },
      { onSuccess: () => form.reset() },
    );
  }

  const folders = new Map<string, TrainingItem[]>();
  for (const item of files.data ?? [])
    folders.set(item.folder, [...(folders.get(item.folder) ?? []), item]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Training library</h1>
        {can("training.manage") && (
          <Button
            onClick={() => {
              setMessage(null);
              upload.reset();
              setUploadOpen(true);
            }}
          >
            Upload training material
          </Button>
        )}
      </div>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <p className="text-sm text-foreground/80">
        Browse and view your company training materials here.
      </p>

      {[...folders].map(([folder, items]) => (
        <Card key={folder}>
          <h2 className="font-semibold">
            {categories.find(([value]) => value === folder)?.[1] ?? folder.replace(/-/g, " ")}
          </h2>
          <ul className="divide-y">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="min-w-0">
                  <b className="break-words">{item.title}</b>
                  <span className="block break-words text-xs text-muted-foreground">
                    {item.fileType.toUpperCase()} · {(item.sizeBytes / 1048576).toFixed(1)} MB
                    {item.description ? ` · ${item.description}` : ""}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {item.viewed && <Badge value="viewed" />}
                  <Button onClick={() => open.mutate(item.id)} disabled={open.isPending}>
                    {open.isPending && open.variables === item.id ? "Opening..." : "Open in app"}
                  </Button>
                  {can("training.manage") && (
                    <Button
                      variant="secondary"
                      onClick={() => setRemoveTarget(item)}
                      disabled={remove.isPending}
                    >
                      Remove
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {files.data?.length === 0 && <Card>No training material yet.</Card>}

      <Dialog
        open={uploadOpen}
        onOpenChange={(value) => {
          if (!upload.isPending) setUploadOpen(value);
        }}
      >
        <DialogContent className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] flex-col gap-4 overflow-hidden bg-popover p-4 sm:h-auto sm:max-h-[90dvh] sm:w-full sm:max-w-2xl sm:p-6">
          <DialogHeader className="shrink-0">
            <DialogTitle>Upload training material</DialogTitle>
            <DialogDescription>
              Add up to 20 files in one batch. Each file becomes a separate item in the selected
              training category.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={submit}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            encType="multipart/form-data"
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain pr-1 [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden">
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Training category</span>
                <select name="folder" defaultValue="onboarding" className={field}>
                  {categories.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Files</span>
                <input
                  name="files"
                  type="file"
                  multiple
                  required
                  accept=".pdf,.docx,.pptx,.mp4,.jpg,.jpeg,.png"
                  className="block w-full rounded-lg border border-input bg-muted/40 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-primary-foreground"
                />
                <span className="block text-xs text-muted-foreground">
                  PDF, DOCX, PPTX, MP4, JPG or PNG. Up to 50 MB each, 20 files per batch. Images
                  work well for slide screenshots, diagrams and posters.
                </span>
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Description shared by the batch (optional)</span>
                <textarea
                  name="description"
                  maxLength={1000}
                  rows={3}
                  className={field}
                  placeholder="What should staff learn from these materials?"
                />
              </label>
              <Field
                label="Viewer watermark"
                name="watermark"
                defaultValue={DEFAULT_WATERMARK}
                maxLength={200}
              />
              {upload.isError && <Alert tone="error">{messageOf(upload.error)}</Alert>}
            </div>
            {uploadProgress && (
              <p className="shrink-0 py-2 text-xs text-muted-foreground" role="status">
                {uploadProgress}
              </p>
            )}
            <DialogFooter className="shrink-0 border-t border-border bg-popover pt-3 pb-[env(safe-area-inset-bottom)]">
              <Button
                variant="secondary"
                onClick={() => setUploadOpen(false)}
                disabled={upload.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={upload.isPending}>
                {upload.isPending ? "Uploading batch..." : "Upload files"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(value) => {
          if (!value && !remove.isPending) setRemoveTarget(null);
        }}
        title="Remove training material?"
        description={
          removeTarget
            ? `“${removeTarget.title}” will be removed from the training library.`
            : undefined
        }
        confirmLabel="Remove material"
        cancelLabel="Keep material"
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (removeTarget) remove.mutate(removeTarget.id);
        }}
      />

      {session && (
        <TrainingViewer
          session={session}
          onClose={() => setSession(null)}
          onPlay={() => {
            void api<void>(`/training/${session.id}/play`, { method: "POST" }).catch((error) =>
              setMessage({ tone: "error", text: messageOf(error) }),
            );
          }}
        />
      )}
    </div>
  );
}
