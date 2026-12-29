# CyneForm system context for Claude

Use this document as a repository-grounded orientation before changing the system. Treat the source code and migrations as authoritative when older documentation disagrees. Do not assume production state from local files.

## Product and current state

CyneForm is an internal business operations platform for managing staff, business development activity, event and other opportunity leads, CRM follow-up, compensation, training, rewards, and reporting. It also includes a configurable public-source harvesting pipeline. This is substantially larger than the original starter app described in the root README and `PROJECT_STRUCTURE.md`; those documents are stale in places.

The repository contains a multi-app monorepo. The API, web UI, worker, database schema, shared validators/types, and scraper packages are implemented. The code does not prove that all features are configured or running in production. The most recent detailed implementation report is `cyneform_gigs/docs/PHASE_13_REPORT.md` (dated 13 December 2026). That report says Phase 13 is partial and explicitly says no production database was accessed or migrated.

## Architecture

- Runtime/workspaces: Bun, TypeScript, shared workspaces under `cyneform_gigs/apps/*` and `cyneform_gigs/packages/*`.
- Web: React 19 + Vite, React Router, TanStack Query, Tailwind CSS, shared API client and Socket.IO support. Page components are in `cyneform_gigs/apps/web/src/pages`.
- API: NestJS, global `/api/v1` prefix, Zod request validation, Helmet, cookie parsing, CORS, throttling, shared error filter, Sentry instrumentation. API modules are registered in `cyneform_gigs/apps/api/src/app.module.ts`.
- Worker: BullMQ workers for mail, cron and scrape queues, plus schedule registration and source reconciliation. Worker entrypoint: `cyneform_gigs/apps/worker/src/index.ts`.
- Persistence: MariaDB/MySQL with Drizzle ORM. Schema is composed from `cyneform_gigs/packages/db/src/schema.ts`; ordered SQL migrations are in `cyneform_gigs/packages/db/drizzle`.
- Queue/realtime: Redis + BullMQ; Socket.IO is used for live app events/progress.
- Shared contracts: `packages/validators` contains Zod schemas; `packages/types` exports corresponding types. Prefer these instead of duplicating API shapes.
- Local infrastructure: `cyneform_gigs/docker-compose.yml` provides MariaDB and Redis. `docker-compose.prod.yml` includes DB, Redis, API, worker and web. Nginx config and backup/restore scripts are present.

## Implemented product areas

The API and UI include these areas (individual screens/endpoints should still be checked before assuming every path is complete):

- Authentication and access control: login/password lifecycle, OTP and session-related controls, roles/permissions and guarded API routes.
- People operations: users, profiles, account lifecycle, leave requests/review and privacy/data requests.
- Gigs and CRM: source-derived/manual opportunities flow into the gigs area; users claim leads and record outreach, which creates CRM activity. CRM supports follow-up and deal-oriented workflows.
- Sources and harvesting: source configuration, test/preview, schedules, run accounting and health/progress.
- Points and rewards: points ledger, configurable/versioned rules, manual awards/adjustments and verification; bonus/equity areas exist.
- Compensation, training, calendar, reports/dashboard, settings, notifications, audit logging and Cal.com integration are represented in API and UI modules.

The page inventory is visible in `cyneform_gigs/apps/web/src/pages`. Backend feature code is under the similarly named API directories. Use those files to establish current endpoint behavior rather than relying on broad feature labels above.

## Feature workflows and business logic

These are the main cross-layer paths. They summarize the current code shape; consult the linked controller/service for exact validation and permission names.

### Login and session authentication

