import type { QuoteCreateInput } from "@cyneform/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { Alert, Button, Card, Field } from "../components/ui";
import { api, messageOf } from "../lib/api";

type Category = { id: string; name: string };
type Preset = { id: string; categoryId: string; name: string };
type QuoteRow = {
  id: string;
  number: string;
  title: string;
  clientName: string | null;
  category: string;
  status: string;
  updatedAt: string;
};

export function Quotes() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const categories = useQuery({
    queryKey: ["quote-categories"],
    queryFn: () => api<Category[]>("/quotes/catalog/categories"),
  });
  const presets = useQuery({
    queryKey: ["quote-presets", categoryId],
    queryFn: () =>
      api<Preset[]>(`/quotes/catalog/presets${categoryId ? `?categoryId=${categoryId}` : ""}`),
    enabled: !!categoryId,
  });
  const list = useQuery({
    queryKey: ["quotes", q, status],
    queryFn: () =>
      api<QuoteRow[]>(
        `/quotes?${new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}) })}`,
      ),
  });
  const create = useMutation({
    mutationFn: (body: QuoteCreateInput) =>
      api<{ id: string }>("/quotes", { method: "POST", body }),
    onSuccess: async (quote) => {
      await qc.invalidateQueries({ queryKey: ["quotes"] });
      window.location.assign(`/quotes/${quote.id}`);
    },
  });
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Quotes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Build project estimates and track client decisions.
          </p>
        </div>
        <Button onClick={() => setCreateOpen((open) => !open)}>
          {createOpen ? "Close" : "New quote"}
        </Button>
      </header>
      {createOpen && (
        <Card>
          <h2 className="font-semibold">New quote</h2>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              create.mutate({
                title: String(form.get("title") ?? ""),
                clientName: String(form.get("client") ?? "") || null,
                categoryId: String(form.get("category") ?? ""),
                ...(String(form.get("preset") ?? "")
                  ? { presetId: String(form.get("preset")) }
                  : {}),
                blank: !String(form.get("preset") ?? ""),
              });
            }}
          >
            <Field label="Quote title" name="title" required />
            <Field label="Client name" name="client" />
            <label className="text-sm">
              Category
              <select
                required
                name="category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3"
              >
                <option value="">Choose category</option>
                {categories.data?.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Preset
              <select
                name="preset"
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3"
              >
                <option value="">Blank ledger</option>
                {presets.data?.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </label>
            {create.error && <Alert tone="error">{messageOf(create.error)}</Alert>}
            <div className="sm:col-span-2">
              <Button disabled={create.isPending || !categoryId}>
                {create.isPending ? "Creating…" : "Create quote"}
              </Button>
            </div>
          </form>
        </Card>
      )}
      <Card>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
          <Field
            label="Search quotes"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Number, title, or client"
          />
          <label className="text-sm">
            Status
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3"
            >
              <option value="">All statuses</option>
              {["draft", "sent", "won", "lost", "archived"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        {list.error && <Alert tone="error">{messageOf(list.error)}</Alert>}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                {["Number", "Title", "Client", "Category", "Status", "Updated"].map((h) => (
                  <th key={h} className="px-3 py-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.data?.map((quote) => (
                <tr key={quote.id} className="hover:bg-muted/40">
                  <td className="px-3 py-3 font-mono text-xs">
                    <Link className="text-primary hover:underline" to={`/quotes/${quote.id}`}>
                      {quote.number}
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <Link className="font-medium hover:underline" to={`/quotes/${quote.id}`}>
                      {quote.title}
                    </Link>
                  </td>
                  <td className="px-3 py-3">{quote.clientName ?? "—"}</td>
                  <td className="px-3 py-3">{quote.category}</td>
                  <td className="px-3 py-3 capitalize">{quote.status}</td>
                  <td className="px-3 py-3 text-muted-foreground">
                    {new Date(quote.updatedAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.data?.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No quotes match these filters.
          </p>
        )}
      </Card>
    </div>
  );
}
