# Gigs Hunting: Current Implementation and External Landscape

**Prepared:** 12 December 2026  
**Scope:** Current repository implementation and a practical comparison with external gig and event lead platforms. This is a code and public-documentation review, not a live audit of configured production sources or legal advice.

## Executive summary

CyneForm has a complete, configurable lead-harvesting workflow for publicly accessible event and opportunity listings. An administrator configures a source URL, extraction method, keyword filters, schedule and publish policy. A worker fetches and normalizes listings, removes duplicates, records run health, and either publishes leads or queues them for review. Business development personnel can search available gigs, claim one for a limited period, record outreach and move the opportunity into the CRM.

The harvester is a general-purpose web crawler rather than a set of named integrations. Its extraction methods cover Schema.org JSON-LD, iCalendar, CSS selectors, JavaScript-rendered pages and one configurable JSON API adapter. There is no dedicated Upwork, Fiverr, GigSalad or The Bash connector in the repository. A site can be configured only when its accessible pages or feed fit one of these extraction patterns and its access conditions allow the collection.

External platforms have different models. Event booking marketplaces such as GigSalad and The Bash deliver inquiries to vendor accounts and support quoting and booking inside their own platforms. Freelance marketplaces such as Upwork rely on account-specific recommendations, saved searches and alerts; Upwork currently warns against unapproved scraping and watcher automation. Public event directories and feeds are closer to CyneForm’s current crawler model, provided their terms and robots rules permit access.

## 1. Current implementation

### Source setup and controls

The **Lead sources** area lets authorized managers register up to 10 HTTPS starting URLs, choose an extraction strategy, specify include/exclude keywords, category, maximum pages, run schedule, and whether accepted records publish automatically. The form offers a test/preview flow before saving. Enabling a source requires the manager to confirm they checked the site terms and `robots.txt`; the source record keeps the check time and an optional note. See [`Sources.tsx`](../cyneform_gigs/apps/web/src/pages/Sources.tsx), [`SourceForm.tsx`](../cyneform_gigs/apps/web/src/components/sources/SourceForm.tsx), and [`sources.ts`](../cyneform_gigs/packages/validators/src/sources.ts).

Schedules are reconciled into BullMQ job schedulers in the `Africa/Nairobi` timezone. The API supports manual runs and a dry-run preview, while the worker reads operational limits (page cap, delay, concurrency, timeout, retries, date window and alert threshold) from settings. Each run stores page/found/added/duplicate/rejected/error counts, errors, completion state and source health; the Sources page exposes recent runs and live progress. See [`sources.service.ts`](../cyneform_gigs/apps/api/src/sources/sources.service.ts), [`sync-sources.ts`](../cyneform_gigs/apps/worker/src/jobs/sync-sources.ts), and [`scrape.ts`](../cyneform_gigs/apps/worker/src/jobs/scrape.ts).

### Fetching and extraction

The scraper supports:

- **JSON-LD:** reads Schema.org Event blocks, optionally following same-host detail-page links.
- **iCalendar:** reads `.ics` VEVENT records.
- **CSS selectors:** extracts configured listing fields and follows same-host pagination.
- **Browser:** uses headless Chromium for JavaScript-rendered pages, with configured selectors and bounded scrolling.
- **JSON API adapter:** maps configured JSON paths to normalized gig fields and can follow a same-host cursor URL.

