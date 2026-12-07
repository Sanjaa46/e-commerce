import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/*
 * docs/04 §2. Money is whole tugrik (integer). Time is stored in UTC (ms) and shown in
 * Ulaanbaatar time. Bilingual text is stored as `<field>_mn` / `<field>_en` columns.
 */

const createdAt = () => integer("created_at", { mode: "timestamp_ms" }).notNull();
const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();

export type Spec = { name: { mn: string; en: string }; value: { mn: string; en: string } };
export type OpeningHours = { days: number[]; open: string; close: string }[];
export type StaffShift = { days: number[]; from: string; to: string }[];

// ───────────────────────────── Catalog ─────────────────────────────

export const categories = sqliteTable("category", {
  slug: text("slug").primaryKey(),
  parentSlug: text("parent_slug"),
  nameMn: text("name_mn").notNull(),
  nameEn: text("name_en").notNull(),
  pathMn: text("path_mn").notNull(),
  pathEn: text("path_en").notNull(),
  descriptionMn: text("description_mn"),
  descriptionEn: text("description_en"),
  sort: integer("sort").notNull().default(0),
  hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
});

export const products = sqliteTable(
  "product",
  {
    id: integer("id").primaryKey(),
    sku: text("sku").notNull(),
    slug: text("slug").notNull(),
    nameMn: text("name_mn").notNull(),
    nameEn: text("name_en").notNull(),
    descriptionMn: text("description_mn").notNull(),
    descriptionEn: text("description_en").notNull(),
    brand: text("brand").notNull(),
    categorySlug: text("category_slug")
      .notNull()
      .references(() => categories.slug),
    materialMn: text("material_mn").notNull(),
    materialEn: text("material_en").notNull(),
    originMn: text("origin_mn").notNull(),
    originEn: text("origin_en").notNull(),
    fitMn: text("fit_mn"),
    fitEn: text("fit_en"),
    careMn: text("care_mn").notNull(),
    careEn: text("care_en").notNull(),
    deliveryNoteMn: text("delivery_note_mn").notNull(),
    deliveryNoteEn: text("delivery_note_en").notNull(),
    specs: json<Spec[]>("specs").notNull(),
    priceMnt: integer("price_mnt").notNull(),
    compareAtPriceMnt: integer("compare_at_price_mnt"),
    status: text("status", { enum: ["active", "hidden", "draft"] }).notNull(),
    featured: integer("featured").notNull().default(0),
    tags: json<string[]>("tags").notNull(),
    sizeGuide: text("size_guide", { enum: ["women", "men", "kids", "socks", "slippers", "none"] }).notNull(),
    optionAxes: json<("size" | "color" | "amount")[]>("option_axes").notNull(),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("product_sku_uq").on(t.sku),
    uniqueIndex("product_slug_uq").on(t.slug),
    index("product_category_ix").on(t.categorySlug),
  ],
);

export const variants = sqliteTable(
  "variant",
  {
    id: integer("id").primaryKey(),
    sku: text("sku").notNull(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    size: text("size"),
    colorKey: text("color_key"),
    colorMn: text("color_mn"),
    colorEn: text("color_en"),
    colorHex: text("color_hex"),
    amountLabel: text("amount_label"),
    /** null = the product's price */
    priceMnt: integer("price_mnt"),
    /** null = stock not counted */
    stock: integer("stock"),
    sort: integer("sort").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("variant_sku_uq").on(t.sku), index("variant_product_ix").on(t.productId)],
);

export const productImages = sqliteTable(
  "product_image",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Path under the site, e.g. /media/products/TAL-W-SW-003-1.jpg — made absolute with SITE_URL */
    path: text("path").notNull(),
    kind: text("kind", { enum: ["front", "detail", "body", "folded", "swatch"] }).notNull(),
    altMn: text("alt_mn").notNull(),
    altEn: text("alt_en").notNull(),
    sort: integer("sort").notNull(),
  },
  (t) => [index("image_product_ix").on(t.productId)],
);

export const reviews = sqliteTable(
  "review",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    author: text("author").notNull(),
    rating: integer("rating").notNull(),
    body: text("body").notNull(),
    lang: text("lang", { enum: ["mn", "en"] }).notNull(),
    fit: text("fit", { enum: ["small", "true", "large"] }),
    createdAt: createdAt(),
  },
  (t) => [index("review_product_ix").on(t.productId)],
);

