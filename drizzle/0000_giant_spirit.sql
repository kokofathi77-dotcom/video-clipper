CREATE TABLE `campaigns` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`source` text NOT NULL,
	`payout_model` text NOT NULL,
	`rate` real NOT NULL,
	`budget` real NOT NULL,
	`deadline` text,
	`brief` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `campaigns_user` ON `campaigns` (`user_id`);--> statement-breakpoint
CREATE TABLE `clips` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`user_id` text NOT NULL,
	`start_sec` real NOT NULL,
	`end_sec` real NOT NULL,
	`headline` text NOT NULL,
	`reason` text NOT NULL,
	`words` text NOT NULL,
	`hook` integer NOT NULL,
	`retention` integer NOT NULL,
	`story` integer NOT NULL,
	`shareability` integer NOT NULL,
	`virality` integer NOT NULL,
	`decision` text DEFAULT 'none' NOT NULL,
	`edited` integer DEFAULT false NOT NULL,
	`caption_style` text DEFAULT 'bold' NOT NULL,
	`highlight_current` integer DEFAULT true NOT NULL,
	`dim_previous` integer DEFAULT false NOT NULL,
	`framing` text DEFAULT 'blur' NOT NULL,
	`face_track` text,
	`export_key` text,
	`export_type` text,
	`exported_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `clips_project` ON `clips` (`project_id`);--> statement-breakpoint
CREATE TABLE `payouts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`campaign_id` text NOT NULL,
	`amount` real NOT NULL,
	`paid_on` text NOT NULL,
	`state` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `payouts_user` ON `payouts` (`user_id`);--> statement-breakpoint
CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`clip_id` text,
	`campaign_id` text,
	`platform` text NOT NULL,
	`url` text NOT NULL,
	`posted_on` text NOT NULL,
	`views` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `posts_user` ON `posts` (`user_id`,`posted_on`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`brief` text,
	`campaign_id` text,
	`source_name` text NOT NULL,
	`source_type` text NOT NULL,
	`source_size` integer NOT NULL,
	`upload_id` text,
	`source_ready` integer DEFAULT false NOT NULL,
	`duration_sec` real,
	`audio_chunks` integer DEFAULT 0 NOT NULL,
	`transcribed_chunks` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'uploaded' NOT NULL,
	`error` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `projects_user` ON `projects` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
