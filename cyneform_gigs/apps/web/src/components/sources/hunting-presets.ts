export type HuntingPreset = {
  name: string;
  connector: "api" | "feed";
  url: string;
  connectorConfig: Record<string, unknown>;
  kind: "tender" | "freelance" | "job" | "signal";
  categories: string[];
  interval: number;
  attribution?: string;
  attributionRequired?: boolean;
};

export const HUNTING_PRESETS: Record<string, HuntingPreset> = {
  "S05-remotive-software": {
    name: "Remotive: software (S05)",
    connector: "api",
    url: "https://remotive.com/api/remote-jobs",
    connectorConfig: {
      collectContactEmail: false,
      request: {
        url: "https://remotive.com/api/remote-jobs",
        method: "GET",
        query: { category: "software-dev", limit: 100 },
      },
      response: {
        itemsPath: "jobs",
        map: {
          sourceItemId: "id",
          title: "title",
          url: "url",
          organization: "company_name",
          employmentType: "job_type",
          postedAt: "publication_date",
          description: "description",
          location: "candidate_required_location",
          "budget.text": "salary",
        },
      },
      paging: { type: "none", maxPages: 1 },
    },
    kind: "freelance",
    categories: ["software"],
    interval: 360,
    attribution: "Remotive",
    attributionRequired: true,
  },
  "S05-remotive-design": {
    name: "Remotive: design (S05)",
    connector: "api",
    url: "https://remotive.com/api/remote-jobs",
    connectorConfig: {
      collectContactEmail: false,
      request: {
        url: "https://remotive.com/api/remote-jobs",
        method: "GET",
        query: { category: "design", limit: 100 },
      },
      response: {
        itemsPath: "jobs",
        map: {
          sourceItemId: "id",
          title: "title",
          url: "url",
          organization: "company_name",
          employmentType: "job_type",
          postedAt: "publication_date",
          description: "description",
          location: "candidate_required_location",
          "budget.text": "salary",
        },
      },
      paging: { type: "none", maxPages: 1 },
    },
    kind: "freelance",
    categories: ["branding", "creative_media"],
    interval: 360,
    attribution: "Remotive",
    attributionRequired: true,
  },
  "S05-remotive-marketing": {
    name: "Remotive: marketing (S05)",
    connector: "api",
    url: "https://remotive.com/api/remote-jobs",
    connectorConfig: {
      collectContactEmail: false,
      request: {
        url: "https://remotive.com/api/remote-jobs",
        method: "GET",
        query: { category: "marketing", limit: 100 },
      },
      response: {
        itemsPath: "jobs",
        map: {
          sourceItemId: "id",
          title: "title",
          url: "url",
          organization: "company_name",
          employmentType: "job_type",
          postedAt: "publication_date",
          description: "description",
          location: "candidate_required_location",
          "budget.text": "salary",
        },
      },
      paging: { type: "none", maxPages: 1 },
    },
    kind: "freelance",
    categories: ["digital", "creative_media"],
    interval: 360,
    attribution: "Remotive",
    attributionRequired: true,
  },
  "S07-wwr-design": {
    name: "We Work Remotely: design (S07)",
    connector: "feed",
    url: "https://weworkremotely.com/categories/remote-design-jobs.rss",
    connectorConfig: {
      urls: ["https://weworkremotely.com/categories/remote-design-jobs.rss"],
      kind: "job",
    },
    kind: "job",
    categories: ["branding", "creative_media"],
    interval: 120,
    attribution: "We Work Remotely",
    attributionRequired: true,
  },
  "S07-wwr-programming": {
    name: "We Work Remotely: programming (S07)",
    connector: "feed",
    url: "https://weworkremotely.com/categories/remote-programming-jobs.rss",
    connectorConfig: {
      urls: ["https://weworkremotely.com/categories/remote-programming-jobs.rss"],
      kind: "job",
    },
    kind: "job",
    categories: ["software"],
    interval: 120,
    attribution: "We Work Remotely",
    attributionRequired: true,
  },
  "S07-wwr-marketing": {
    name: "We Work Remotely: marketing (S07)",
    connector: "feed",
    url: "https://weworkremotely.com/categories/remote-sales-and-marketing-jobs.rss",
    connectorConfig: {
      urls: ["https://weworkremotely.com/categories/remote-sales-and-marketing-jobs.rss"],
      kind: "job",
    },
    kind: "job",
    categories: ["digital"],
    interval: 120,
    attribution: "We Work Remotely",
    attributionRequired: true,
  },
  "S09-hn-freelance": {
    name: "Hacker News: freelancers (S09)",
    connector: "feed",
    url: "https://hnrss.org/whoishiring/freelance",
    connectorConfig: {
      urls: ["https://hnrss.org/whoishiring/freelance"],
      titleFilter: "seeking freelancer",
      kind: "freelance",
    },
    kind: "freelance",
    categories: ["software", "creative_media"],
    interval: 720,
    attribution: "Hacker News",
  },
};
