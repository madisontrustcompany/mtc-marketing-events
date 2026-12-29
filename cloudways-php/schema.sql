-- ===========================================================================
-- Madison Trust — Networking Events schema (MySQL / MariaDB on Cloudways)
-- Run this once in the Cloudways DB (phpMyAdmin or mysql CLI).
-- ===========================================================================

CREATE TABLE IF NOT EXISTS `events` (
  `id`               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug`             VARCHAR(190) NOT NULL,
  `event_type`       ENUM('hosted','attending') NOT NULL DEFAULT 'hosted',
  `title`            VARCHAR(255) NOT NULL,
  `subtitle`         VARCHAR(255) DEFAULT NULL,
  `description`      TEXT DEFAULT NULL,
  `event_website`    VARCHAR(500) DEFAULT NULL,
  `city`             VARCHAR(100) DEFAULT NULL,
  `state`            VARCHAR(50)  DEFAULT NULL,
  `tags`             TEXT DEFAULT NULL,               -- JSON array of categories
  `is_featured`      TINYINT(1) NOT NULL DEFAULT 0,
  `event_confirmed`  TINYINT(1) NOT NULL DEFAULT 1,
  `networking_event_enabled`       TINYINT(1) NOT NULL DEFAULT 0,
  `networking_event_name`          VARCHAR(255) DEFAULT NULL,
  `networking_event_description`   LONGTEXT DEFAULT NULL,
  `networking_event_date`          DATE DEFAULT NULL,
  `networking_event_start_time`    TIME DEFAULT NULL,
  `networking_event_end_time`      TIME DEFAULT NULL,
  `networking_event_timezone`      VARCHAR(64) DEFAULT NULL,
  `networking_event_venue_address` VARCHAR(500) DEFAULT NULL,
  `registration_enabled`   TINYINT(1) NOT NULL DEFAULT 1,
  `registration_deadline`  DATETIME DEFAULT NULL,     -- stored in UTC
  `location_name`    VARCHAR(255) DEFAULT NULL,
  `location_address` VARCHAR(500) DEFAULT NULL,
  `starts_at`        DATETIME NOT NULL,               -- stored in UTC
  `ends_at`          DATETIME DEFAULT NULL,           -- stored in UTC
  `timezone`         VARCHAR(64) NOT NULL DEFAULT 'America/New_York',
  `is_paid`          TINYINT(1) NOT NULL DEFAULT 0,
  `price_cents`      INT UNSIGNED NOT NULL DEFAULT 0,
  `currency`         VARCHAR(8) NOT NULL DEFAULT 'usd',
  `capacity`         INT UNSIGNED DEFAULT NULL,
  `cover_image_url`  VARCHAR(1000) DEFAULT NULL,
  `status`           ENUM('draft','published','cancelled') NOT NULL DEFAULT 'draft',
  `checkin_pin`      VARCHAR(32) DEFAULT NULL,
  `created_at`       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `events_slug_unique` (`slug`),
  KEY `events_status_starts_idx` (`status`, `starts_at`),
  KEY `events_type_status_starts_idx` (`event_type`, `status`, `starts_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `registrations` (
  `id`                       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_id`                 INT UNSIGNED NOT NULL,
  `ticket_token`             VARCHAR(512) NOT NULL,
  `first_name`               VARCHAR(120) NOT NULL,
  `last_name`                VARCHAR(120) NOT NULL,
  `email`                    VARCHAR(255) NOT NULL,
  `phone`                    VARCHAR(40)  NOT NULL DEFAULT '',
  `payment_status`           ENUM('not_required','pending','paid','refunded','failed') NOT NULL DEFAULT 'not_required',
  `stripe_session_id`        VARCHAR(255) DEFAULT NULL,
  `stripe_payment_intent_id` VARCHAR(255) DEFAULT NULL,
  `amount_cents`             INT UNSIGNED NOT NULL DEFAULT 0,
  `attended`                 TINYINT(1) NOT NULL DEFAULT 0,
  `checked_in_at`            DATETIME DEFAULT NULL,
  `checked_in_by`            VARCHAR(190) DEFAULT NULL,
  `is_checked_in_manual`     TINYINT(1) NOT NULL DEFAULT 0,
  `created_at`               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `registrations_email_event_unique` (`event_id`, `email`),
  UNIQUE KEY `registrations_session_unique` (`stripe_session_id`),
  KEY `registrations_token_idx` (`ticket_token`(191)),
  KEY `registrations_event_attended_idx` (`event_id`, `attended`),
  CONSTRAINT `registrations_event_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
