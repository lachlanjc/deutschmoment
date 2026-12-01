CREATE TABLE IF NOT EXISTS `entries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_email` text NOT NULL,
	`date` text NOT NULL,
	`audio_key` text NOT NULL,
	`audio_mime_type` text NOT NULL,
	`status` text DEFAULT 'uploaded' NOT NULL,
	`transcript` text,
	`corrected_text` text,
	`duration_seconds` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_entries_user_date` ON `entries` (`user_email`,`date`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `mistakes` (
	`id` text PRIMARY KEY NOT NULL,
	`entry_id` text NOT NULL,
	`user_email` text NOT NULL,
	`category` text NOT NULL,
	`original` text NOT NULL,
	`correction` text NOT NULL,
	`explanation` text NOT NULL,
	`sentence_index` integer DEFAULT 0 NOT NULL,
	`start_offset` integer DEFAULT 0 NOT NULL,
	`end_offset` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_mistakes_user_category` ON `mistakes` (`user_email`,`category`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_mistakes_entry` ON `mistakes` (`entry_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `words` (
	`id` text PRIMARY KEY NOT NULL,
	`user_email` text NOT NULL,
	`lemma` text NOT NULL,
	`german` text NOT NULL,
	`english` text NOT NULL,
	`part_of_speech` text NOT NULL,
	`gender` text,
	`plural` text,
	`verb_forms` text,
	`example` text,
	`source_entry_id` text,
	`lookup_count` integer DEFAULT 1 NOT NULL,
	`due_at` integer NOT NULL,
	`interval` integer DEFAULT 0 NOT NULL,
	`ease` real DEFAULT 2.5 NOT NULL,
	`repetitions` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`source_entry_id`) REFERENCES `entries`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_words_user_due` ON `words` (`user_email`,`due_at`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `idx_words_user_lemma` ON `words` (`user_email`,`lemma`);