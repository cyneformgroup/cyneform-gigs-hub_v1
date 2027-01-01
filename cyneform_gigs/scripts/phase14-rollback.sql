SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `quote_preset_lines`;
DROP TABLE IF EXISTS `quote_presets`;
DROP TABLE IF EXISTS `quote_catalog_items`;
DROP TABLE IF EXISTS `quote_events`;
DROP TABLE IF EXISTS `quote_lines`;
DROP TABLE IF EXISTS `quotes`;
DROP TABLE IF EXISTS `quote_categories`;
DROP TABLE IF EXISTS `quote_counters`;
DROP TABLE IF EXISTS `responsibility_items`;
DROP TABLE IF EXISTS `responsibility_schemes`;
DROP TABLE IF EXISTS `partners`;
SET FOREIGN_KEY_CHECKS = 1;
DELETE rp FROM `role_permissions` rp
JOIN `permissions` p ON p.`id` = rp.`permission_id`
WHERE p.`code` IN ('partners.view','partners.manage','quotes.view','quotes.manage','quotes.settings');
DELETE FROM `permissions`
WHERE `code` IN ('partners.view','partners.manage','quotes.view','quotes.manage','quotes.settings');
DELETE FROM `system_settings`
WHERE `setting_key` IN (
  'team.enabled','finance.corpTaxBp','finance.vaultBp','finance.dividendWhtBp',
  'finance.contractorWhtBp','finance.vatEnabled','finance.vatBp','finance.currency',
  'finance.quoteValidityDays','finance.quoteTerms','finance.companyLegalName',
  'finance.companyAddress','finance.companyPin'
);
DELETE FROM `__drizzle_migrations` WHERE `created_at` = 1798588800000;