1. The web `AuthProvider` tries to refresh an existing session on startup. `RequireAuth` gates protected routes; `can(permission)` checks the permission list returned for the session user.
2. Login submits business email and password to `/api/v1/auth/login`. The API finds the account through a blind email index, performs password verification (including fake verification for unknown users), records attempts, enforces lockout and refuses non-active accounts.
3. A correct password does not create a session immediately. The API issues a short-lived one-time code challenge; the user submits the code to `/auth/verify-otp`.
4. Successful OTP verification consumes the challenge, creates a session, returns a short-lived access token and sets/rotates the refresh token through the session flow. Session limits, expiry, token reuse detection, logout/revocation, audit events and account status checks are handled server side.
5. The browser keeps the access token in app state and uses the API client for refresh/session loss handling. Password reset and initial set-password are separate flows with expiring one-time links.

Trace: `apps/web/src/lib/auth.tsx`, `lib/api.ts`, `pages/Login.tsx`, `pages/ForgotPassword.tsx`, `pages/SetPassword.tsx`; `apps/api/src/auth/*`, `access/*`, `users/*`, and `common/crypto.ts`.

### Authorization, users and lifecycle

API controllers use the access guard/permission metadata so role/permission checks happen on the server; UI permission checks are for navigation and affordances, not the security boundary. User management covers profiles/status and account administration. Automation/lifecycle services support account actions and privacy request handling. Leave has employee request and manager review paths, and account/points behavior can depend on active, frozen, on-leave or deactivated status.

Trace: `apps/api/src/access`, `users`, `automation`, `leave`; web `Users.tsx`, `UserDetail.tsx`, `Profile.tsx`, `Leave.tsx`, `DataRequests.tsx`, `Privacy.tsx`.

### Source administration and harvesting

1. A manager creates/edits a source in Sources, sets source URL/configuration, strategy/connector, filters, scheduling and auto-publish/review behavior. Newer source controls record terms checks and `automation_allowed`; activation is intentionally an operator decision.
2. The API validates and stores source state. A test/preview path can run without normal publication. Schedule sync registers/removes BullMQ schedules from persisted source settings.
3. Worker scrape jobs load source config and invoke the matching scraper/connector. Requests pass through compliance/access gates; denial or degraded conditions are recorded, not bypassed.
4. The pipeline parses records, normalizes fields/dates/budget/contact data as applicable, applies eligibility and include/exclude terms, deduplicates, scores and records source/run attribution and counters. Accepted items either publish or remain pending review according to source policy.
5. Run progress and completion are persisted and sent through realtime events; the Sources UI shows source health, recent runs and live progress. Optional email ingestion uses operator-configured IMAP and processed-folder settings.

Trace: `apps/web/src/pages/Sources.tsx`, `components/sources/SourceForm.tsx`, `components/LiveRuns.tsx`; `apps/api/src/sources`; worker `jobs/scrape.ts`, `jobs/sync-sources.ts`, `jobs/opportunity-run.ts`, `jobs/ingest-email.ts`, `hunting.ts`; scraper `run.ts`, `crawl.ts`, `hunt-http.ts`, `compliance.ts`, `connectors/*`, `pipeline/*`.

### Gigs, claims, outreach and CRM

1. The Gigs page queries available leads/opportunities using status/search/filter parameters. Review-capable users can approve/reject pending records; authorized users can quick-add a lead. Harvested and manually entered records share the downstream lead/CRM workflow, though newer opportunity records and legacy leads coexist in persistence.
2. On claim, the API locks the lead row in a transaction, handles expired claims, ensures the lead is still claimable and not started, checks the user's active-claim limit, then writes claim ownership/expiry. It audits and notifies the result. Claim races are serialized by the row lock.
3. The holder records outreach before claim expiry. In one DB transaction the service updates lead status/channels/notes, removes the claim, and creates the CRM entry. It then schedules follow-ups, audits and notifies. A manager with assignment permission may release another user's claim; expired claims are swept by worker schedules.
4. CRM staff fill out the created entry, record contact/follow-up/evidence and progress deal status. Deal close and related compensation/reward/report effects are handled by their respective services where configured.

Trace: web `pages/Gigs.tsx`, `components/ClaimBlock.tsx`, `components/OutreachModal.tsx`, `components/QuickAddDialog.tsx`, `pages/CrmList.tsx`, `pages/CrmEntry.tsx`; API `gigs/*`, `crm/*`, `points/*`, `rewards/*`.

