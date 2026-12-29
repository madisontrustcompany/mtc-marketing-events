-- ===========================================================================
-- Migration 001 — Conference + networking-event fields
--
-- Model (Option 1):
--   Every row in `events` is a CONFERENCE / trade show we'll be at (it shows
--   up on madisontrust.com/events). Some conferences have a Madison Trust
--   NETWORKING EVENT attached; a conference is REGISTRABLE only when
--   `networking_event_enabled = 1`.
--
-- Run once in the Cloudways DB (phpMyAdmin or mysql CLI):
--   mysql -u USER -p DB_NAME < 001_event_types.sql
--
-- All columns are additive. Existing rows default to
-- networking_event_enabled = 0 (informational until you enable a networking
-- event on them).
-- ===========================================================================

ALTER TABLE `events`
  -- General conference info.
  ADD COLUMN `event_website`  VARCHAR(500) DEFAULT NULL AFTER `description`,
  ADD COLUMN `city`           VARCHAR(100) DEFAULT NULL AFTER `event_website`,
  ADD COLUMN `state`          VARCHAR(50)  DEFAULT NULL AFTER `city`,
  ADD COLUMN `tags`           TEXT         DEFAULT NULL AFTER `state`,       -- JSON array, e.g. ["Real Estate","Networking"]
  ADD COLUMN `is_featured`    TINYINT(1)   NOT NULL DEFAULT 0 AFTER `tags`,
  ADD COLUMN `event_confirmed` TINYINT(1)  NOT NULL DEFAULT 1 AFTER `is_featured`,

  -- Networking-event details (filled when a networking event is attached).
  ADD COLUMN `networking_event_enabled`       TINYINT(1)   NOT NULL DEFAULT 0 AFTER `event_confirmed`,
  ADD COLUMN `networking_event_name`          VARCHAR(255) DEFAULT NULL AFTER `networking_event_enabled`,
  ADD COLUMN `networking_event_description`   LONGTEXT     DEFAULT NULL AFTER `networking_event_name`,
  ADD COLUMN `networking_event_date`          DATE         DEFAULT NULL AFTER `networking_event_description`,
  ADD COLUMN `networking_event_start_time`    TIME         DEFAULT NULL AFTER `networking_event_date`,
  ADD COLUMN `networking_event_end_time`      TIME         DEFAULT NULL AFTER `networking_event_start_time`,
  ADD COLUMN `networking_event_timezone`      VARCHAR(64)  DEFAULT NULL AFTER `networking_event_end_time`,
  ADD COLUMN `networking_event_venue_address` VARCHAR(500) DEFAULT NULL AFTER `networking_event_timezone`,

  -- Registration controls (meaningful when networking_event_enabled = 1).
  ADD COLUMN `registration_enabled`  TINYINT(1) NOT NULL DEFAULT 1 AFTER `networking_event_venue_address`,
  ADD COLUMN `registration_deadline` DATETIME   DEFAULT NULL AFTER `registration_enabled`,  -- UTC; hard stop when passed

  ADD INDEX `events_networking_status_starts_idx` (`networking_event_enabled`, `status`, `starts_at`);

-- If you ran an earlier version of this migration that added `event_type`,
-- drop it (it is no longer used):
-- ALTER TABLE `events` DROP COLUMN `event_type`, DROP INDEX `events_type_status_starts_idx`;
