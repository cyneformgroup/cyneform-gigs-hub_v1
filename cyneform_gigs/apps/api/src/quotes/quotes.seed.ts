import { randomUUID } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";

type SeedLine = {
  title: string;
  kind: string;
  price: number;
  unit?: string;
  wht?: boolean;
  etims?: boolean;
  included?: boolean;
  pct?: number;
  note?: string;
};
const rev = (title: string, unit = "project"): SeedLine => ({
  title,
  kind: "revenue",
  price: 2_500_000,
  unit,
});
const cost = (title: string, kind: string, unit = "project", wht = false): SeedLine => ({
  title,
  kind,
  price: kind === "developer_fee" ? 20_000_000 : kind === "external_crew" ? 250_000 : 150_000,
  unit,
  wht,
  etims: true,
});
const bdp: SeedLine = {
  title: "BDP commission",
  kind: "bdp_commission",
  price: 0,
  pct: 0,
  included: false,
  note: "Include when a BDP brought this client",
};

const presets: { category: string; name: string; description: string; lines: SeedLine[] }[] = [
  {
    category: "development",
    name: "Development: Business website",
    description:
      "Typical business website scope. All prices are editable placeholders. Developer is an independent contractor, not a point-holding partner.",
    lines: [
      rev("Discovery & requirements"),
      rev("UI/UX design"),
      rev("Frontend build"),
      rev("Backend/CMS build"),
      rev("Content upload & SEO setup"),
      rev("Testing & launch"),
      rev("Training & handover"),
      cost("Developer fee", "developer_fee", "project", true),
      cost("Domain (annual)", "hard_cost", "year"),
      cost("Hosting/VPS (annual)", "hard_cost", "year"),
      cost("SSL", "hard_cost", "year"),
      cost("Business email (annual)", "hard_cost", "year"),
      cost("Third-party plugins/licences", "hard_cost"),
      cost("Payment/SMS API setup", "hard_cost"),
      bdp,
    ],
  },
  {
    category: "development",
    name: "Development: Web/mobile app",
    description: "Typical custom app scope with placeholder prices.",
    lines: [
      rev("Discovery & architecture"),
      rev("UI/UX"),
      rev("Frontend"),
      rev("Backend/API"),
      rev("Admin dashboard"),
      rev("QA & UAT"),
      rev("Deployment & handover"),
      rev("Monthly maintenance", "month"),
      cost("Developer fee", "developer_fee", "project", true),
      cost("Cloud/hosting", "hard_cost", "month"),
      cost("Domain", "hard_cost", "year"),
      cost("Third-party APIs", "hard_cost"),
      cost("App store fees", "hard_cost"),
      cost("Licences", "hard_cost"),
      bdp,
    ],
  },
  {
    category: "corporate_marketing",
    name: "Corporate Marketing",
    description:
      "Marketing strategy and campaign delivery. 3PIKMEDIA is compensated through its profit share, not a preset fee.",
    lines: [
      rev("Marketing strategy & plan"),
      rev("Campaign creative concepts"),
      rev("Collateral design (brochures, banners, profiles)"),
      rev("Print supervision"),
      rev("Campaign management fee"),
      cost("Freelance copywriter", "external_crew", "project", true),
      cost("Freelance designer", "external_crew", "project", true),
      cost("Printing", "hard_cost", "project"),
      cost("Branded items", "hard_cost", "project"),
      cost("Transport & logistics", "hard_cost", "project"),
      cost("Venue/activation costs", "hard_cost", "project"),
      bdp,
    ],
  },
  {
    category: "digital_marketing",
    name: "Digital Marketing",
    description: "Digital strategy and recurring campaign services.",
    lines: [
      rev("Strategy & audit"),
      rev("Social media management", "month"),
      rev("Content creation", "month"),
      rev("Paid ads management fee", "month"),
      rev("SEO", "month"),
      rev("Email marketing", "month"),
      rev("Monthly reporting", "month"),
      cost("Freelance content creator", "external_crew", "month", true),
      cost("Community manager", "external_crew", "month", true),
      cost("Tools & scheduling subscriptions", "hard_cost", "month"),
      cost("Stock assets/licences", "hard_cost", "project"),
      {
        ...cost("Ad spend pass-through", "hard_cost"),
        note: "Add matching client revenue line; pass-through spend is not income.",
      },
      bdp,
    ],
  },
  {
    category: "photo_video",
    name: "Photography & Videography",
    description: "Production and post-production coverage.",
    lines: [
      rev("Pre-production & planning"),
      rev("Photography shoot", "day"),
      rev("Videography shoot", "day"),
      rev("Drone coverage", "day"),
      rev("Editing & post-production"),
      rev("Colour & audio finishing"),
      rev("Motion graphics"),
      rev("Final delivery & licensing"),
      cost("Second shooter/assistants", "external_crew", "day", true),
      cost("Equipment hire", "hard_cost", "day"),
      cost("Transport & logistics", "hard_cost", "project"),
      cost("Location & permits", "hard_cost", "project"),
      cost("Talent/models", "external_crew", "project", true),
      cost("Music & stock licences", "hard_cost", "project"),
      cost("Storage drives & backup", "hard_cost", "project"),
      cost("Meals & accommodation", "hard_cost", "project"),
      bdp,
    ],
  },
  {
    category: "branding_design",
    name: "Branding & Design",
    description: "Brand development and design deliverables.",
    lines: [
      rev("Brand discovery workshop"),
      rev("Logo design"),
      rev("Brand identity system"),
      rev("Brand guidelines document"),
      rev("Collateral & stationery"),
      rev("Packaging design"),
      cost("Freelance illustrator", "external_crew", "project", true),
      cost("Font & asset licences", "hard_cost", "project"),
      cost("Proofs & printing", "hard_cost", "project"),
      bdp,
    ],
  },
  {
    category: "events_coverage",
    name: "Events & Live Coverage",
    description: "Event production and post-event delivery.",
    lines: [
      rev("Event photography", "day"),
      rev("Event videography", "day"),
      rev("Livestreaming", "day"),
      rev("Same-day highlights", "day"),
      rev("Post-event edit & delivery"),
      cost("Crew", "external_crew", "day", true),
      cost("Livestream platform & encoders", "hard_cost", "day"),
      cost("Equipment hire", "hard_cost", "day"),
      cost("Transport & logistics", "hard_cost", "project"),
      cost("Accommodation & meals", "hard_cost", "project"),
      bdp,
    ],
  },
];

