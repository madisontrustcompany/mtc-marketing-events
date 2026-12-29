-- ===========================================================================
-- Migration 001 — Event types + conference / networking-event fields
--
-- Adds support for two kinds of rows in `events`:
--   * hosted     = a Madison Trust networking event (registrable: QR, check-in)
--   * attending  = an external conference/trade show we'll be at (informational)
--
-- Run once in the Cloudways DB (phpMyAdmin or mysql CLI):
--   mysql -u USER -p DB_NAME < 001_event_types.sql
--
-- All columns are additive; existing rows default to event_type='hosted'.
-- ===========================================================================

ALTER TABLE `events`
  -- Which kind of event this row is.
  ADD COLUMN `event_type` ENUM('hosted','attending') NOT NULL DEFAULT 'hosted' AFTER `slug`,

  -- General info (mostly for attending / conferences; also useful on hosted).
  ADD COLUMN `event_website`  VARCHAR(500) DEFAULT NULL AFTER `description`,
  ADD COLUMN `city`           VARCHAR(100) DEFAULT NULL AFTER `event_website`,
  ADD COLUMN `state`          VARCHAR(50)  DEFAULT NULL AFTER `city`,
  ADD COLUMN `tags`           TEXT         DEFAULT NULL AFTER `state`,       -- JSON array, e.g. ["Real Estate","Networking"]
  ADD COLUMN `is_featured`    TINYINT(1)   NOT NULL DEFAULT 0 AFTER `tags`,
  ADD COLUMN `event_confirmed` TINYINT(1)  NOT NULL DEFAULT 1 AFTER `is_featured`,

  -- Networking-event details shown for a hosted event.
  ADD COLUMN `networking_event_enabled`       TINYINT(1)   NOT NULL DEFAULT 0 AFTER `event_confirmed`,
  ADD COLUMN `networking_event_name`          VARCHAR(255) DEFAULT NULL AFTER `networking_event_enabled`,
  ADD COLUMN `networking_event_description`   LONGTEXT     DEFAULT NULL AFTER `networking_event_name`,
  ADD COLUMN `networking_event_date`          DATE         DEFAULT NULL AFTER `networking_event_description`,
  ADD COLUMN `networking_event_start_time`    TIME         DEFAULT NULL AFTER `networking_event_date`,
  ADD COLUMN `networking_event_end_time`      TIME         DEFAULT NULL AFTER `networking_event_start_time`,
  ADD COLUMN `networking_event_timezone`      VARCHAR(64)  DEFAULT NULL AFTER `networking_event_end_time`,
  ADD COLUMN `networking_event_venue_address` VARCHAR(500) DEFAULT NULL AFTER `networking_event_timezone`,

  -- Registration controls.
  ADD COLUMN `registration_enabled`  TINYINT(1) NOT NULL DEFAULT 1 AFTER `networking_event_venue_address`,
  ADD COLUMN `registration_deadline` DATETIME   DEFAULT NULL AFTER `registration_enabled`,  -- UTC; hard stop when passed

  ADD INDEX `events_type_status_starts_idx` (`event_type`, `status`, `starts_at`);

-- Existing rows: they are all registrable networking events.
-- (No data backfill needed: defaults are hosted / registration_enabled=1.)
