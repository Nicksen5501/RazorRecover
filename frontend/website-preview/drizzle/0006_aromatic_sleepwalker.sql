ALTER TABLE `audit_events` ADD `actor` varchar(128) DEFAULT 'System' NOT NULL;--> statement-breakpoint
ALTER TABLE `audit_events` ADD `reason` text;