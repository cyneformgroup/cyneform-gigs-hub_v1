import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { Alert, Button, Card, Field } from "../components/ui";
import { api, messageOf } from "../lib/api";

type Category = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sort: number;
  active: boolean;
};
type Item = {
  id: string;
  code: string;
  categoryId: string | null;
  title: string;
  description: string | null;
  kind: string;
  active: boolean;
  unitAmountMinor: number;
  defaultQtyX1000: number;
  defaultPctOfGrossBp: number | null;
  unit: string;
  etimsReminder: boolean;
  whtApplies: boolean;
  placeholder: boolean;
  sort: number;
};
type Preset = {
  id: string;
  categoryId: string;
  name: string;
  active: boolean;
  description: string | null;
  sort: number;
  lines: {
    id: string;
    catalogItemId: string | null;
    title: string;
    description: string | null;
    kind: string;
    qtyX1000: number;
    unit: string;
    unitAmountMinor: number;
    pctOfGrossBp: number | null;
    whtApplies: boolean;
    etimsRequired: boolean;
    includedByDefault: boolean;
    placeholder: boolean;
  }[];
};
type AdminData = { categories: Category[]; items: Item[]; presets: Preset[] };

export function QuoteCatalogAdmin() {
  const qc = useQueryClient();
  const [categoryCode, setCategoryCode] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [itemTitle, setItemTitle] = useState("");
  const [itemCategory, setItemCategory] = useState("");
  const [itemKind, setItemKind] = useState("revenue");
  const [presetName, setPresetName] = useState("");
  const [presetCategory, setPresetCategory] = useState("");
  const [presetItemIds, setPresetItemIds] = useState<string[]>([]);
  const data = useQuery({
    queryKey: ["quote-catalog-admin"],
    queryFn: () => api<AdminData>("/quotes/catalog/admin"),
  });
  const createCategory = useMutation({
    mutationFn: () =>
      api<AdminData>("/quotes/catalog/categories", {
        method: "POST",
        body: {
          code: categoryCode.trim().toUpperCase(),
          name: categoryName.trim(),
          sort: 0,
          active: true,
        },
      }),
    onSuccess: async () => {
      setCategoryCode("");
      setCategoryName("");
      await qc.invalidateQueries({ queryKey: ["quote-catalog-admin"] });
      await qc.invalidateQueries({ queryKey: ["quote-categories"] });
    },
  });
  const createItem = useMutation({
    mutationFn: () =>
      api<AdminData>("/quotes/catalog/items", {
        method: "POST",
        body: {
          code: itemCode.trim().toUpperCase(),
          categoryId: itemCategory || null,
          title: itemTitle.trim(),
          kind: itemKind,
          defaultQtyX1000: 1000,
          unit: "unit",
          unitAmountMinor: 0,
          whtApplies: ["bdp_commission", "developer_fee", "external_crew"].includes(itemKind),
          etimsRequired: false,
          placeholder: true,
          active: true,
          sort: data.data?.items.length ?? 0,
        },
      }),
    onSuccess: async () => {
      setItemCode("");
      setItemTitle("");
      await qc.invalidateQueries({ queryKey: ["quote-catalog-admin"] });
    },
  });
  const createPreset = useMutation({
    mutationFn: () =>
      api<AdminData>("/quotes/catalog/presets", {
        method: "POST",
        body: {
          categoryId: presetCategory,
          name: presetName.trim(),
          active: true,
          sort: data.data?.presets.length ?? 0,
          lines: (data.data?.items ?? [])
            .filter((item) => presetItemIds.includes(item.id))
            .map((item) => ({
              catalogItemId: item.id,
              title: item.title,
              description: item.description,
              kind: item.kind,
              qtyX1000: item.defaultQtyX1000,
              unit: item.unit,
              unitAmountMinor: item.unitAmountMinor,
              pctOfGrossBp: item.defaultPctOfGrossBp,
              whtApplies: item.whtApplies,
              etimsRequired: item.etimsReminder,
              included: true,
              placeholder: item.placeholder,
            })),
        },
      }),
    onSuccess: async () => {
      setPresetName("");
      setPresetItemIds([]);
      await qc.invalidateQueries({ queryKey: ["quote-catalog-admin"] });
      await qc.invalidateQueries({ queryKey: ["quote-presets"] });
    },
  });
  const toggleActive = useMutation({
    mutationFn: async (
      target:
        | { type: "categories"; row: Category }
        | { type: "items"; row: Item }
        | { type: "presets"; row: Preset },
    ) => {
      const { type, row } = target;
      const body =
        type === "categories"
          ? {
              code: row.code,
              name: row.name,
              description: row.description,
              sort: row.sort,
              active: !row.active,
            }
          : type === "items"
            ? {
                code: row.code,
                categoryId: row.categoryId,
                title: row.title,
                description: row.description,
                kind: row.kind,
                defaultQtyX1000: row.defaultQtyX1000,
                unit: row.unit,
                unitAmountMinor: row.unitAmountMinor,
                defaultPctOfGrossBp: row.defaultPctOfGrossBp,
                etimsRequired: row.etimsReminder,
                whtApplies: row.whtApplies,
                placeholder: row.placeholder,
                sort: row.sort,
                active: !row.active,
              }
            : {
                categoryId: row.categoryId,
                name: row.name,
                description: row.description,
                sort: row.sort,
                active: !row.active,
                lines: row.lines.map((line) => ({
                  catalogItemId: line.catalogItemId,
                  title: line.title,
                  description: line.description,
                  kind: line.kind,
                  qtyX1000: line.qtyX1000,
                  unit: line.unit,
                  unitAmountMinor: line.unitAmountMinor,
                  pctOfGrossBp: line.pctOfGrossBp,
                  whtApplies: line.whtApplies,
                  etimsRequired: line.etimsRequired,
                  included: line.includedByDefault,
                  placeholder: line.placeholder,
                })),
              };
      return api<AdminData>(`/quotes/catalog/${type}/${row.id}`, { method: "PATCH", body });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["quote-catalog-admin"] });
      await qc.invalidateQueries({ queryKey: ["quote-categories"] });
      await qc.invalidateQueries({ queryKey: ["quote-presets"] });
    },
  });
  if (data.isLoading) return <Card>Loading quote catalog…</Card>;
  if (data.error || !data.data) return <Alert tone="error">{messageOf(data.error)}</Alert>;
  const categories = data.data.categories;
  return (
    <div className="space-y-5">
      <header>
        <Link to="/quotes" className="text-sm text-primary hover:underline">
          ← Quotes
        </Link>
        <h1 className="mt-2 text-xl font-semibold">Quote catalog and presets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage reusable categories, line items, and quote starting points.
        </p>
      </header>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <h2 className="font-semibold">Add category</h2>
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              createCategory.mutate();
            }}
          >
            <Field
              label="Code"
              required
              value={categoryCode}
              onChange={(event) => setCategoryCode(event.target.value)}
            />
            <Field
              label="Name"
              required
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
            />
            <Button disabled={createCategory.isPending}>Add category</Button>
          </form>
          {createCategory.error && (
            <Alert className="mt-3" tone="error">
              {messageOf(createCategory.error)}
            </Alert>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold">Add catalog item</h2>
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              createItem.mutate();
            }}
          >
            <Field
              label="Code"
              required
              value={itemCode}
              onChange={(event) => setItemCode(event.target.value)}
            />
            <Field
              label="Title"
              required
              value={itemTitle}
              onChange={(event) => setItemTitle(event.target.value)}
            />
            <label className="block text-sm">
              Category
              <select
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3"
                value={itemCategory}
                onChange={(event) => setItemCategory(event.target.value)}
              >
                <option value="">No category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Kind
              <select
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3"
                value={itemKind}
                onChange={(event) => setItemKind(event.target.value)}
              >
                {[
                  "revenue",
                  "bdp_commission",
                  "developer_fee",
                  "external_crew",
                  "hard_cost",
                  "other_expense",
                ].map((kind) => (
                  <option key={kind}>{kind}</option>
                ))}
              </select>
            </label>
            <Button disabled={createItem.isPending}>Add item</Button>
          </form>
          {createItem.error && (
            <Alert className="mt-3" tone="error">
              {messageOf(createItem.error)}
            </Alert>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold">Add preset</h2>
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              createPreset.mutate();
            }}
          >
            <Field
              label="Name"
              required
              value={presetName}
              onChange={(event) => setPresetName(event.target.value)}
            />
            <label className="block text-sm">
              Category
              <select
                required
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3"
                value={presetCategory}
                onChange={(event) => setPresetCategory(event.target.value)}
              >
                <option value="">Choose category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-muted-foreground">
              Choose active catalog rows to copy into new quotes from this preset.
            </p>
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Preset rows</legend>
              {data.data.items
                .filter((item) => item.active)
                .map((item) => (
                  <label key={item.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={presetItemIds.includes(item.id)}
                      onChange={(event) =>
                        setPresetItemIds((current) =>
                          event.target.checked
                            ? [...current, item.id]
                            : current.filter((id) => id !== item.id),
                        )
                      }
                    />
                    {item.title} · {item.code}
                  </label>
                ))}
            </fieldset>
            <Button disabled={createPreset.isPending || !presetCategory}>Add preset</Button>
          </form>
          {createPreset.error && (
            <Alert className="mt-3" tone="error">
              {messageOf(createPreset.error)}
            </Alert>
          )}
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <h2 className="font-semibold">Categories</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {categories.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3">
                <span>
                  {item.name}
                  <span className="ml-2 text-muted-foreground">{item.code}</span>
                </span>
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-xs"
                  onClick={() => toggleActive.mutate({ type: "categories", row: item })}
                >
                  {item.active ? "Deactivate" : "Activate"}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">Catalog items</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {data.data.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3">
                <span>
                  {item.title}
                  <span className="ml-2 text-muted-foreground">{item.code}</span>
                </span>
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-xs"
                  onClick={() => toggleActive.mutate({ type: "items", row: item })}
                >
                  {item.active ? "Deactivate" : "Activate"}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">Presets</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {data.data.presets.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3">
                <span>
                  {item.name}
                  <span className="ml-2 text-muted-foreground">{item.lines.length} rows</span>
                </span>
                <Button
                  variant="ghost"
                  className="h-8 px-2 text-xs"
                  onClick={() => toggleActive.mutate({ type: "presets", row: item })}
                >
                  {item.active ? "Deactivate" : "Activate"}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      {toggleActive.error && <Alert tone="error">{messageOf(toggleActive.error)}</Alert>}
    </div>
  );
}