// ───────────────────────────── Stores, services, delivery ─────────────────────────────

export const stores = sqliteTable("store", {
  slug: text("slug").primaryKey(),
  nameMn: text("name_mn").notNull(),
  nameEn: text("name_en").notNull(),
  addressMn: text("address_mn").notNull(),
  addressEn: text("address_en").notNull(),
  district: text("district").notNull(),
  phone: text("phone").notNull(),
  hours: json<OpeningHours>("hours").notNull(),
  closedDates: json<string[]>("closed_dates").notNull(),
  isPickup: integer("is_pickup", { mode: "boolean" }).notNull(),
  services: json<string[]>("services").notNull(),
  noteMn: text("note_mn").notNull(),
  noteEn: text("note_en").notNull(),
  sort: integer("sort").notNull(),
});

export const storeStock = sqliteTable(
  "store_stock",
  {
    variantId: integer("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    storeSlug: text("store_slug")
      .notNull()
      .references(() => stores.slug, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
  },
  (t) => [primaryKey({ columns: [t.variantId, t.storeSlug] })],
);

export const staff = sqliteTable("staff", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  roleMn: text("role_mn").notNull(),
  roleEn: text("role_en").notNull(),
  shifts: json<StaffShift>("shifts").notNull(),
  daysOff: json<string[]>("days_off").notNull(),
});

export const services = sqliteTable("service", {
  slug: text("slug").primaryKey(),
  nameMn: text("name_mn").notNull(),
  nameEn: text("name_en").notNull(),
  summaryMn: text("summary_mn").notNull(),
  summaryEn: text("summary_en").notNull(),
  descriptionMn: text("description_mn").notNull(),
  descriptionEn: text("description_en").notNull(),
  minutes: integer("minutes").notNull(),
  pauseMinutes: integer("pause_minutes").notNull(),
  priceMnt: integer("price_mnt").notNull(),
  staff: json<string[]>("staff").notNull(),
  stores: json<string[]>("stores").notNull(),
  sort: integer("sort").notNull(),
});

export const deliveryAreas = sqliteTable("delivery_area", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  nameEn: text("name_en").notNull(),
  type: text("type", { enum: ["district", "aimag", "soum", "pickup"] }).notNull(),
  feeMnt: integer("fee_mnt").notNull(),
  freeFromMnt: integer("free_from_mnt"),
  noteMn: text("note_mn").notNull(),
  noteEn: text("note_en").notNull(),
  eta: text("eta").notNull(),
  aliases: json<string[]>("aliases").notNull(),
  cashOnDelivery: integer("cash_on_delivery", { mode: "boolean" }).notNull(),
  storeSlug: text("store_slug"),
  sort: integer("sort").notNull(),
});

export const promoCodes = sqliteTable("promo_code", {
  code: text("code").primaryKey(),
  kind: text("kind", { enum: ["percent", "amount", "free_delivery"] }).notNull(),
  value: integer("value").notNull(),
  minTotalMnt: integer("min_total_mnt"),
  firstOrderOnly: integer("first_order_only", { mode: "boolean" }).notNull().default(false),
  validFrom: integer("valid_from", { mode: "timestamp_ms" }).notNull(),
  validTo: integer("valid_to", { mode: "timestamp_ms" }).notNull(),
  maxUses: integer("max_uses"),
  used: integer("used").notNull().default(0),
  descriptionMn: text("description_mn").notNull(),
  descriptionEn: text("description_en").notNull(),
});

// ───────────────────────────── Customers ─────────────────────────────

export const customers = sqliteTable(
  "customer",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    passwordHash: text("password_hash").notNull(),
    marketingConsent: integer("marketing_consent", { mode: "boolean" }).notNull().default(false),
    loyaltyPoints: integer("loyalty_points").notNull().default(0),
    preferredLocale: text("preferred_locale", { enum: ["mn", "en"] })
      .notNull()
      .default("mn"),
    isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
    persona: text("persona"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("customer_email_uq").on(t.email), uniqueIndex("customer_phone_uq").on(t.phone)],
);

export const addresses = sqliteTable(
  "address",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    label: text("label"),
    areaId: text("area_id")
      .notNull()
      .references(() => deliveryAreas.id),
    khoroo: text("khoroo"),
    building: text("building").notNull(),
    door: text("door"),
    note: text("note"),
    isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [index("address_customer_ix").on(t.customerId)],
);

