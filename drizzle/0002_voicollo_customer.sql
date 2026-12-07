CREATE TABLE `voicollo_customer` (
	`id` text PRIMARY KEY NOT NULL,
	`site_customer_id` text,
	`name` text,
	`email` text,
	`phone` text,
	`raw` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`site_customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE set null
);
