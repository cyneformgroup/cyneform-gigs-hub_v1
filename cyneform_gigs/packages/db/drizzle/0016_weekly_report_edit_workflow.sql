CREATE TABLE `weekly_report_edit_requests` (
  `id` char(36) NOT NULL,
  `report_id` char(36) NOT NULL,
  `user_id` char(36) NOT NULL,
  `reason` text NOT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'pending',
  `reviewer_id` char(36) NULL,
  `response` text NULL,
  `requested_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `reviewed_at` datetime(3) NULL,
  `consumed_at` datetime(3) NULL,
  PRIMARY KEY (`id`),
  KEY `weekly_report_edit_status_idx` (`status`, `requested_at`),
  KEY `weekly_report_edit_user_idx` (`user_id`, `report_id`)
);