### Points and incentives

Points use a ledger and configurable rule catalogue. Admins can version rule sets (with reason), restore a prior snapshot as another version, manually award/adjust, and verify pending entries. A user's points screen shows own balance/history; admin screens expose broader ledger and pending verification. The documented Phase 6 behavior has workflow rules enabled by default and layered rules disabled; automatic triggers are limited, so many catalogue rules remain manual. Historical ledger values are not recalculated on rule edits. Check `docs/phase-6-points.md` for the exact recorded policy and open questions.

Trace: web `MyPoints.tsx`, `PointsAdmin.tsx`, `PointsRules.tsx`; API `points/*`; DB `points/schema`.

### Leave, training, calendar and compensation

- Leave: staff submit a request; authorized reviewers act on it; account status/expiry-related logic can pause during leave. See API `leave/*` and web `Leave.tsx` plus `components/leave/*`.
- Training: admin-managed material and staff viewing/progress are represented by training APIs/UI, with video first-play support in migration 0012. Check `training.service.ts` and `Training.tsx` for exact completion criteria.
- Calendar: API and UI manage calendar entries and integration points. Calendar tests exist. Do not assume training/calendar points triggers are complete; the Phase 6/13 docs call out incomplete trigger work.
- Compensation: admin-configured compensation and staff-facing views are implemented with service-level calculations and tests. Read `compensation.service.ts` for formulas and effective-date rules before changing calculations.
- Bonus/equity: admin service/controller/UI paths exist; verify their eligibility and payout lifecycle in service code before describing them as automatic.

### Reports, notifications, realtime and operations

Dashboard/weekly/admin reports gather operational and sales metrics and can render PDFs. Notifications are persisted and presented in the notification bell. Realtime uses authenticated Socket.IO tickets/gateway plus worker event consumers/subscribers to forward job/lead events. Audit writes are centralized. Sentry hooks are present in API, worker and web. Health endpoints support service readiness; production compose probes `/api/v1/health/ready`.

Trace: `apps/api/src/reports`, `notifications`, `realtime`, `audit`, `health`; web `Dashboard.tsx`, `WeeklyReport.tsx`, `ReportsAdmin.tsx`, `NotificationBell.tsx`; worker `events.ts`, `notify.ts`, `progress.ts`.

## Repository map

This is a source-oriented map of the repository. It lists all application source files and the principal project/configuration/docs/assets. Dependency installs, generated output (`dist`, Vite build), local storage, database contents and other ignored runtime files are omitted because they are environment-specific. For a fresh exact file inventory, run `rg --files` from the repository root.