export const wishlistItems = sqliteTable(
  "wishlist_item",
  {
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.customerId, t.productId] })],
);

export const passwordResetTokens = sqliteTable("password_reset_token", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

// ───────────────────────────── Cart and orders ─────────────────────────────

export const carts = sqliteTable("cart", {
  id: text("id").primaryKey(),
  customerId: text("customer_id").references(() => customers.id, { onDelete: "set null" }),
  promoCode: text("promo_code"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const cartLines = sqliteTable(
  "cart_line",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cartId: text("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: integer("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
    addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("cart_line_uq").on(t.cartId, t.variantId)],
);

export const ORDER_STATUSES = [
  "awaiting_payment",
  "paid",
  "packing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const PAYMENT_METHODS = ["qpay", "card", "transfer", "cod"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type DeliveryAddress = { khoroo?: string | null; building: string; door?: string | null; note?: string | null };
export type Tracking = { courierPhone?: string; eta?: string; delayed?: boolean; carrier?: string; code?: string };

export const orders = sqliteTable(
  "order",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    number: text("number").notNull(),
    customerId: text("customer_id").references(() => customers.id, { onDelete: "set null" }),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone").notNull(),
    contactEmail: text("contact_email"),
    status: text("status", { enum: ORDER_STATUSES }).notNull(),
    deliveryType: text("delivery_type", { enum: ["delivery", "pickup"] }).notNull(),
    deliveryAreaId: text("delivery_area_id")
      .notNull()
      .references(() => deliveryAreas.id),
    deliveryAddress: json<DeliveryAddress | null>("delivery_address"),
    deliveryFee: integer("delivery_fee").notNull(),
    paymentMethod: text("payment_method", { enum: PAYMENT_METHODS }).notNull(),
    promoCode: text("promo_code"),
    subtotal: integer("subtotal").notNull(),
    discount: integer("discount").notNull(),
    total: integer("total").notNull(),
    tracking: json<Tracking | null>("tracking"),
    paymentDeadline: integer("payment_deadline", { mode: "timestamp_ms" }),
    locale: text("locale", { enum: ["mn", "en"] })
      .notNull()
      .default("mn"),
    note: text("note"),
    placedAt: integer("placed_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("order_number_uq").on(t.number),
    index("order_customer_ix").on(t.customerId),
    index("order_phone_ix").on(t.contactPhone),
  ],
);

export const orderLines = sqliteTable(
  "order_line",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: integer("variant_id").references(() => variants.id, { onDelete: "set null" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    sku: text("sku").notNull(),
    nameMn: text("name_mn").notNull(),
    nameEn: text("name_en").notNull(),
    optionsMn: text("options_mn"),
    optionsEn: text("options_en"),
    qty: integer("qty").notNull(),
    unitPrice: integer("unit_price").notNull(),
  },
  (t) => [index("order_line_order_ix").on(t.orderId)],
);

export const payments = sqliteTable(
  "payment",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    method: text("method", { enum: PAYMENT_METHODS }).notNull(),
    status: text("status", { enum: ["pending", "paid", "failed", "refunded"] }).notNull(),
    reference: text("reference").notNull(),
    amount: integer("amount").notNull(),
    cardLast4: text("card_last4"),
    receiptPath: text("receipt_path"),
    failureReason: text("failure_reason"),
    meta: json<Record<string, unknown>>("meta"),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("payment_order_ix").on(t.orderId)],
);

export const orderEvents = sqliteTable(
  "order_event",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    noteMn: text("note_mn"),
    noteEn: text("note_en"),
    at: integer("at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("order_event_order_ix").on(t.orderId)],
);

export const callbackRequests = sqliteTable("callback_request", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ticket: text("ticket").notNull(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  topic: text("topic"),
  source: text("source").notNull(),
  createdAt: createdAt(),
});

// ───────────────────────────── Test-only tables (docs/04 §2) ─────────────────────────────

export const voicolloEvents = sqliteTable(
  "voicollo_event",
  {
    seq: integer("seq").primaryKey({ autoIncrement: true }),
    eventId: text("event_id"),
    type: text("type"),
    tenantId: text("tenant_id"),
    eventCreatedAt: text("event_created_at"),
    receivedAt: integer("received_at", { mode: "timestamp_ms" }).notNull(),
    signature: text("signature", { enum: ["valid", "invalid", "stale", "missing", "unconfigured"] }).notNull(),
    signatureReason: text("signature_reason"),
    skewSeconds: integer("skew_seconds"),
    duplicate: integer("duplicate", { mode: "boolean" }).notNull().default(false),
    responseStatus: integer("response_status").notNull(),
    injected: text("injected"),
    payload: text("payload"),
    processedAt: integer("processed_at", { mode: "timestamp_ms" }),
    processError: text("process_error"),
  },
  (t) => [index("voicollo_event_id_ix").on(t.eventId)],
);

export const outboundCalls = sqliteTable("outbound_call", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
  kind: text("kind").notNull(),
  method: text("method").notNull(),
  url: text("url").notNull(),
  requestHeaders: text("request_headers"),
  requestBody: text("request_body"),
  status: integer("status"),
  durationMs: integer("duration_ms"),
  responseBody: text("response_body"),
  error: text("error"),
  signature: text("signature"),
  note: text("note"),
});

export const inboundCalls = sqliteTable(
  "inbound_call",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: integer("at", { mode: "timestamp_ms" }).notNull(),
    channel: text("channel").notNull(),
    method: text("method").notNull(),
    path: text("path").notNull(),
    query: text("query"),
    status: integer("status").notNull(),
    durationMs: integer("duration_ms").notNull(),
    auth: text("auth"),
    signature: text("signature"),
    userAgent: text("user_agent"),
    note: text("note"),
  },
  (t) => [index("inbound_call_at_ix").on(t.at)],
);

export const toolCalls = sqliteTable("tool_call", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
  tool: text("tool").notNull(),
  method: text("method").notNull(),
  path: text("path").notNull(),
  params: text("params"),
  status: integer("status").notNull(),
  durationMs: integer("duration_ms").notNull(),
  auth: text("auth").notNull(),
  responseBytes: integer("response_bytes"),
  responsePreview: text("response_preview"),
});

export const mailOutbox = sqliteTable("mail_outbox", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  bodyText: text("body_text").notNull(),
  kind: text("kind").notNull(),
  orderNumber: text("order_number"),
  link: text("link"),
});

export const smsOutbox = sqliteTable("sms_outbox", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
  to: text("to").notNull(),
  text: text("text").notNull(),
  orderRef: text("order_ref"),
  source: text("source").notNull(),
});

export const visits = sqliteTable("visit", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
  path: text("path").notNull(),
  utmSource: text("utm_source"),
  utmMedium: text("utm_medium"),
  utmCampaign: text("utm_campaign"),
  utmContent: text("utm_content"),
});

