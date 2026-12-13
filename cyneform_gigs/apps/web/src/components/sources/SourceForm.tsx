import type { PreviewResult, SourceItem } from "@cyneform/types";
import {
  SCHEDULE_PRESETS,
  SOURCE_ADAPTERS,
  SOURCE_STRATEGIES,
  SourceInputSchema,
} from "@cyneform/validators";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api, messageOf } from "../../lib/api";
import { Alert, Button, Card, Field, SelectField } from "../ui";
import { HUNTING_PRESETS } from "./hunting-presets";

const area = "w-full rounded-md border border-input px-3 py-2 text-sm";
const presetOf = (cron: string | null) =>
  !cron
    ? "manual"
    : (Object.entries(SCHEDULE_PRESETS).find(([, v]) => v === cron)?.[0] ?? "custom");

function buildInput(
  f: FormData,
  strategy: string,
  schedule: string,
  connector: string,
): Record<string, unknown> {
  const s = (k: string) => String(f.get(k) ?? "").trim() || undefined;
  const list = (k: string, sep: RegExp) =>
    String(f.get(k) ?? "")
      .split(sep)
      .map((x) => x.trim())
      .filter(Boolean);
  const selectorFields = {
    title: s("f.title"),
    link: s("f.link"),
    date: s("f.date"),
    venue: s("f.venue"),
    description: s("f.description"),
    organizer: s("f.organizer"),
    price: s("f.price"),
    contact: s("f.contact"),
  };
  let connectorConfig: unknown = {};
  try {
    connectorConfig = JSON.parse(String(f.get("connectorConfig") ?? "{}"));
  } catch {
    connectorConfig = { __invalid_json__: true };
  }
  let config: Record<string, unknown>;
  if (strategy === "jsonld") {
    config = { strategy, linkSelector: s("linkSelector") };
  } else if (strategy === "ical") {
    config = { strategy };
  } else if (strategy === "adapter") {
    let params: unknown;
    try {
      params = JSON.parse(String(f.get("adapterParams") ?? "{}"));
    } catch {
      params = { __invalid_json__: 1 };
    }
    config = { strategy, adapter: s("adapter") ?? "json-api", params };
  } else {
    config = {
      strategy,
      itemSelector: s("itemSelector"),
      nextSelector: s("nextSelector"),
      ...(strategy === "browser"
        ? { waitFor: s("waitFor"), scrolls: Number(s("scrolls") ?? 0) }
        : {}),
      fields: selectorFields,
    };
  }
  return {
    name: s("name") ?? "",
    startUrls: list("startUrls", /\s+/),
    category: s("category"),
    schedule:
      schedule === "manual"
        ? null
        : schedule === "custom"
          ? (s("cron") ?? "")
          : SCHEDULE_PRESETS[schedule as keyof typeof SCHEDULE_PRESETS],
    includeKeywords: list("include", /,/),
    excludeKeywords: list("exclude", /,/),
    maxPages: s("maxPages") ? Number(s("maxPages")) : undefined,
    enabled: f.has("enabled"),
    autoPublish: f.has("autoPublish"),
    tosChecked: f.has("tosChecked"),
    automationAllowed: s("automationAllowed") ?? "unknown",
    minIntervalMinutes: Number(s("minIntervalMinutes") ?? 60),
    maxItemsPerRun: Number(s("maxItemsPerRun") ?? 200),
    staleAfterDays: Number(s("staleAfterDays") ?? 14),
    defaultKind: s("defaultKind") ?? "event",
    defaultCategories: list("defaultCategories", /,/),
    priorityWeight: Number(s("priorityWeight") ?? 0),
    attributionText: s("attributionText"),
    attributionRequired: f.has("attributionRequired"),
    termsUrl: s("termsUrl"),
    tosNote: s("tosNote"),
    config,
    connector,
    connectorConfig,
  };
}

