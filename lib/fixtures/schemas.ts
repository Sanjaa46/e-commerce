import { z } from "zod";

/*
 * zod schemas for every fixture in data/ (docs/04). Objects are strict, so a typo in a
 * fixture fails loudly at seed time instead of silently dropping a field.
 */

const text = z.string().trim().min(1);
export const bilingual = z.strictObject({ mn: text, en: text });
export type Bilingual = z.infer<typeof bilingual>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "expected HH:MM");
const weekday = z.number().int().min(0).max(6);
const money = z.number().int().min(0);
/** Reserved test range 9900 0001–9900 0099 (docs/04 §1). */
export const testPhone = z
  .string()
  .regex(/^990000\d{2}$/, "phones come from the reserved range 9900 0001–9900 0099")
  .refine((v) => v !== "99000000", "9900 0000 is outside the reserved range");
export const testEmail = z.string().regex(/^[a-z0-9._+-]+@example\.mn$/, "e-mails end in @example.mn");

export const COLOR_KEYS = ["CAM", "WHT", "GRY", "BLK", "BLU", "TRQ", "RED", "GRN", "PNK", "YLW"] as const;
export const colorKey = z.enum(COLOR_KEYS);
export type ColorKey = z.infer<typeof colorKey>;

export const colorsFile = z.record(
  colorKey,
  z.strictObject({ mn: text, en: text, hex: z.string().regex(/^#[0-9A-F]{6}$/) }),
);

export const categoryFixture = z.strictObject({
  slug: z.string().regex(/^[a-z0-9-]+(\/[a-z0-9-]+)?$/),
  parent: z.string().optional(),
  name: bilingual,
  description: bilingual.optional(),
  sort: z.number().int(),
  hidden: z.boolean().optional(),
});
export const categoriesFile = z.array(categoryFixture);

export const CARE_KEYS = [
  "cashmere-knit",
  "blend-knit",
  "kids-knit",
  "wool-coat",
  "blanket",
  "felt",
  "socks",
  "gift-card",
  "test",
] as const;
export const DELIVERY_KEYS = ["standard", "gift-card", "test"] as const;

export const productNotesFile = z.strictObject({
  care: z.record(z.enum(CARE_KEYS), bilingual),
  delivery: z.record(z.enum(DELIVERY_KEYS), bilingual),
});

const sizeGuide = z.enum(["women", "men", "kids", "socks", "slippers", "none"]);
const stockSpec = z
  .strictObject({
    /** Pin variants: key is `<COLOR>-<SIZECODE>`, `<COLOR>` or `<SIZECODE>`. */
    overrides: z.record(z.string(), z.number().int().min(0)).optional(),
    /** Every variant gets this quantity (the sold-out coat uses 0). */
    all: z.number().int().min(0).optional(),
    /** Stock is not counted (null). */
    untracked: z.boolean().optional(),
  })
  .refine((s) => !(s.untracked && (s.all !== undefined || s.overrides)), "untracked stock cannot be pinned");

export const productFixture = z.strictObject({
  sku: z.string().regex(/^TAL-[A-Z]-[A-Z]{2}-\d{3}$/),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: bilingual,
  description: bilingual,
  category: z.string(),
  material: bilingual,
  origin: bilingual,
  fit: bilingual.optional(),
  care: z.enum(CARE_KEYS),
  delivery: z.enum(DELIVERY_KEYS).optional(),
  gauge: z
    .string()
    .regex(/^\d{1,2}$/)
    .optional(),
  weight_g: z.number().int().positive().optional(),
  extra_specs: z.array(z.strictObject({ name: bilingual, value: bilingual })).optional(),
  price_mnt: money.positive(),
  compare_at_price_mnt: money.positive().optional(),
  status: z.enum(["active", "hidden", "draft"]),
  featured: z.number().int().min(0).max(100),
  tags: z.array(z.string().regex(/^[a-z0-9-]+$/)),
  created_days_ago: z.number().int().min(0).max(2000),
  size_guide: sizeGuide,
  options: z.strictObject({
    sizes: z.array(text).min(1).optional(),
    colors: z.array(colorKey).min(1).optional(),
    amounts: z.array(money.positive()).min(2).optional(),
  }),
  stock: stockSpec.optional(),
  images: z.number().int().min(3).max(5),
  /** 1-based image numbers whose file is deliberately missing (a 404 in feeds). */
  missing_images: z.array(z.number().int().min(1)).optional(),
  /** Review count; otherwise 2–6, chosen deterministically. */
  reviews: z.number().int().min(2).max(6).optional(),
});
export type ProductFixture = z.infer<typeof productFixture>;
export const productsFile = z.array(productFixture);

const reviewText = z.strictObject({
  rating: z.number().int().min(1).max(5),
  lang: z.enum(["mn", "en"]),
  fit: z.enum(["small", "true", "large"]).optional(),
  body: text,
});
export const REVIEW_POOLS = ["knit", "coat", "kids", "home", "accessory", "feet", "gift", "test"] as const;
export type ReviewPool = (typeof REVIEW_POOLS)[number];
export const reviewsFile = z.strictObject({
  _comment: z.string().optional(),
  authors: z.strictObject({ mn: z.array(text).min(6), en: z.array(text).min(3) }),
  pools: z.record(z.enum(REVIEW_POOLS), z.array(reviewText).min(2)),
});

export const collectionsFile = z.array(
  z.strictObject({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    tag: z.string(),
    sort: z.number().int(),
    cover: z.string(),
    name: bilingual,
    description: bilingual,
  }),
);

export const storesFile = z.array(
  z.strictObject({
    slug: z.string(),
    name: bilingual,
    address: bilingual,
    district: text,
    phone: testPhone,
    hours: z.array(z.strictObject({ days: z.array(weekday).min(1), open: clock, close: clock })).min(1),
    is_pickup: z.boolean(),
    services: z.array(z.string()),
    note: bilingual,
    sort: z.number().int(),
  }),
);

export const staffFile = z.array(
  z.strictObject({
    slug: z.string(),
    name: text,
    role: bilingual,
    shifts: z.array(z.strictObject({ days: z.array(weekday).min(1), from: clock, to: clock })).min(1),
    days_off: z.array(isoDate),
  }),
);

export const servicesFile = z.array(
  z.strictObject({
    slug: z.string(),
    name: bilingual,
    summary: bilingual,
    description: bilingual,
    minutes: z.number().int().positive(),
    pause_minutes: z.number().int().min(0),
    price_mnt: money,
    staff: z.array(z.string()).min(1),
    stores: z.array(z.string()).min(1),
    sort: z.number().int(),
  }),
);

const etaCode = z.string().regex(/^(same_day|pickup|days:\d(-\d)?)$/);
export const deliveryAreasFile = z.strictObject({
  rules: z.strictObject({ days: z.array(weekday).min(1), same_day_cutoff: clock, note: bilingual }),
  areas: z.array(
    z.strictObject({
      id: z.string().regex(/^[a-z0-9-]+$/),
      name: text,
      name_en: text,
      type: z.enum(["district", "aimag", "soum", "pickup"]),
      fee_mnt: money,
      free_from_mnt: money.positive().nullable().optional(),
      note: bilingual,
      eta: etaCode,
      aliases: z.array(text),
      cod: z.boolean(),
      store: z.string().optional(),
    }),
  ),
});

export const promoCodesFile = z.array(
  z.strictObject({
    code: z.string().regex(/^[A-Z0-9]+$/),
    kind: z.enum(["percent", "amount", "free_delivery"]),
    value: z.number().int().min(0),
    min_total_mnt: money.positive().optional(),
    first_order_only: z.boolean().optional(),
    valid_from: isoDate,
    valid_to: isoDate,
    max_uses: z.number().int().positive().optional(),
    used: z.number().int().min(0).optional(),
    description: bilingual,
  }),
);

export const calendarFile = z.strictObject({
  note: z.string().optional(),
  closed: z.array(z.strictObject({ date: isoDate, reason: bilingual })),
});

const addressFixture = z.strictObject({
  label: z.string().optional(),
  area: z.string(),
  khoroo: z.string().nullable().optional(),
  building: text,
  door: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  default: z.boolean().optional(),
});

export const customersFile = z.strictObject({
  password: z.string().min(8),
  customers: z.array(
    z.strictObject({
      // docs/03 §1.2 shows the id form: cust_ + 14 Crockford base-32 characters.
      id: z.string().regex(/^cust_[0-9A-HJKMNP-TV-Z]{14}$/),
      persona: z.string().regex(/^[a-z]+$/),
      name: text,
      email: testEmail.nullable(),
      phone: testPhone.nullable(),
      marketing_consent: z.boolean(),
      loyalty_points: z.number().int().min(0),
      locale: z.enum(["mn", "en"]),
      created_days_ago: z.number().int().min(0),
      is_admin: z.boolean().optional(),
      summary: bilingual,
      addresses: z.array(addressFixture),
      wishlist: z.array(z.string()),
    }),
  ),
});

const orderAddress = z.strictObject({
  khoroo: z.string().optional(),
  building: text,
  door: z.string().optional(),
  note: z.string().optional(),
});

export const ordersFile = z.strictObject({
  _comment: z.string().optional(),
  orders: z.array(
    z
      .strictObject({
        number: z.string().regex(/^TAL-\d{5}$/),
        placed: z.union([
          z.strictObject({ days_ago: z.number().int().min(1), at: clock }),
          z.strictObject({ hours_ago: z.number().int().min(1).max(47) }),
        ]),
        status: z.enum(["awaiting_payment", "paid", "packing", "shipped", "delivered", "cancelled", "returned"]),
        customer: z.string().optional(),
        contact: z.strictObject({ name: text, phone: testPhone, email: testEmail.optional() }).optional(),
        payment: z.enum(["qpay", "card", "transfer", "cod"]),
        payment_status: z.enum(["pending", "paid", "failed", "refunded"]).optional(),
        area: z.string(),
        address: orderAddress.optional(),
        /** Which of the customer's saved addresses (0-based); the default one otherwise. */
        address_index: z.number().int().min(0).optional(),
        promo: z.string().optional(),
        locale: z.enum(["mn", "en"]).optional(),
        lines: z.array(z.strictObject({ sku: z.string(), qty: z.number().int().positive() })).min(1),
        tracking: z
          .strictObject({
            courier_phone: testPhone,
            eta_days_from_seed: z.number().int().min(0).max(10),
            shipped_days_ago: z.number().int().min(0).optional(),
            delayed: z.boolean().optional(),
          })
          .optional(),
        payment_deadline_hours: z.number().int().positive().optional(),
        history_note: bilingual.optional(),
      })
      .refine((o) => Boolean(o.customer) !== Boolean(o.contact), "an order has either a customer or a guest contact")
      .refine((o) => o.status !== "shipped" || o.tracking, "a shipped order needs tracking"),
  ),
});

const range = z.tuple([z.number(), z.number()]).refine(([a, b]) => a <= b, "range must ascend");
export const sizeChartsFile = z.strictObject({
  women: z.strictObject({
    title: bilingual,
    columns: z.array(z.string()),
    rows: z.array(
      z.strictObject({
        size: z.string(),
        bust_cm: range,
        waist_cm: range,
        hips_cm: range,
        height_cm: range,
        weight_kg: range,
      }),
    ),
  }),
  men: z.strictObject({
    title: bilingual,
    columns: z.array(z.string()),
    rows: z.array(
      z.strictObject({ size: z.string(), chest_cm: range, waist_cm: range, height_cm: range, weight_kg: range }),
    ),
  }),
  kids: z.strictObject({
    title: bilingual,
    columns: z.array(z.string()),
    rows: z.array(z.strictObject({ size: z.string(), size_en: z.string(), height_cm: range, chest_cm: range })),
  }),
  socks: z.strictObject({
    title: bilingual,
    columns: z.array(z.string()),
    rows: z.array(z.strictObject({ size: z.string(), shoe_eu: range, foot_cm: range })),
  }),
  slippers: z.strictObject({
    title: bilingual,
    columns: z.array(z.string()),
    rows: z.array(z.strictObject({ size: z.string(), foot_cm: range })),
  }),
  how_to_measure: bilingual,
  advice: z.strictObject({
    _comment: z.string().optional(),
    relaxed_words: z.array(z.string()),
    slim_words: z.array(z.string()),
  }),
});
export type SizeCharts = z.infer<typeof sizeChartsFile>;