const categories = [
  ["corporate_marketing", "Corporate Marketing"],
  ["digital_marketing", "Digital Marketing"],
  ["development", "Software & Web Development"],
  ["photo_video", "Photography & Videography"],
  ["branding_design", "Branding & Design"],
  ["events_coverage", "Events & Live Coverage"],
] as const;

export async function seedQuotes(connection: PoolConnection): Promise<void> {
  const categoryIds = new Map<string, string>();
  for (const [code, name] of categories) {
    const [found] = await connection.execute(
      "SELECT id FROM quote_categories WHERE code=? LIMIT 1",
      [code],
    );
    let id = (found as { id: string }[])[0]?.id;
    if (!id) {
      id = randomUUID();
      await connection.execute(
        "INSERT INTO quote_categories (id,code,name,description,sort,active) VALUES (?,?,?,NULL,?,true)",
        [id, code, name, categoryIds.size + 1],
      );
    }
    categoryIds.set(code, id);
  }
  const sharedNames = new Set([
    "Domain (annual)",
    "Domain",
    "Hosting/VPS (annual)",
    "Cloud/hosting",
    "Transport & logistics",
    "Equipment hire",
  ]);
  for (const preset of presets) {
    const categoryId = categoryIds.get(preset.category);
    if (!categoryId) throw new Error(`Missing seeded quote category ${preset.category}`);
    const [foundPreset] = await connection.execute(
      "SELECT id FROM quote_presets WHERE category_id=? AND name=? LIMIT 1",
      [categoryId, preset.name],
    );
    let presetId = (foundPreset as { id: string }[])[0]?.id;
    if (!presetId) {
      presetId = randomUUID();
      await connection.execute(
        "INSERT INTO quote_presets (id,category_id,name,description,active,sort) VALUES (?,?,?,?,true,?)",
        [
          presetId,
          categoryId,
          preset.name,
          preset.description,
          presets
            .filter((p) => p.category === preset.category)
            .findIndex((p) => p.name === preset.name) + 1,
        ],
      );
    }
    if (!presetId) throw new Error(`Could not create quote preset ${preset.name}`);
    for (const [index, line] of preset.lines.entries()) {
      const [existingLine] = await connection.execute(
        "SELECT id FROM quote_preset_lines WHERE preset_id=? AND sort=? LIMIT 1",
        [presetId, index + 1],
      );
      if ((existingLine as { id: string }[]).length > 0) continue;
      const code = `${preset.category}_${line.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "")}`.slice(0, 80);
      const [catalogFound] = await connection.execute(
        "SELECT id FROM quote_catalog_items WHERE code=? LIMIT 1",
        [code],
      );
      let catalogId = (catalogFound as { id: string }[])[0]?.id;
      if (!catalogId) {
        catalogId = randomUUID();
        await connection.execute(
          "INSERT INTO quote_catalog_items (id,code,category_id,title,description,kind,default_qty_x1000,unit,default_unit_amount_minor,default_pct_of_gross_bp,wht_applies,etims_required,is_placeholder,active,sort) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,true,true,?)",
          [
            catalogId,
            code,
            sharedNames.has(line.title) ? null : categoryId,
            line.title,
            line.note ?? null,
            line.kind,
            1000,
            line.unit ?? "unit",
            line.price,
            line.pct ?? null,
            line.wht ?? false,
            line.etims ?? false,
            index + 1,
          ],
        );
      }
      await connection.execute(
        "INSERT INTO quote_preset_lines (id,preset_id,sort,catalog_item_id,title,description,kind,qty_x1000,unit,unit_amount_minor,pct_of_gross_bp,wht_applies,etims_required,included_by_default,is_placeholder) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,true)",
        [
          randomUUID(),
          presetId,
          index + 1,
          catalogId,
          line.title,
          line.note ?? null,
          line.kind,
          1000,
          line.unit ?? "unit",
          line.price,
          line.pct ?? null,
          line.wht ?? false,
          line.etims ?? false,
          line.included ?? true,
        ],
      );
    }
  }
}
