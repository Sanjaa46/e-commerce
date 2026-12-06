CREATE TABLE `address` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_id` text NOT NULL,
	`label` text,
	`area_id` text NOT NULL,
	`khoroo` text,
	`building` text NOT NULL,
	`door` text,
	`note` text,
	`is_default` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`area_id`) REFERENCES `delivery_area`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `address_customer_ix` ON `address` (`customer_id`);--> statement-breakpoint
CREATE TABLE `callback_request` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ticket` text NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`topic` text,
	`source` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cart_line` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`cart_id` text NOT NULL,
	`variant_id` integer NOT NULL,
	`qty` integer NOT NULL,
	`added_at` integer NOT NULL,
	FOREIGN KEY (`cart_id`) REFERENCES `cart`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variant_id`) REFERENCES `variant`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cart_line_uq` ON `cart_line` (`cart_id`,`variant_id`);--> statement-breakpoint
CREATE TABLE `cart` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_id` text,
	`promo_code` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `category` (
	`slug` text PRIMARY KEY NOT NULL,
	`parent_slug` text,
	`name_mn` text NOT NULL,
	`name_en` text NOT NULL,
	`path_mn` text NOT NULL,
	`path_en` text NOT NULL,
	`description_mn` text,
	`description_en` text,
	`sort` integer DEFAULT 0 NOT NULL,
	`hidden` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `content_override` (
	`key` text PRIMARY KEY NOT NULL,
	`body_mn` text,
	`body_en` text,
	`retired` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `context_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`cart_value` integer NOT NULL,
	`path` text NOT NULL,
	`reason` text NOT NULL,
	`widget_ready` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `customer` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text,
	`email` text,
	`password_hash` text NOT NULL,
	`marketing_consent` integer DEFAULT false NOT NULL,
	`loyalty_points` integer DEFAULT 0 NOT NULL,
	`preferred_locale` text DEFAULT 'mn' NOT NULL,
	`is_admin` integer DEFAULT false NOT NULL,
	`persona` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customer_email_uq` ON `customer` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `customer_phone_uq` ON `customer` (`phone`);--> statement-breakpoint
CREATE TABLE `delivery_area` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`name_en` text NOT NULL,
	`type` text NOT NULL,
	`fee_mnt` integer NOT NULL,
	`free_from_mnt` integer,
	`note_mn` text NOT NULL,
	`note_en` text NOT NULL,
	`eta` text NOT NULL,
	`aliases` text NOT NULL,
	`cash_on_delivery` integer NOT NULL,
	`store_slug` text,
	`sort` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `inbound_call` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`channel` text NOT NULL,
	`method` text NOT NULL,
	`path` text NOT NULL,
	`query` text,
	`status` integer NOT NULL,
	`duration_ms` integer NOT NULL,
	`auth` text,
	`signature` text,
	`user_agent` text,
	`note` text
);
--> statement-breakpoint
CREATE INDEX `inbound_call_at_ix` ON `inbound_call` (`at`);--> statement-breakpoint
CREATE TABLE `lab_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `mail_outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`to` text NOT NULL,
	`subject` text NOT NULL,
	`body_text` text NOT NULL,
	`kind` text NOT NULL,
	`order_number` text,
	`link` text
);
--> statement-breakpoint
CREATE TABLE `order_event` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL,
	`status` text NOT NULL,
	`note_mn` text,
	`note_en` text,
	`at` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `order`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `order_event_order_ix` ON `order_event` (`order_id`);--> statement-breakpoint