```text
.
├── README.md                         # stale starter overview
├── PROJECT_STRUCTURE.md              # older starter structure; stale
├── documentation/
│   ├── claude-system-context.md      # this handoff
│   ├── erp.md
│   ├── gigs-hunting-current-state.md # pre-Phase-13 hunting review
│   └── phases/phase1.md
└── cyneform_gigs/
    ├── package.json                  # Bun workspaces and root scripts
    ├── bun.lock
    ├── .env.example
    ├── biome.json
    ├── docker-compose.yml
    ├── docker-compose.prod.yml
    ├── Dockerfile.api
    ├── Dockerfile.web
    ├── Dockerfile.worker
    ├── nginx.conf
    ├── scripts/{backup.sh,restore.sh}
    ├── docs/{PHASE_13_REPORT.md,production-environment.md,phase-6-points.md}
    ├── apps/
    │   ├── api/
    │   │   ├── package.json
    │   │   └── src/
    │   │       ├── main.ts,app.module.ts,instrument.ts
    │   │       ├── access/{access.guard.ts,access.module.ts,access.service.ts,auth-user.ts,jwt.ts}
    │   │       ├── auth/{auth.controller.ts,auth.dto.ts,auth.module.ts,auth.service.ts,password.ts}
    │   │       ├── automation/{accounts.service.ts,automation.controller.ts,automation.dto.ts,automation.module.ts,lifecycle.service.ts,ops.service.ts,privacy.service.ts}
    │   │       ├── audit/{audit.module.ts,audit.service.ts}
    │   │       ├── calendar/{calendar.controller.ts,calendar.dto.ts,calendar.module.ts,calendar.service.ts,calendar.spec.ts}
    │   │       ├── common/{client-info.ts,crypto.ts,errors.ts,sentry.ts}
    │   │       ├── compensation/{compensation.controller.ts,compensation.dto.ts,compensation.module.ts,compensation.service.ts,compensation.spec.ts}
    │   │       ├── config/env.ts
    │   │       ├── crm/{calcom.controller.ts,calcom.service.ts,crm.controller.ts,crm.dto.ts,crm.module.ts,crm.service.ts,dates.ts,evidence.service.ts}
    │   │       ├── database/{database.module.ts,seed-demo.ts,seed.ts}
    │   │       ├── gigs/{claims.controller.ts,claims.service.ts,events.consumer.ts,gig-notifier.service.ts,gigs.controller.ts,gigs.dto.ts,gigs.module.ts,gigs.service.ts}
    │   │       ├── health/health.controller.ts
    │   │       ├── leave/{leave.controller.ts,leave.dto.ts,leave.module.ts,leave.service.ts}
    │   │       ├── mail/{mail.module.ts,mail.service.ts,templates.ts}
    │   │       ├── notifications/{notifications.controller.ts,notifications.dto.ts,notifications.module.ts,notifications.service.ts}
    │   │       ├── points/{points.controller.ts,points.dto.ts,points.module.ts,points.seed.ts,points.service.ts,rules.controller.ts,rules.service.ts}
    │   │       ├── realtime/{harvest.subscriber.ts,realtime.controller.ts,realtime.gateway.ts,realtime.module.ts,ticket.service.ts}
    │   │       ├── reports/{dashboard.service.ts,pdf.ts,reports.controller.ts,reports.dto.ts,reports.module.ts,reports.service.ts}
    │   │       ├── rewards/{bonus.service.ts,equity.service.ts,rewards.controller.ts,rewards.dto.ts,rewards.module.ts,rewards.spec.ts}
    │   │       ├── settings/{settings.controller.ts,settings.dto.ts,settings.module.ts,settings.service.ts}
    │   │       ├── sources/{sources.controller.ts,sources.dto.ts,sources.module.ts,sources.service.ts}
    │   │       ├── training/{training.controller.ts,training.dto.ts,training.module.ts,training.service.ts,training.spec.ts}
    │   │       └── users/{me.controller.ts,users.controller.ts,users.dto.ts,users.module.ts,users.modules.ts,users.service.ts}
    │   ├── web/
    │   │   ├── package.json, index.html, vite.config.ts
    │   │   └── src/
    │   │       ├── App.tsx,main.tsx,index.css,vite-env.d.ts
    │   │       ├── pages/             # Login, Dashboard, Gigs, Sources, CRM, Users,
    │   │       │                    # Leave, Training, Calendar, Compensation,
    │   │       │                    # Points, Rewards, Reports, Settings and privacy pages
    │   │       ├── components/        # shared layout/forms/modals/tables/live states
    │   │       │   ├── kit/           # reusable Radix/shadcn-style UI primitives
    │   │       │   ├── leave/
    │   │       │   ├── sources/
    │   │       │   └── users/
    │   │       ├── hooks/use-mobile.ts
    │   │       └── lib/{api.ts,auth.tsx,form.ts,realtime.ts,theme.tsx,useLive.ts,utils.ts}
    │   └── worker/
    │       ├── package.json
    │       └── src/{cron.ts,env.ts,events.ts,hunting.ts,index.ts,instrument.ts,mail.ts,notify.ts,progress.ts,sentry.ts}
    │           └── jobs/{daily.ts,index.ts,ingest-email.ts,opportunity-run.ts,scrape.ts,session-cleanup.ts,sync-sources.ts}
    ├── packages/
    │   ├── db/                        # Drizzle client, schema and migrations
    │   │   ├── drizzle.config.ts
    │   │   ├── drizzle/0000..0015_*.sql + meta snapshots/journal
    │   │   └── src/{schema.ts,client.ts,columns.ts,env/,settings/,auth/,automation/,calendar/,compensation/,crm/,leads/,notifications/,people/,platform/,points/,reports/,rewards/,training/,users/}
    │   ├── queue/src/index.ts         # queue names, job payloads, Redis helpers
    │   ├── scraper/src/               # fetch, extraction, connectors, compliance, pipeline
    │   │   ├── adapters/{index.ts,json-api.ts,types.ts}
    │   │   ├── connectors/{api.ts,connectors.test.ts,email.ts,feed.ts,ocds.ts,types.ts,watch.ts}
    │   │   ├── pipeline/{index.ts,index.test.ts,terms.ts}
    │   │   └── {browser.ts,compliance.ts,crawl.ts,extract.ts,guard.ts,http.ts,hunt-http.ts,normalize.ts,run.ts,types.ts}
    │   │   └── test/fixtures/email/upwork-alert.synthetic.html
    │   ├── types/src/                 # shared contract types by feature
    │   └── validators/src/            # shared Zod schemas by feature
    └── ui-review/                     # review screenshots and capture script
```

