# Phase 13: Hunting rebuild implementation report

**Prepared:** 13 December 2026 (Africa/Nairobi)  
**Status:** Partial implementation; core opportunity pipeline and several intake paths are present, with live persistence verified for two sources and a zero-yield run verified for a third in an isolated database copy. The full Phase 13 acceptance scope is not complete.  
**Review scope:** Repository changes, local automated checks, and limited live tests for Remotive, We Work Remotely, and Jobicy. No production database was accessed.

## Implemented

- Added an opportunity model alongside the existing `leads` workflow: opportunity kind, description/organization, posting/deadline/event dates, budget, location/eligibility/remote fields, apply URL, contact email, reference, categories, score/reasons, priority, attribution, source item ID, first/last seen, closed/stale state. Added source connector/configuration metadata and `source_item_state`, `lead_events`, `service_terms`, and `lead_source_links` tables.
- Added migration [`0015_phase13_opportunities.sql`](../packages/db/drizzle/0015_phase13_opportunities.sql), using the next free migration number in this repository. It backfills existing leads as events and adds a fixed Manual source row. It was applied only to the disposable database copy described below; the original local database was not migrated.
- Added shared normalization, eligibility, budget parsing, rule scoring, priority and exact-fingerprint helpers in [`packages/scraper/src/pipeline`](../packages/scraper/src/pipeline). Existing event/source strategies remain in place.
- Added RSS/Atom/RDF feed parsing, generic JSON mapping, OCDS JSON/JSONL.GZ mapping, static watch parsing, and email alert parsing. The email worker polls an operator-owned IMAP mailbox every ten minutes when configured. It marks matched messages seen and moves them to the configured processed folder.
- Added a central hunt HTTP gateway with required contact identity for source fetches, per-host throttling, robots checks, conditional headers, request/body bounds, and non-retrying denial handling. Added source host deny-list checks and terms/schedule gates.
- Routed feed/API/OCDS/watch and email records through the opportunity normalizer/scorer and run accounting. Added a dry-run source test endpoint, terms acknowledgement endpoint, opportunity query filters, Quick Add, and realtime `opportunity.created` notifications. Existing claim/outreach paths were preserved and the Gigs page now surfaces opportunity kind, score, deadlines, eligibility, attribution and filters.
- Added initial Remotive, We Work Remotely, and Hacker News preset definitions. Remotive sources can disable contact extraction as required by its API terms. Presets start with unknown automation permission and manual scheduling; they are not activated by this implementation.
- Added synthetic unit tests for core normalization/scoring and feed/API/email parsing.

## Database naming and migration mapping

The repository's current schema uses `starts_at` for the legacy event date, `tos_checked_at` / `tos_checked_by` for terms acknowledgement, and a JSON `config` plus legacy `strategy` for sources. Migration 0015 preserves those columns for old behavior, adds `event_start_at`, and adds `connector_config` while retaining `config` for the legacy strategies. The new runtime gate uses `tos_checked_at` and `automation_allowed`. The migration journal previously ended at `0014_phase12_automation`, so `0015` is the correct next number here rather than the example number `0030` in the prompt.

## Files changed or added

Changes span the source and gig API services/controllers/DTOs, web `Gigs` and `SourceForm`, worker scrape/scheduling/realtime handlers, and `packages/db`, `packages/scraper`, `packages/types`, and `packages/validators`. New focused files include:

- [`packages/scraper/src/pipeline/index.ts`](../packages/scraper/src/pipeline/index.ts), [`terms.ts`](../packages/scraper/src/pipeline/terms.ts), and their tests
- [`packages/scraper/src/hunt-http.ts`](../packages/scraper/src/hunt-http.ts) and [`compliance.ts`](../packages/scraper/src/compliance.ts)
- [`packages/scraper/src/connectors`](../packages/scraper/src/connectors)
- [`apps/worker/src/jobs/opportunity-run.ts`](../apps/worker/src/jobs/opportunity-run.ts) and [`ingest-email.ts`](../apps/worker/src/jobs/ingest-email.ts)
- [`apps/web/src/components/QuickAddDialog.tsx`](../apps/web/src/components/QuickAddDialog.tsx) and [`hunting-presets.ts`](../apps/web/src/components/sources/hunting-presets.ts)

The prior current-state review remains at [`documentation/gigs-hunting-current-state.md`](../documentation/gigs-hunting-current-state.md).

## Checks run

- `bun run format` — passed; latest run formatted 332 files.
- `bun run lint` — passed; 334 files checked.
- `bun run typecheck` — passed for API, web, worker, scraper, DB, validators, types and queue packages.
- `bun run test` — passed for the configured app test script (API; no test output from other apps).
- `bun test packages/scraper/src packages/scraper/test` — passed: 10 tests, 34 assertions.

### Live source persistence checks (13 December 2026)

Created `cyneform_hunt_test_20261213` as a disposable copy of the local development database, then applied migration 0015 to the copy. The migration left all six pre-existing leads intact. The original `cyneform` database still had six leads after testing.

The worker connector and shared `runOpportunitySource` writer were invoked directly with only the disposable database selected. The source reads used the central hunt HTTP gateway. Test event Redis jobs were isolated on Redis database 15. Temporary test scripts were removed after execution.

