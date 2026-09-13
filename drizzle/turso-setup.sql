CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);


CREATE INDEX `account_userId_idx` ON `account` (`user_id`);

CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);


CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);

CREATE INDEX `session_userId_idx` ON `session` (`user_id`);

CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);


CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);

CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);


CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);

CREATE TABLE `books` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`author` text DEFAULT '' NOT NULL,
  `status` text DEFAULT 'want-to-read' NOT NULL,
  `ownership` text,
  `loan_name` text,
  `loan_date` integer,
  `loan_return_by` integer,
  `genre` text DEFAULT '' NOT NULL,
	`total_pages` integer DEFAULT 0 NOT NULL,
	`current_page` integer DEFAULT 0 NOT NULL,
	`added_at` text DEFAULT '' NOT NULL,
	`added_order` real DEFAULT 0 NOT NULL,
	`finished_month` integer,
	`cover_url` text,
	`publish_year` integer,
	`details` text,
	`cover` text DEFAULT '{}' NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);


CREATE INDEX `idx_books_user_updated` ON `books` (`user_id`,`updated_at`);

CREATE INDEX `idx_books_user_status` ON `books` (`user_id`,`status`);

CREATE TABLE `reading_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`book_id` text NOT NULL,
	`from_page` integer DEFAULT 0 NOT NULL,
	`to_page` integer DEFAULT 0 NOT NULL,
	`pages` integer DEFAULT 0 NOT NULL,
	`minutes` real DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE cascade
);


CREATE INDEX `idx_sessions_user_book` ON `reading_sessions` (`user_id`,`book_id`);

CREATE INDEX `idx_sessions_user_updated` ON `reading_sessions` (`user_id`,`updated_at`);