### Web page inventory

The tree groups some UI folders to stay readable. Current page files under `apps/web/src/pages`:

```text
BonusAdmin.tsx        Calendar.tsx           Compensation.tsx
CompensationAdmin.tsx CrmEntry.tsx           CrmList.tsx
Dashboard.tsx         DataRequests.tsx       EquityAdmin.tsx
ForgotPassword.tsx    Gigs.tsx               Leave.tsx
Login.tsx             MyPoints.tsx           PointsAdmin.tsx
PointsRules.tsx       Privacy.tsx            Profile.tsx
ReportsAdmin.tsx      SetPassword.tsx        Settings.tsx
Sources.tsx           Training.tsx           UserDetail.tsx
Users.tsx             WeeklyReport.tsx
```

Core shared components include `Layout`, `RequireAuth`, `NotificationBell`, `ClaimBlock`, `OutreachModal`, `QuickAddDialog`, `LiveRuns`, `TrainingViewer`, `MyRewards`, `DataTable`, `FilterBar`, `CloseDealModal` and `DealBreakdown`. `components/kit` contains the UI primitives; `components/leave`, `components/sources`, and `components/users` hold feature-specific pieces.

## End-to-end opportunity and gig flow

1. An authorized manager configures a source, extraction strategy/connector, filters and schedule. Source terms/robots acknowledgement and automation permission are part of the newer flow. Presets are not automatically active just because they exist in code.
2. The worker reconciles source schedules and runs scrape jobs. Source fetches use a central HTTP gateway with contact identity, host throttling, robots checks, conditional requests and bounded fetch behavior. A configured IMAP mailbox can feed email alerts.
3. Connector output is normalized, checked for eligibility, filtered/scored, deduplicated and attributed. A source can publish automatically or send records for review.
4. Eligible records appear in the gigs/opportunities UI; reviewers can approve/reject where applicable. Staff can claim a lead, capture outreach, and continue follow-up in CRM. Realtime events notify the UI of progress/new opportunities.

Legacy event harvesting strategies remain: Schema.org JSON-LD, iCalendar, configured CSS/browser extraction and generic JSON mapping. Newer connectors include RSS/Atom/RDF, generic JSON, OCDS, static watch pages and email. This is not a platform-account integration: there is no general authenticated Upwork/Fiverr/GigSalad proposal or inbox integration. Source-specific terms/access must be checked before activation.

### Phase 13 verified boundary