| Source/test                       | Fetched | Added | Duplicate |     Rejected | Result                                                                                                                                   |
| --------------------------------- | ------: | ----: | --------: | -----------: | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Remotive S05, first 5-item sample |       5 |     0 |         0 | 5 irrelevant | The first five listings were poor service matches.                                                                                       |
| Remotive S05, preset-sized batch  |      12 |     5 |         0 | 7 irrelevant | API returned 12 records; five were stored with `Remotive` attribution. All five have null `contact_email`.                               |
| We Work Remotely S07 design RSS   |      25 |    18 |         1 | 6 irrelevant | Stored listings carry `We Work Remotely` attribution.                                                                                    |
| Jobicy S06 design contract query  |       0 |     0 |         0 |            0 | Successful run with no connector errors, but the current `geo=anywhere`, `type=contract`, `tag=design` query returned no matching items. |

The Remotive requests were limited to three reads in total, below its published advice of at most four per day. Remotive's own [API terms](https://remotive.com/remote-jobs/api) require source credit and links, prohibit collecting emails from its listings, and advise no more than four reads per day; the test source disabled contact-email extraction. After the persisted Remotive run, the preset was corrected to map Remotive's `job_type` so contract/freelance roles become `freelance` and other types become `job`. The five historical Remotive test rows in the disposable DB were created before this correction and still reflect the old static `freelance` mapping; rerun them on a later day to verify the new mapping without exceeding Remotive's daily advice. We Work Remotely's [RSS terms](https://weworkremotely.com/remote-job-rss-feed) allow feed use with links attributed back. Jobicy's current [API documentation and Fair Use rules](https://github.com/Jobicy/remote-jobs-api) permit internal applications, require preserving the Jobicy source/URL, and limit sync passes to once per hour. The test copy contains 29 leads (the six copied existing leads plus 23 added opportunities) and four harvest run rows, including the zero-yield samples.

These checks prove the live API/feed connector paths can fetch, normalize, score, deduplicate, and persist into a migrated database copy; Jobicy's empty result also exercised successful zero-yield accounting. They invoked the connector and worker writer directly; the API endpoint, BullMQ enqueue/consumer route, UI rendering, live Socket.IO delivery, and production database were not exercised. No other source IDs were tested.

The original local `cyneform` database was not migrated or written to. No live connector was run against the production database.

## Not implemented or not verified

- **Database acceptance:** migration 0015 applied to the disposable copy and preserved its six leads. Claims/CRM regression, full foreign-key parity in the clone, production migration, and runtime behavior beyond the three exercised source-writer paths remain unverified.
- **Scheduled maintenance:** stale-check, priority refresh, full rescore jobs, and their cron schedules are not implemented.
- **Dedup completeness:** exact source ID/URL/fingerprint checks exist; reference-dominant fingerprints, near-duplicate title/org matching, field merge policy, extended-deadline events, and complete update/closed event behavior are not implemented.
- **Scoring/taxonomy administration:** seed taxonomy is partial; service-term CRUD, preview, rescore queue/API/UI are not implemented. Runtime uses defaults when there are no active DB terms.
- **API/UI breadth:** no opportunity detail endpoint/page, cursor pagination, saved views, source/status/category multi-select filters, Quick Note, hunting metrics endpoint/page, lead timeline UI, or attribution rendering test. Source health/yield and rejection-reason presentation remain incomplete.
- **Source setup:** only a subset of the requested presets is represented. There is no `seed:hunting` command and no unverified source IDs/URLs were invented. The companion `GIG_SOURCES_TEST_LIST.md` referenced by the prompt was not present in the repository, so those source definitions could not be verified. Email source configuration and email parser coverage are limited; only a synthetic Upwork-like email fixture is present.
- **Connector gaps:** API paging/source-specific mappings need fixture verification; watch is static fetch based and does not yet implement browser rendering, linked-detail fetching/closing-date extraction, content diff signals or the 24-hour text-mode limit. OCDS streaming and memory behavior have not been stress tested. 304, robots, rate-limit/backoff, deny-list, terms-gate, attribution, API authorization and write-free test-run acceptance tests are missing.
- **End-to-end/UI:** no local fixture server or full browser acceptance flow was added; no screenshots were captured. The direct worker writer test does not cover API authentication, the BullMQ API-to-worker path, Gigs UI rendering, or existing claims/outreach regression.

These are implementation gaps, not verified product behavior. Do not treat this report as completion of Phase 13 acceptance criteria.

## Assumptions and operational next steps

- `HUNT_CONTACT_URL` and `HUNT_CONTACT_EMAIL` are required before a source fetch; the worker can start without them to keep mail processing available. This test populated them from the existing approved `BOT_USER_AGENT` contact identity. IMAP ingestion stays disabled until the mailbox variables are configured.
- Source presets are intentionally not active or scheduled. An administrator must verify each source's terms and robots policy, set `automation_allowed=yes` only where permitted, run the test endpoint, and activate it.
- The prompt's proposed next source order is another S06 run no sooner than the one-hour interval, after checking its returned taxonomy; then S07 variants, S01, S03, S20 via email, and watch pages. Confirm each source's current config and terms before testing.
- Create the organization-owned mailbox and alert subscriptions before configuring IMAP. Replace the synthetic email fixture with sanitized real-format samples, review taxonomy/weights, and ask ASCH and PPRA about permitted automated use/licensing.
- The disposable test copy is `cyneform_hunt_test_20261213`; it contains the test source/run rows and 23 test opportunities. Use it to inspect persistence in SQL or point a local API instance at it for UI checks. The original local database remains at six leads and was not migrated.
- Continue with S07 programming/marketing and S01/S03 only after each source's live fields, terms, attribution, and polling requirements are reviewed. The guide's IDs and some mappings remain unverified.
- Complete API/queue/UI and claims/CRM regression checks against the disposable copy before any production migration.
