CREATE TABLE IF NOT EXISTS `partners` (
  `id` char(36) NOT NULL, `code` varchar(20) NOT NULL, `name` varchar(160) NOT NULL, `role_label` varchar(100) NOT NULL,
  `user_id` char(36) NULL, `active` boolean NOT NULL DEFAULT true, `sort` int NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`), UNIQUE KEY `partners_code_uq` (`code`), CONSTRAINT `partners_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `responsibility_schemes` (
  `id` char(36) NOT NULL, `version` int NOT NULL, `status` enum('draft','active','archived') NOT NULL,
  `reason` varchar(500) NOT NULL, `effective_from` datetime(3) NULL, `created_by` char(36) NOT NULL,
  `activated_by` char(36) NULL, `activated_at` datetime(3) NULL, `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`), UNIQUE KEY `responsibility_schemes_version_uq` (`version`),
  CONSTRAINT `responsibility_schemes_created_by_fk` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `responsibility_schemes_activated_by_fk` FOREIGN KEY (`activated_by`) REFERENCES `users` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `responsibility_items` (
  `id` char(36) NOT NULL, `scheme_id` char(36) NOT NULL, `partner_id` char(36) NOT NULL,
  `category_code` varchar(40) NOT NULL, `category_name` varchar(160) NOT NULL, `category_sort` int NOT NULL,
  `item_code` varchar(60) NOT NULL, `name` varchar(180) NOT NULL, `points_x100` int unsigned NOT NULL,
  `entails` text NULL, `rationale` text NULL, `sort` int NOT NULL DEFAULT 0, `active` boolean NOT NULL DEFAULT true,
  PRIMARY KEY (`id`), UNIQUE KEY `responsibility_item_code_uq` (`scheme_id`,`partner_id`,`item_code`),
  CONSTRAINT `responsibility_items_scheme_fk` FOREIGN KEY (`scheme_id`) REFERENCES `responsibility_schemes` (`id`),
  CONSTRAINT `responsibility_items_partner_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quote_categories` (
  `id` char(36) NOT NULL, `code` varchar(60) NOT NULL, `name` varchar(160) NOT NULL, `description` text NULL, `sort` int NOT NULL DEFAULT 0,
  `active` boolean NOT NULL DEFAULT true, `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`), UNIQUE KEY `quote_categories_code_uq` (`code`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quotes` (
  `id` char(36) NOT NULL, `number` varchar(20) NOT NULL, `title` varchar(240) NOT NULL, `client_name` varchar(255) NULL, `crm_entry_id` char(36) NULL,
  `category_id` char(36) NOT NULL, `preset_id` char(36) NULL, `status` enum('draft','sent','won','lost','archived') NOT NULL DEFAULT 'draft', `currency` char(3) NOT NULL DEFAULT 'KES',
  `version` int NOT NULL DEFAULT 1, `notes` text NULL, `rates_snapshot` text NOT NULL, `partner_snapshot` text NOT NULL,
  `created_by` char(36) NOT NULL, `locked_at` datetime(3) NULL, `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`), UNIQUE KEY `quotes_number_uq` (`number`),
  CONSTRAINT `quotes_category_fk` FOREIGN KEY (`category_id`) REFERENCES `quote_categories` (`id`), CONSTRAINT `quotes_created_by_fk` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quote_lines` (
  `id` char(36) NOT NULL, `quote_id` char(36) NOT NULL, `entry_no` int NOT NULL, `sort` int NOT NULL, `title` varchar(255) NOT NULL, `description` text NULL,
  `kind` varchar(32) NOT NULL, `qty_x1000` int unsigned NOT NULL DEFAULT 1000, `unit` varchar(20) NOT NULL DEFAULT 'unit', `unit_amount_minor` bigint unsigned NOT NULL DEFAULT 0,
  `pct_of_gross_bp` int unsigned NULL, `debit_minor` bigint unsigned NOT NULL DEFAULT 0, `credit_minor` bigint unsigned NOT NULL DEFAULT 0,
  `wht_applies` boolean NOT NULL DEFAULT false, `etims_reminder` boolean NOT NULL DEFAULT false, `etims_ref` varchar(80) NULL,
  `included` boolean NOT NULL DEFAULT true, `is_placeholder` boolean NOT NULL DEFAULT false, `note` varchar(500) NULL,
  PRIMARY KEY (`id`), UNIQUE KEY `quote_lines_order_uq` (`quote_id`,`sort`),
  CONSTRAINT `quote_lines_quote_fk` FOREIGN KEY (`quote_id`) REFERENCES `quotes` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quote_events` (
  `id` char(36) NOT NULL, `quote_id` char(36) NOT NULL, `event` varchar(40) NOT NULL, `data` text NULL, `reason` varchar(500) NULL,
  `actor_id` char(36) NOT NULL, `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`),
  CONSTRAINT `quote_events_quote_fk` FOREIGN KEY (`quote_id`) REFERENCES `quotes` (`id`), CONSTRAINT `quote_events_actor_fk` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quote_catalog_items` (
  `id` char(36) NOT NULL, `code` varchar(80) NOT NULL, `category_id` char(36) NULL, `title` varchar(240) NOT NULL, `description` text NULL, `kind` varchar(32) NOT NULL,
  `default_qty_x1000` int unsigned NOT NULL DEFAULT 1000, `unit` varchar(20) NOT NULL DEFAULT 'unit', `default_unit_amount_minor` bigint unsigned NOT NULL DEFAULT 0,
  `default_pct_of_gross_bp` int unsigned NULL, `wht_applies` boolean NOT NULL DEFAULT false, `etims_required` boolean NOT NULL DEFAULT false,
  `is_placeholder` boolean NOT NULL DEFAULT true, `active` boolean NOT NULL DEFAULT true, `sort` int NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`), UNIQUE KEY `quote_catalog_code_uq` (`code`), CONSTRAINT `quote_catalog_category_fk` FOREIGN KEY (`category_id`) REFERENCES `quote_categories` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quote_presets` (
  `id` char(36) NOT NULL, `category_id` char(36) NOT NULL, `name` varchar(180) NOT NULL, `description` text NULL,
  `active` boolean NOT NULL DEFAULT true, `sort` int NOT NULL DEFAULT 0, `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`), UNIQUE KEY `quote_presets_category_name_uq` (`category_id`,`name`),
  CONSTRAINT `quote_presets_category_fk` FOREIGN KEY (`category_id`) REFERENCES `quote_categories` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quote_preset_lines` (
  `id` char(36) NOT NULL, `preset_id` char(36) NOT NULL, `sort` int NOT NULL, `catalog_item_id` char(36) NULL,
  `title` varchar(255) NOT NULL, `description` text NULL, `kind` varchar(32) NOT NULL, `qty_x1000` int unsigned NOT NULL DEFAULT 1000,
  `unit` varchar(20) NOT NULL DEFAULT 'unit', `unit_amount_minor` bigint unsigned NOT NULL DEFAULT 0, `pct_of_gross_bp` int unsigned NULL,
  `wht_applies` boolean NOT NULL DEFAULT false, `etims_required` boolean NOT NULL DEFAULT false, `included_by_default` boolean NOT NULL DEFAULT true,
  `is_placeholder` boolean NOT NULL DEFAULT true, PRIMARY KEY (`id`),
  CONSTRAINT `quote_preset_lines_preset_fk` FOREIGN KEY (`preset_id`) REFERENCES `quote_presets` (`id`),
  CONSTRAINT `quote_preset_lines_catalog_fk` FOREIGN KEY (`catalog_item_id`) REFERENCES `quote_catalog_items` (`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `quote_counters` (`year` int NOT NULL, `next_number` int NOT NULL DEFAULT 1, `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`year`));
--> statement-breakpoint

INSERT INTO `permissions` (`id`, `code`, `module`, `description`, `super_admin_only`)
VALUES
  (UUID(), 'partners.view', 'partners', 'View partner responsibility points', false),
  (UUID(), 'partners.manage', 'partners', 'Manage partners and responsibility schemes', false),
  (UUID(), 'quotes.view', 'quotes', 'View quote ledgers', false),
  (UUID(), 'quotes.manage', 'quotes', 'Create and manage quotes', false),
  (UUID(), 'quotes.settings', 'quotes', 'Manage quote presets, catalog and finance rates', false)
ON DUPLICATE KEY UPDATE `module` = VALUES(`module`), `description` = VALUES(`description`), `super_admin_only` = VALUES(`super_admin_only`);
--> statement-breakpoint
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id` FROM `roles` r JOIN `permissions` p ON p.`code` IN ('partners.view','partners.manage','quotes.view','quotes.manage','quotes.settings')
WHERE r.`code` IN ('super_admin','admin');