CREATE TABLE `order_line` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL,
	`variant_id` integer,
	`product_id` integer,
	`sku` text NOT NULL,
	`name_mn` text NOT NULL,
	`name_en` text NOT NULL,
	`options_mn` text,
	`options_en` text,
	`qty` integer NOT NULL,
	`unit_price` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `order`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variant_id`) REFERENCES `variant`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `order_line_order_ix` ON `order_line` (`order_id`);--> statement-breakpoint
CREATE TABLE `order` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`number` text NOT NULL,
	`customer_id` text,
	`contact_name` text NOT NULL,
	`contact_phone` text NOT NULL,
	`contact_email` text,
	`status` text NOT NULL,
	`delivery_type` text NOT NULL,
	`delivery_area_id` text NOT NULL,
	`delivery_address` text,
	`delivery_fee` integer NOT NULL,
	`payment_method` text NOT NULL,
	`promo_code` text,
	`subtotal` integer NOT NULL,
	`discount` integer NOT NULL,
	`total` integer NOT NULL,
	`tracking` text,
	`payment_deadline` integer,
	`locale` text DEFAULT 'mn' NOT NULL,
	`note` text,
	`placed_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`delivery_area_id`) REFERENCES `delivery_area`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `order_number_uq` ON `order` (`number`);--> statement-breakpoint
CREATE INDEX `order_customer_ix` ON `order` (`customer_id`);--> statement-breakpoint
CREATE INDEX `order_phone_ix` ON `order` (`contact_phone`);--> statement-breakpoint
CREATE TABLE `outbound_call` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`kind` text NOT NULL,
	`method` text NOT NULL,
	`url` text NOT NULL,
	`request_headers` text,
	`request_body` text,
	`status` integer,
	`duration_ms` integer,
	`response_body` text,
	`error` text,
	`signature` text,
	`note` text
);
--> statement-breakpoint
CREATE TABLE `password_reset_token` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `payment` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL,
	`method` text NOT NULL,
	`status` text NOT NULL,
	`reference` text NOT NULL,
	`amount` integer NOT NULL,
	`card_last4` text,
	`receipt_path` text,
	`failure_reason` text,
	`meta` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `order`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `payment_order_ix` ON `payment` (`order_id`);--> statement-breakpoint
CREATE TABLE `product_image` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`path` text NOT NULL,
	`kind` text NOT NULL,
	`alt_mn` text NOT NULL,
	`alt_en` text NOT NULL,
	`sort` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `image_product_ix` ON `product_image` (`product_id`);--> statement-breakpoint