export const contextLogs = sqliteTable("context_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
  cartValue: integer("cart_value").notNull(),
  path: text("path").notNull(),
  reason: text("reason").notNull(),
  widgetReady: integer("widget_ready", { mode: "boolean" }).notNull(),
  /** The `sub` of the identity token the page carried (a site customer id), or null. */
  identity: text("identity"),
});

export const voicolloOrders = sqliteTable("voicollo_order", {
  id: text("id").primaryKey(),
  number: text("number"),
  status: text("status"),
  paymentStatus: text("payment_status"),
  customerName: text("customer_name"),
  customerPhone: text("customer_phone"),
  totalMnt: integer("total_mnt"),
  items: text("items"),
  raw: text("raw").notNull(),
  lastEvent: text("last_event").notNull(),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const voicolloBookings = sqliteTable("voicollo_booking", {
  id: text("id").primaryKey(),
  number: text("number"),
  service: text("service"),
  staff: text("staff"),
  startsAt: text("starts_at"),
  status: text("status"),
  customerName: text("customer_name"),
  customerPhone: text("customer_phone"),
  raw: text("raw").notNull(),
  createdAt: createdAt(),
});

/** Voicollo's customers as `customer.updated` reports them, linked to a site account by e-mail or phone (docs/03 §5). */
export const voicolloCustomers = sqliteTable("voicollo_customer", {
  id: text("id").primaryKey(),
  siteCustomerId: text("site_customer_id").references(() => customers.id, { onDelete: "set null" }),
  name: text("name"),
  email: text("email"),
  phone: text("phone"),
  raw: text("raw").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const labSettings = sqliteTable("lab_setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const contentOverrides = sqliteTable("content_override", {
  key: text("key").primaryKey(),
  bodyMn: text("body_mn"),
  bodyEn: text("body_en"),
  retired: integer("retired", { mode: "boolean" }).notNull().default(false),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const now = sql`(unixepoch() * 1000)`;