`cyneform_gigs/docs/PHASE_13_REPORT.md` records that migration `0015_phase13_opportunities.sql` was applied only to a disposable database copy, not the original local DB or production. It describes direct worker-writer persistence checks on that copy: Remotive (5 stored after a larger sample), We Work Remotely (18 stored), and a successful zero-yield Jobicy run. Those checks did not exercise the authenticated API-to-BullMQ-to-worker-to-UI path, Socket.IO delivery, claims/CRM regression, or production. They are not full end-to-end acceptance.

The same report lists missing/unfinished work: stale checks and rescore schedules, complete dedup/update behavior, full taxonomy and service-term administration, broader source preset/setup coverage, opportunity detail and several search/metrics/timeline UI paths, connector edge-case tests, and API/queue/browser acceptance plus claims/CRM regression. Consult the report before claiming Phase 13 complete.

The report says a disposable database `cyneform_hunt_test_20261213` was created and contains 23 test opportunities, but verify whether that local database still exists before relying on it. The original local database was reported as not migrated and holding six pre-existing leads at the time of that report. No current database was inspected for this handoff.

## Local development

Work from `cyneform_gigs/`. Copy `.env.example` to `.env`, replace all secrets with locally generated values, then install/start services and apps using the package scripts. A typical local sequence is:

```sh
bun install
cp .env.example .env
docker compose up -d
bun run db:migrate
bun run db:seed
bun run dev
```

Check the package scripts and migration/seed behavior before running commands against any non-disposable database. `bun run dev` starts app workspaces; `bun run dev:worker` is also available to run the worker separately. Web and API package scripts are under `apps/web/package.json` and `apps/api/package.json`. Optional SMTP, IMAP, Sentry and Cal.com integrations require explicit environment configuration. Do not copy `.env.example` secrets into production; production guidance is in `cyneform_gigs/docs/production-environment.md`.

## Data and configuration notes

- Migrations are under `cyneform_gigs/packages/db/drizzle`; use the existing journal order and do not renumber history.
- The original lead schema and newer opportunity model coexist. Migration 0015 preserves legacy columns and adds opportunity/source-related fields and tables. Check both legacy and new call paths when editing gig persistence.
- Settings and source rows are runtime database state. A preset in code does not mean that a source is configured, approved, enabled or scheduled in a deployed environment.
- Do not infer actual users, enabled sources, balances, mail delivery, source yields, or production migration status from seed files or screenshots.
- `cyneform_gigs/.env.example` has values intended as development placeholders. Treat them as non-production and replace secrets; do not repeat secret values in responses or documentation.

## Good starting points for future work

- API module map: `cyneform_gigs/apps/api/src/app.module.ts`
- DB schema export: `cyneform_gigs/packages/db/src/schema.ts`
- Worker startup/schedules: `cyneform_gigs/apps/worker/src/index.ts` and `src/cron.ts`
- Source setup: `apps/api/src/sources`, `apps/web/src/pages/Sources.tsx`, `apps/web/src/components/sources`
- Opportunity/gig path: `apps/api/src/gigs`, `apps/api/src/realtime`, `apps/worker/src/jobs`, `packages/scraper/src`
- Detailed Phase 13 status and gaps: `cyneform_gigs/docs/PHASE_13_REPORT.md`
- Earlier harvesting overview: `documentation/gigs-hunting-current-state.md` (use alongside Phase 13 report; it predates the newer opportunity rebuild)
- Deployment and backups: `cyneform_gigs/docker-compose.prod.yml`, `cyneform_gigs/docs/production-environment.md`, and `cyneform_gigs/scripts`

## Instructions for Claude when continuing work

First inspect the relevant source, validators/types, DB schema and migration history, then check related UI and worker paths. Keep shared API validation and types in sync. For schema changes, add a forward migration and account for both legacy leads and new opportunities. Preserve audit/access-control patterns and source compliance gates. State what was actually inspected or verified; distinguish code presence, local checks, disposable DB tests and production behavior. Do not claim end-to-end completion based only on unit tests or direct connector calls.