CREATE TABLE `product` (
	`id` integer PRIMARY KEY NOT NULL,
	`sku` text NOT NULL,
	`slug` text NOT NULL,
	`name_mn` text NOT NULL,
	`name_en` text NOT NULL,
	`description_mn` text NOT NULL,
	`description_en` text NOT NULL,
	`brand` text NOT NULL,
	`category_slug` text NOT NULL,
	`material_mn` text NOT NULL,
	`material_en` text NOT NULL,
	`origin_mn` text NOT NULL,
	`origin_en` text NOT NULL,
	`fit_mn` text,
	`fit_en` text,
	`care_mn` text NOT NULL,
	`care_en` text NOT NULL,
	`delivery_note_mn` text NOT NULL,
	`delivery_note_en` text NOT NULL,
	`specs` text NOT NULL,
	`price_mnt` integer NOT NULL,
	`compare_at_price_mnt` integer,
	`status` text NOT NULL,
	`featured` integer DEFAULT 0 NOT NULL,
	`tags` text NOT NULL,
	`size_guide` text NOT NULL,
	`option_axes` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`category_slug`) REFERENCES `category`(`slug`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_sku_uq` ON `product` (`sku`);--> statement-breakpoint
CREATE UNIQUE INDEX `product_slug_uq` ON `product` (`slug`);--> statement-breakpoint
CREATE INDEX `product_category_ix` ON `product` (`category_slug`);--> statement-breakpoint
CREATE TABLE `promo_code` (
	`code` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`value` integer NOT NULL,
	`min_total_mnt` integer,
	`first_order_only` integer DEFAULT false NOT NULL,
	`valid_from` integer NOT NULL,
	`valid_to` integer NOT NULL,
	`max_uses` integer,
	`used` integer DEFAULT 0 NOT NULL,
	`description_mn` text NOT NULL,
	`description_en` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `review` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`author` text NOT NULL,
	`rating` integer NOT NULL,
	`body` text NOT NULL,
	`lang` text NOT NULL,
	`fit` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `review_product_ix` ON `review` (`product_id`);--> statement-breakpoint
CREATE TABLE `service` (
	`slug` text PRIMARY KEY NOT NULL,
	`name_mn` text NOT NULL,
	`name_en` text NOT NULL,
	`summary_mn` text NOT NULL,
	`summary_en` text NOT NULL,
	`description_mn` text NOT NULL,
	`description_en` text NOT NULL,
	`minutes` integer NOT NULL,
	`pause_minutes` integer NOT NULL,
	`price_mnt` integer NOT NULL,
	`staff` text NOT NULL,
	`stores` text NOT NULL,
	`sort` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sms_outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`to` text NOT NULL,
	`text` text NOT NULL,
	`order_ref` text,
	`source` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `staff` (
	`slug` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`role_mn` text NOT NULL,
	`role_en` text NOT NULL,
	`shifts` text NOT NULL,
	`days_off` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `store_stock` (
	`variant_id` integer NOT NULL,
	`store_slug` text NOT NULL,
	`qty` integer NOT NULL,
	PRIMARY KEY(`variant_id`, `store_slug`),
	FOREIGN KEY (`variant_id`) REFERENCES `variant`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`store_slug`) REFERENCES `store`(`slug`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `store` (
	`slug` text PRIMARY KEY NOT NULL,
	`name_mn` text NOT NULL,
	`name_en` text NOT NULL,
	`address_mn` text NOT NULL,
	`address_en` text NOT NULL,
	`district` text NOT NULL,
	`phone` text NOT NULL,
	`hours` text NOT NULL,
	`closed_dates` text NOT NULL,
	`is_pickup` integer NOT NULL,
	`services` text NOT NULL,
	`note_mn` text NOT NULL,
	`note_en` text NOT NULL,
	`sort` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tool_call` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`tool` text NOT NULL,
	`method` text NOT NULL,
	`path` text NOT NULL,
	`params` text,
	`status` integer NOT NULL,
	`duration_ms` integer NOT NULL,
	`auth` text NOT NULL,
	`response_bytes` integer,
	`response_preview` text
);
--> statement-breakpoint
CREATE TABLE `variant` (
	`id` integer PRIMARY KEY NOT NULL,
	`sku` text NOT NULL,
	`product_id` integer NOT NULL,
	`size` text,
	`color_key` text,
	`color_mn` text,
	`color_en` text,
	`color_hex` text,
	`amount_label` text,
	`price_mnt` integer,
	`stock` integer,
	`sort` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `variant_sku_uq` ON `variant` (`sku`);--> statement-breakpoint
CREATE INDEX `variant_product_ix` ON `variant` (`product_id`);--> statement-breakpoint
CREATE TABLE `visit` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` integer NOT NULL,
	`path` text NOT NULL,
	`utm_source` text,
	`utm_medium` text,
	`utm_campaign` text,
	`utm_content` text
);
--> statement-breakpoint
CREATE TABLE `voicollo_booking` (
	`id` text PRIMARY KEY NOT NULL,
	`number` text,
	`service` text,
	`staff` text,
	`starts_at` text,
	`status` text,
	`customer_name` text,
	`customer_phone` text,
	`raw` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `voicollo_event` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`event_id` text,
	`type` text,
	`tenant_id` text,
	`event_created_at` text,
	`received_at` integer NOT NULL,
	`signature` text NOT NULL,
	`signature_reason` text,
	`skew_seconds` integer,
	`duplicate` integer DEFAULT false NOT NULL,
	`response_status` integer NOT NULL,
	`injected` text,
	`payload` text,
	`processed_at` integer,
	`process_error` text
);
--> statement-breakpoint
CREATE INDEX `voicollo_event_id_ix` ON `voicollo_event` (`event_id`);--> statement-breakpoint
CREATE TABLE `voicollo_order` (
	`id` text PRIMARY KEY NOT NULL,
	`number` text,
	`status` text,
	`payment_status` text,
	`customer_name` text,
	`customer_phone` text,
	`total_mnt` integer,
	`items` text,
	`raw` text NOT NULL,
	`last_event` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `wishlist_item` (
	`customer_id` text NOT NULL,
	`product_id` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`customer_id`, `product_id`),
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON UPDATE no action ON DELETE cascade
);
