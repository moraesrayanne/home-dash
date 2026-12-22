ALTER TABLE `photos` ADD `content_hash` text;--> statement-breakpoint
CREATE UNIQUE INDEX `photos_content_hash_unique` ON `photos` (`content_hash`);