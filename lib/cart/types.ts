/** The cart as the drawer, /cart, the header bag and the Voicollo bridge see it. */

export type CartLineView = {
  id: number;
  variantId: number;
  sku: string;
  slug: string;
  name: string;
  options: string | null;
  image: string | null;
  unitPriceMnt: number;
  compareAtMnt: number | null;
  qty: number;
  lineTotalMnt: number;
  /** null = not counted */
  stock: number | null;
  maxQty: number;
  available: boolean;
};

export type PromoView =
  | { code: string; ok: true; discountMnt: number; freeDelivery: boolean; conditions: string[] }
  | { code: string; ok: false; reason: string; minTotalMnt?: number };

export type CartView = {
  lines: CartLineView[];
  /** Items (sum of quantities). */
  count: number;
  subtotalMnt: number;
  discountMnt: number;
  /** Voicollo's `cart_value`: after discounts, before delivery, whole tugrik (docs/03 §1.3). */
  valueMnt: number;
  promo: PromoView | null;
  freeDeliveryFromMnt: number;
  toFreeDeliveryMnt: number;
};

export const FREE_DELIVERY_FROM_MNT = 150_000;
export const MAX_LINE_QTY = 10;

export const EMPTY_CART: CartView = {
  lines: [],
  count: 0,
  subtotalMnt: 0,
  discountMnt: 0,
  valueMnt: 0,
  promo: null,
  freeDeliveryFromMnt: FREE_DELIVERY_FROM_MNT,
  toFreeDeliveryMnt: FREE_DELIVERY_FROM_MNT,
};
