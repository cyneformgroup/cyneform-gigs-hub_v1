ALTER TABLE `lead_sources`
  ADD `connector` varchar(16) NOT NULL DEFAULT 'html',
  ADD `connector_config` json NOT NULL DEFAULT ('{}'),
  ADD `default_kind` varchar(16) NOT NULL DEFAULT 'event',
  ADD `default_categories` json NULL,
  ADD `priority_weight` int NOT NULL DEFAULT 0,
  ADD `attribution_text` varchar(255) NULL,
  ADD `attribution_required` boolean NOT NULL DEFAULT false,
  ADD `terms_url` varchar(500) NULL,
  ADD `terms_checked_by` char(36) NULL,
  ADD `automation_allowed` varchar(8) NOT NULL DEFAULT 'unknown',
  ADD `min_interval_minutes` int NOT NULL DEFAULT 60,
  ADD `max_items_per_run` int NOT NULL DEFAULT 200,
  ADD `stale_after_days` int NOT NULL DEFAULT 14,
  ADD `last_success_at` datetime(3) NULL,
  ADD `last_error` text NULL;
--> statement-breakpoint

UPDATE `lead_sources` SET `connector` = CASE `strategy`
  WHEN 'selectors' THEN 'html'
  WHEN 'jsonld' THEN 'jsonld'
  WHEN 'ical' THEN 'ical'
  WHEN 'browser' THEN 'browser'
  WHEN 'adapter' THEN 'adapter'
  ELSE 'html' END;
--> statement-breakpoint

INSERT INTO `lead_sources` (`id`, `name`, `start_urls`, `strategy`, `config`, `connector`, `connector_config`, `filters`, `default_kind`, `automation_allowed`, `enabled`, `auto_publish`, `health`, `created_at`, `updated_at`)
VALUES ('00000000-0000-4000-8000-000000000013', 'Manual', '[]', 'jsonld', '{"strategy":"jsonld"}', 'manual', '{}', '{"include":[],"exclude":[]}', 'job', 'unknown', false, false, 'unknown', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));
--> statement-breakpoint

ALTER TABLE `harvest_runs` ADD `stats` json NULL;
--> statement-breakpoint

ALTER TABLE `leads`
  MODIFY `description` mediumtext NULL,
  DROP INDEX `leads_event_url_idx`,
  MODIFY `event_url` varchar(1000) NOT NULL,
  MODIFY `starts_at` datetime(3) NULL,
  ADD `kind` varchar(16) NOT NULL DEFAULT 'event',
  ADD `organization` varchar(255) NULL,
  ADD `posted_at` datetime(3) NULL,
  ADD `deadline_at` datetime(3) NULL,
  ADD `event_start_at` datetime(3) NULL,
  ADD `budget_min` decimal(14,2) NULL,
  ADD `budget_max` decimal(14,2) NULL,
  ADD `budget_currency` char(3) NULL,
  ADD `location_text` varchar(255) NULL,
  ADD `country_code` char(2) NULL,
  ADD `remote` varchar(8) NOT NULL DEFAULT 'unknown',
  ADD `eligibility` varchar(16) NOT NULL DEFAULT 'unknown',
  ADD `apply_url` varchar(1000) NULL,
  ADD `contact_email` varchar(255) NULL,
  ADD `reference_no` varchar(120) NULL,
  ADD `categories` json NULL,
  ADD `relevance_score` tinyint unsigned NOT NULL DEFAULT 0,
  ADD `score_reasons` json NULL,
  ADD `priority_score` smallint unsigned NOT NULL DEFAULT 0,
  ADD `source_attribution` varchar(255) NULL,
  ADD `source_item_id` varchar(255) NULL,
  ADD `first_seen_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD `last_seen_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD `closed_at` datetime(3) NULL,
  ADD `stale_state` varchar(8) NOT NULL DEFAULT 'fresh';
--> statement-breakpoint

UPDATE `leads` SET `event_start_at` = `starts_at`, `first_seen_at` = `created_at`, `last_seen_at` = `created_at`;
--> statement-breakpoint

ALTER TABLE `leads`
  ADD INDEX `leads_kind_status_idx` (`kind`, `status`),
  ADD INDEX `leads_deadline_idx` (`deadline_at`),
  ADD INDEX `leads_priority_idx` (`priority_score`),
  ADD INDEX `leads_last_seen_idx` (`last_seen_at`),
  ADD UNIQUE INDEX `leads_source_item_uidx` (`source_id`, `source_item_id`);
--> statement-breakpoint

CREATE TABLE `source_item_state` (
  `source_id` char(36) NOT NULL,
  `item_key` varchar(255) NOT NULL,
  `content_hash` char(64) NULL,
  `etag` varchar(255) NULL,
  `last_modified` varchar(100) NULL,
  `cursor` text NULL,
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`source_id`, `item_key`)
);
--> statement-breakpoint

CREATE TABLE `lead_events` (
  `id` char(36) NOT NULL,
  `lead_id` char(36) NOT NULL,
  `type` varchar(24) NOT NULL,
  `data` json NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `lead_events_lead_idx` (`lead_id`, `created_at`)
);
--> statement-breakpoint

CREATE TABLE `service_terms` (
  `id` char(36) NOT NULL,
  `category` varchar(40) NOT NULL,
  `term` varchar(120) NOT NULL,
  `kind` varchar(12) NOT NULL,
  `weight` smallint NOT NULL,
  `active` boolean NOT NULL DEFAULT true,
  `created_by` char(36) NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `service_terms_active_idx` (`active`, `category`)
);
--> statement-breakpoint

CREATE TABLE `lead_source_links` (
  `lead_id` char(36) NOT NULL,
  `source_id` char(36) NOT NULL,
  `url` varchar(1000) NOT NULL,
  `seen_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`lead_id`, `source_id`),
  KEY `lead_source_links_source_idx` (`source_id`)
);