export function SourceForm({ initial, onDone }: { initial?: SourceItem; onDone: () => void }) {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [strategy, setStrategy] = useState<string>(initial?.config.strategy ?? "jsonld");
  const [connector, setConnector] = useState<string>(
    initial?.connector ??
      (initial?.config.strategy === "selectors" ? "html" : (initial?.config.strategy ?? "jsonld")),
  );
  const [schedule, setSchedule] = useState(presetOf(initial?.schedule ?? null));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const sel =
    initial?.config.strategy === "selectors" || initial?.config.strategy === "browser"
      ? initial.config
      : undefined;
  const jl = initial?.config.strategy === "jsonld" ? initial.config : undefined;
  const adapterCfg = initial?.config.strategy === "adapter" ? initial.config : undefined;
  const err = (k: string) =>
    Object.entries(errors).find(([p]) => p === k || p.startsWith(`${k}.`))?.[1];

  const test = useMutation({
    mutationFn: (body: unknown) =>
      initial
        ? api<PreviewResult>(`/sources/${initial.id}/test`, { method: "POST" })
        : api<PreviewResult>("/sources/test", { method: "POST", body }),
    onSuccess: setPreview,
  });
  const save = useMutation({
    mutationFn: (body: unknown) =>
      api<SourceItem>(initial ? `/sources/${initial.id}` : "/sources", {
        method: initial ? "PUT" : "POST",
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sources"] });
      onDone();
    },
  });

  function validate(forTest: boolean) {
    if (!formRef.current) return null;
    const raw = buildInput(new FormData(formRef.current), strategy, schedule, connector);
    const parsed = SourceInputSchema.safeParse(forTest ? { ...raw, enabled: false } : raw);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      return null;
    }
    setErrors({});
    return parsed.data;
  }

  const fieldRow = (key: string, label: string, hint?: string) => (
    <Field
      key={key}
      label={label}
      name={`f.${key}`}
      defaultValue={sel?.fields[key as keyof typeof sel.fields]}
      error={err(`config.fields.${key}`)}
      hint={hint}
    />
  );

  function applyPreset(key: string) {
    const preset = HUNTING_PRESETS[key];
    if (!preset || !formRef.current) return;
    setConnector(preset.connector);
    setSchedule("manual");
    const setValue = (name: string, value: string) => {
      const control = formRef.current?.elements.namedItem(name);
      if (control && "value" in control) (control as unknown as HTMLInputElement).value = value;
    };
    const setChecked = (name: string, value: boolean) => {
      const control = formRef.current?.elements.namedItem(name);
      if (control && "checked" in control) (control as unknown as HTMLInputElement).checked = value;
    };
    setValue("name", preset.name);
    setValue("startUrls", preset.url);
    setValue("connectorConfig", JSON.stringify(preset.connectorConfig, null, 2));
    setValue("defaultKind", preset.kind);
    setValue("defaultCategories", preset.categories.join(", "));
    setValue("minIntervalMinutes", String(preset.interval));
    setValue("attributionText", preset.attribution ?? "");
    setValue("automationAllowed", "unknown");
    setValue("schedule", "manual");
    setValue("termsUrl", "");
    setChecked("attributionRequired", !!preset.attributionRequired);
    setChecked("enabled", false);
    setChecked("tosChecked", false);
  }

  return (
    <Card className="mb-6">
      <h2 className="font-semibold">{initial ? "Edit source" : "Add source"}</h2>
      <form
        ref={formRef}
        noValidate
        className="mt-4 grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = validate(false);
          if (v) save.mutate(v);
        }}
      >
        <Field label="Name" name="name" defaultValue={initial?.name} error={err("name")} />
        <SelectField
          label="Opportunity source preset"
          defaultValue=""
          onChange={(e) => applyPreset(e.target.value)}
          hint="Presets remain manual and inactive until you review terms, test the connector, and enable it."
        >
          <option value="">Choose a preset…</option>
          {Object.entries(HUNTING_PRESETS).map(([key, preset]) => (
            <option value={key} key={key}>
              {preset.name}
            </option>
          ))}
        </SelectField>
        <Field
          label="Category"
          name="category"
          defaultValue={initial?.category ?? ""}
          hint="Label applied to gigs from this source"
        />
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium" htmlFor="startUrls">
            Links to scrape (one per line, https only)
          </label>
          <textarea
            id="startUrls"
            name="startUrls"
            rows={3}
            className={area}
            defaultValue={initial?.startUrls.join("\n")}
          />
          {err("startUrls") && <p className="mt-1 text-xs text-destructive">{err("startUrls")}</p>}
        </div>

        <SelectField
          label="Connector"
          value={connector}
          onChange={(e) => setConnector(e.target.value)}
          hint="Use a public feed or API where available. Email alerts and Quick Add do not read third-party accounts."
        >
          {[
            "html",
            "jsonld",
            "ical",
            "browser",
            "adapter",
            "feed",
            "api",
            "ocds",
            "email",
            "watch",
            "manual",
          ].map((id) => (
            <option value={id} key={id}>
              {id}
            </option>
          ))}
        </SelectField>
        <label className="block text-sm sm:col-span-2">
          Connector configuration (JSON)
          <textarea
            name="connectorConfig"
            rows={7}
            className={`${area} mt-1 font-mono text-xs`}
            defaultValue={JSON.stringify(initial?.connectorConfig ?? {}, null, 2)}
            aria-label="Connector configuration JSON"
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            Feed example: {`{"urls":["https://example.org/feed.xml"],"kind":"tender"}`}
          </span>
          {err("connectorConfig") && (
            <span className="mt-1 block text-xs text-destructive">{err("connectorConfig")}</span>
          )}
        </label>
        <SelectField
          label="Extraction method"
          value={strategy}
          onChange={(e) => setStrategy(e.target.value)}
          hint="jsonld = structured data, ical = calendar feed, selectors = CSS, browser = JavaScript pages, adapter = JSON feeds"
        >
          {SOURCE_STRATEGIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectField>
        {strategy === "jsonld" && (
          <Field
            label="Event link selector (optional)"
            name="linkSelector"
            defaultValue={jl?.linkSelector ?? ""}
            hint="For listing pages: CSS for links to event pages, e.g. a.event-card"
            error={err("config.linkSelector")}
          />
        )}
        {strategy === "selectors" || strategy === "browser" ? (
          <>
            <Field
              label="Item selector"
              name="itemSelector"
              defaultValue={sel?.itemSelector}
              error={err("config.itemSelector")}
              hint="One match per event card"
            />
            {strategy === "browser" && (
              <>
                <Field
                  label="Wait for selector (optional)"
                  name="waitFor"
                  defaultValue={
                    initial?.config.strategy === "browser" ? (initial.config.waitFor ?? "") : ""
                  }
                  hint="The page displays this selector after JavaScript runs"
                />
                <Field
                  label="Scroll down times"
                  name="scrolls"
                  type="number"
                  min={0}
                  max={10}
                  defaultValue={initial?.config.strategy === "browser" ? initial.config.scrolls : 0}
                />
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  Use only when events appear after JavaScript loads. Item and field selectors are
                  shared with the selectors method.
                </p>
              </>
            )}
            <Field
              label="Next page selector (optional)"
              name="nextSelector"
              defaultValue={sel?.nextSelector ?? ""}
              hint="e.g. a.next@href"
            />
            {fieldRow("title", "Title selector")}
            {fieldRow("date", "Date selector", "Prefer time@datetime")}
            {fieldRow("link", "Link selector", "e.g. a@href")}
            {fieldRow("venue", "Venue selector")}
            {fieldRow("description", "Description selector")}
            {fieldRow("organizer", "Organizer selector")}
            {fieldRow("price", "Price selector")}
            {fieldRow("contact", "Contact selector")}
          </>
        ) : null}
        {strategy === "adapter" && (
          <>
            <SelectField
              label="Adapter"
              name="adapter"
              defaultValue={adapterCfg?.adapter ?? SOURCE_ADAPTERS[0]}
            >
              {SOURCE_ADAPTERS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </SelectField>
            <label className="block text-sm sm:col-span-2">
              Adapter settings (JSON, text values only)
              <textarea
                name="adapterParams"
                rows={8}
                className={`${area} mt-1 font-mono text-xs`}
                defaultValue={JSON.stringify(adapterCfg?.params ?? {}, null, 2)}
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                json-api example:{" "}
                {`{"itemsPath":"data.events","title":"name","url":"link","date":"start","venue":"place.name"}`}
              </span>
              {err("config.params") && (
                <span className="mt-1 block text-xs text-destructive">{err("config.params")}</span>
              )}
            </label>
          </>
        )}

        <Field
          label="Include keywords"
          name="include"
          defaultValue={initial?.includeKeywords.join(", ")}
          hint="Comma separated. Empty = keep all. Add Nairobi for mixed-city sites."
        />
        <Field
          label="Exclude keywords"
          name="exclude"
          defaultValue={initial?.excludeKeywords.join(", ")}
          hint="Comma separated"
        />
        <SelectField
          label="Schedule (Nairobi time)"
          value={schedule}
          onChange={(e) => setSchedule(e.target.value)}
        >
          <option value="manual">Manual only</option>
          <option value="hourly">Hourly</option>
          <option value="daily">Daily 8:00 AM</option>
          <option value="weekly">Weekly Monday 8:00 AM</option>
          <option value="custom">Custom cron</option>
        </SelectField>
        {schedule === "custom" ? (
          <Field
            label="Cron"
            name="cron"
            defaultValue={initial?.schedule ?? ""}
            error={err("schedule")}
            hint="e.g. 0 8,17 * * 1-5 (min 15 min apart)"
          />
        ) : (
          <Field
            label="Max pages per run (optional)"
            name="maxPages"
            defaultValue={initial?.maxPages ?? ""}
          />
        )}

        <div className="space-y-2 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="enabled" defaultChecked={initial?.enabled ?? true} />{" "}
            Enabled
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="autoPublish"
              defaultChecked={initial?.autoPublish ?? false}
            />{" "}
            Auto-publish (skip review and make gigs claimable immediately)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="tosChecked" defaultChecked={!!initial?.tosCheckedAt} /> I
            checked this site’s terms and robots.txt allow this
          </label>
          {err("tosChecked") && <p className="text-xs text-destructive">{err("tosChecked")}</p>}
        </div>
        <Field
          label="Terms note (optional)"
          name="tosNote"
          defaultValue={initial?.tosNote ?? ""}
          hint="e.g. permission email, date checked"
        />
        <Field
          label="Terms URL"
          name="termsUrl"
          type="url"
          defaultValue={initial?.termsUrl ?? ""}
          hint="Link to the site's terms or API policy"
          error={err("termsUrl")}
        />
        <SelectField
          label="Automated reading permitted?"
          name="automationAllowed"
          defaultValue={initial?.automationAllowed ?? "unknown"}
          error={err("automationAllowed")}
        >
          <option value="unknown">Unknown — keep runs disabled</option>
          <option value="yes">Yes — terms permit automated reading</option>
          <option value="no">No — do not schedule or run</option>
        </SelectField>
        <div className="space-y-2 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="attributionRequired"
              defaultChecked={initial?.attributionRequired ?? false}
            />
            Attribution is required for leads from this source
          </label>
        </div>
        <Field
          label="Attribution text"
          name="attributionText"
          defaultValue={initial?.attributionText ?? ""}
          hint="Shown on each lead, e.g. Remotive"
          error={err("attributionText")}
        />
        <SelectField
          label="Default opportunity kind"
          name="defaultKind"
          defaultValue={initial?.defaultKind ?? "event"}
        >
          <option value="event">Event</option>
          <option value="tender">Tender</option>
          <option value="freelance">Freelance</option>
          <option value="job">Job</option>
          <option value="signal">Signal</option>
        </SelectField>
        <Field
          label="Default categories"
          name="defaultCategories"
          defaultValue={initial?.defaultCategories?.join(", ") ?? ""}
          hint="Comma separated service-line codes"
        />
        <Field
          label="Minimum interval (minutes)"
          name="minIntervalMinutes"
          type="number"
          min={1}
          defaultValue={initial?.minIntervalMinutes ?? 60}
        />
        <Field
          label="Maximum items per run"
          name="maxItemsPerRun"
          type="number"
          min={1}
          defaultValue={initial?.maxItemsPerRun ?? 200}
        />
        <Field
          label="Stale after (days)"
          name="staleAfterDays"
          type="number"
          min={1}
          defaultValue={initial?.staleAfterDays ?? 14}
        />
        <Field
          label="Source priority weight"
          name="priorityWeight"
          type="number"
          min={-10}
          max={15}
          defaultValue={initial?.priorityWeight ?? 0}
        />

        <div className="space-y-2 sm:col-span-2 empty:hidden">
          {(test.error || save.error) && (
            <Alert tone="error">{messageOf(test.error ?? save.error)}</Alert>
          )}
        </div>
        <div className="flex gap-3 sm:col-span-2">
          <Button
            type="button"
            variant="secondary"
            disabled={test.isPending}
            onClick={() => {
              const v = validate(true);
              if (v) test.mutate(v);
            }}
          >
            {test.isPending ? "Testing…" : "Test"}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
          <Button type="button" variant="secondary" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>

      {preview && (
        <div className="mt-6 border-t border-border pt-4 text-sm">
          <p className="font-medium">
            {preview.pages} page(s) read · {preview.acceptedTotal} gig(s) would be added ·{" "}
            {preview.rejectedTotal} rejected
            {preview.blocked && <span className="text-destructive"> · site blocked access</span>}
          </p>
          {preview.scored && preview.scored.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3">Opportunity</th>
                    <th className="py-2 pr-3">Kind</th>
                    <th className="py-2 pr-3">Score</th>
                    <th className="py-2">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.scored.map((item) => (
                    <tr
                      key={`${item.title}-${item.kind}-${item.score}-${item.reason}`}
                      className="border-b border-border/60"
                    >
                      <td className="py-2 pr-3 font-medium">{item.title}</td>
                      <td className="py-2 pr-3">{item.kind}</td>
                      <td className="py-2 pr-3">{item.score}</td>
                      <td className="py-2">
                        {item.accepted
                          ? `Accepted${item.categories.length ? ` · ${item.categories.join(", ")}` : ""}`
                          : (item.reason ?? "Rejected")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ul className="mt-2 divide-y divide-border">
            {preview.accepted.map((g) => (
              <li key={g.url + g.title} className="py-1.5">
                <span className="font-medium">{g.title}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {new Date(g.startsAt).toLocaleString("en-KE")}
                  {g.venue ? ` · ${g.venue}` : ""}
                </span>
              </li>
            ))}
          </ul>
          {preview.rejected.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-foreground/80">
                Rejected ({preview.rejectedTotal})
              </summary>
              <ul className="mt-1 text-xs text-muted-foreground">
                {preview.rejected.map((r) => (
                  <li key={r.title + r.reason}>
                    {r.title}: {r.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {preview.errors.length > 0 && (
            <ul className="mt-3 text-xs text-destructive">
              {preview.errors.map((e) => (
                <li key={e.url + e.message}>
                  {e.stage}: {e.message} ({e.url})
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