The ordinary crawler honors `robots.txt`, uses a configured user agent and crawl delay (including a site's declared crawl delay, capped at 30 seconds), bounds requests and retries, and avoids retrying 401/403 responses. Browser and JSON adapter flows also apply public-URL/robots checks and stop on access denials. The code records a blocked/degraded/failed health state rather than attempting to evade a block. See [`run.ts`](../cyneform_gigs/packages/scraper/src/run.ts), [`crawl.ts`](../cyneform_gigs/packages/scraper/src/crawl.ts), [`browser.ts`](../cyneform_gigs/packages/scraper/src/browser.ts), and [`json-api.ts`](../cyneform_gigs/packages/scraper/src/adapters/json-api.ts).

### Normalization, filtering and deduplication

Extracted records must have a valid title, parseable start date and event URL. Dates without an explicit timezone are interpreted as Nairobi time. The normalizer attempts to parse a budget/currency and extracts Kenya-format phone numbers, email addresses, social handles and websites from available description/contact/location text. Records are filtered to future dates within the configured window and then checked against include/exclude keyword lists.

Deduplication first removes repeat fingerprints within a single run, then uses a SHA-256 fingerprint based on normalized title + venue + Nairobi calendar day across stored leads. When a source record has its own event URL, the worker also checks that URL against existing leads. Insert conflicts are counted as duplicates. See [`normalize.ts`](../cyneform_gigs/packages/scraper/src/normalize.ts) and [`scrape.ts`](../cyneform_gigs/apps/worker/src/jobs/scrape.ts).

### Review, distribution and outreach

New records are assigned either `new` or `pending_review` according to the source's auto-publish flag. Reviewers can approve or reject pending items. Reviewers can browse all statuses; BDP users see upcoming published gigs and a gig they currently hold. The UI supports search, status tabs, claims and outreach capture.

Claiming is transactionally protected by a row lock. A claim expires after a configurable period, and each user is limited to a configurable number of active claims. The user must record outreach before the claim expires; the app blocks navigation away from the gigs area while an unsent claim is active. Recording outreach creates a CRM entry and records channels/notes. Notifications, audits and follow-up scheduling are part of the surrounding workflow. See [`gigs.service.ts`](../cyneform_gigs/apps/api/src/gigs/gigs.service.ts), [`claims.service.ts`](../cyneform_gigs/apps/api/src/gigs/claims.service.ts), [`Gigs.tsx`](../cyneform_gigs/apps/web/src/pages/Gigs.tsx), and [`ClaimBlock.tsx`](../cyneform_gigs/apps/web/src/components/ClaimBlock.tsx).

### What this code does not establish

The repository does not show which production sources are currently enabled or their actual run yield. Runtime source rows and run history are held in the database; this review did not inspect a live database. The only clearly identified seeded source is “Local Demo Gigs,” whose records are synthetic test opportunities. The implementation also does not provide platform-specific login/session integrations, paid lead-purchase workflows, application/proposal submission, or a named connector catalog. Its contact extraction is heuristic, and its category and keyword filtering is rule-based rather than semantic ranking.

## 2. How gig hunting works on other sites

“Gig hunting” spans at least two different kinds of opportunity, and their workflows should not be treated as interchangeable.

| Platform type | Typical opportunity flow | Fit with CyneForm |
| --- | --- | --- |
| Public event listings and calendars | Public event pages, event feeds or calendars are searched for upcoming activities; a supplier or agency identifies relevant organizers and follows up. | Strongest fit when pages/feeds are public, terms permit collection, and dates/locations/organizers can be extracted. The current JSON-LD, iCal, selector and JSON adapter strategies are designed for this shape. |
| Event-vendor marketplaces (GigSalad, The Bash) | A planner searches vendor profiles or submits a general request; the platform routes inquiries to one or more vendors, then vendors respond with quotes and book through the platform. | Leads are often account inbox items, not public listings. An out-of-platform crawler is usually the wrong integration surface; prefer vendor notifications, exports or a specifically approved integration. CyneForm’s claim/outreach/CRM flow can manage a lead after a user lawfully enters it. |
| Freelance job marketplaces (Upwork and similar) | A worker uses profile-based recommendations, saved searches, filters and notifications, then opens a listing and submits a proposal through the marketplace. | The platform's account context and proposal process are central. Upwork has retired RSS job feeds and warns against unapproved watchers/scrapers. Use official alerts/API approval where eligible; do not configure page polling as a workaround. |
| Local service lead networks | Customers request a service and the platform matches or sells that request to nearby providers; response speed, budget and service area matter. | May be useful for event-service opportunities, but lead data is often private, account-gated or paid. Check the specific vendor API, export and terms before considering collection. |

### Examples from current public documentation

- **GigSalad:** Its help material describes direct leads from planners contacting a vendor and platform-routed leads from general requests or requests for additional quotes. The platform supports accepting leads, sending quotes, messaging clients, booking and collecting payments. General requests can be routed to multiple matching profiles. That is an account-native lead and transaction workflow, rather than simply a page of public event records. [GigSalad: How gig leads work](https://help.gigsalad.com/article/91-how-gig-leads-work), [Using GigSalad to book gigs](https://help.gigsalad.com/article/48-using-gigsalad-to-book), [GigSalad membership overview](https://www.gigsalad.com/join).
- **The Bash:** Its lead lifecycle documentation distinguishes direct leads from auto-added leads and describes replies, quotes, booking and deposits inside its vendor experience. Its vendor toolkit emphasizes fast, personalized response and lead management. [The Bash: Lifecycle of a Lead](https://itg.thebash.com/lifecycle-of-a-lead), [The Bash vendor toolkit](https://info.thebash.com/hubfs/TheBash-Membership-Toolkit.pdf).
- **Upwork:** Upwork discontinued RSS feeds for job tracking after 20 August 2024 and directs users to saved searches, notification settings, job digests for eligible members and recommended jobs. Its current automation guidance defines scrapers and job watchers as automation and says unauthorized use can cause restrictions; approved API access is subject to scope and does not grant blanket scraping rights. [RSS deprecation](https://support.upwork.com/hc/en-us/articles/52052528243731-RSS-deprecation), [Use bots and other automation properly](https://support.upwork.com/hc/en-us/articles/43342677368467-Use-bots-and-other-automation-properly).
- **Eventbrite:** Its public API documentation still describes event-related API capabilities, but the broad public event search endpoint shown in the docs is explicitly marked deprecated and says it was shut down in 2019. Do not assume a documented search endpoint is currently available; confirm the current approved API scope and use source-specific event URLs/feeds only where authorized. [Eventbrite API documentation](https://www.eventbrite.com/platform/new/api).

## 3. Assessment and practical direction

The present implementation is a reasonable foundation for collecting public, date-bound event opportunities and turning them into accountable outreach work. Its strengths are configurable extraction, preview-before-save, run observability, normalization, duplicate checks, review controls, a fair claim lock/expiry and a direct handoff into CRM.

Its practical limits are source reliability and fit: page markup can change; pages without explicit event dates are rejected; generic keyword filters can miss good matches or admit irrelevant ones; and the crawler does not capture a marketplace's authenticated inbox, bid/proposal state, quote status or payment/booking terms. It also cannot establish that a given source's use is permitted just because it is technically accessible. The existing terms/robots acknowledgment is a useful administrative reminder, but it is not a source-specific permission check performed by the software.

For external-site expansion, classify each candidate before adding it:

1. **Public listings/feed with permission:** evaluate an official API/feed first; otherwise use an allowed public page source and preview it. Record the source policy, owner, review date and contact-data limitations.
2. **Authenticated marketplace inbox or paid leads:** keep activity inside the marketplace or use an approved integration/export. Avoid scraping account pages or automating proposals, quotes or messages.
3. **Manual lead intake:** where no authorized machine interface exists, let a user enter or import a lead with source attribution and the original listing link, then use CyneForm for review, claim ownership, outreach evidence and CRM follow-up.

Useful next product improvements, if this becomes a priority, are source-specific freshness/quality metrics (accepted-to-added ratio, duplicate rate, date completeness, conversion to outreach/CRM), stale listing rechecks, visible source policy/review metadata, and a user-assisted intake path for marketplaces whose leads cannot be harvested from public pages. These would address source quality without assuming every site supports or permits crawling.

## Sources reviewed

Repository paths cited inline; external sources linked inline. External product descriptions and policies were reviewed on 12 December 2026 and may change.
