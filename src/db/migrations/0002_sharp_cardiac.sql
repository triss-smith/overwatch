CREATE TABLE `linear_config` (
	`id` text PRIMARY KEY NOT NULL,
	`api_key` text NOT NULL,
	`team_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `agents` ADD `heartbeat_schedule` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `triggered_by` text DEFAULT 'manual' NOT NULL;