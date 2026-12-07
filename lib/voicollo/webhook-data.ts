/*
 * Reading Voicollo's documents out of webhook envelopes (docs/03 §5: `data` is the
 * same document the public API returns). Each field is taken from the first key that
 * carries it, so a renamed field degrades to "unknown" rather than an error.
 */

type Doc = Record<string, unknown>;

export function get(doc: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>((at, key) => (at && typeof at === "object" ? (at as Doc)[key] : undefined), doc);
}

function first(doc: unknown, ...paths: string[]): unknown {
  for (const p of paths) {
    const value = get(doc, p);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

const text = (value: unknown): string | null =>
  typeof value === "string" ? value.trim().slice(0, 300) || null : typeof value === "number" ? String(value) : null;
const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.round(value)
    : typeof value === "string" && /^\d+(\.\d+)?$/.test(value)
      ? Math.round(Number(value))
      : null;

function itemsSummary(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const parts = value.map((item) => {
    const name = text(first(item, "name", "title", "product.name", "sku")) ?? "?";
    const qty = amount(first(item, "qty", "quantity")) ?? 1;
    return `${name} × ${qty}`;
  });
  return parts.join("; ").slice(0, 500) || null;
}

export function orderMirror(data: Doc) {
  return {
    id: text(first(data, "id")),
    number: text(first(data, "number", "order_number")),
    status: text(first(data, "status")),
    paymentStatus: text(first(data, "payment_status", "payment.status")),
    customerName: text(first(data, "customer.name", "customer_name")),
    customerPhone: text(first(data, "customer.phone", "customer_phone")),
    totalMnt: amount(first(data, "total_mnt", "totals.total_mnt", "total", "totals.total")),
    items: itemsSummary(first(data, "items", "lines")),
  };
}

export function bookingMirror(data: Doc) {
  return {
    id: text(first(data, "id")),
    number: text(first(data, "number", "booking_number")),
    service: text(first(data, "service.name", "service_name", "service")),
    staff: text(first(data, "staff.name", "staff_name", "staff")),
    startsAt: text(first(data, "starts_at", "start_at", "start")),
    status: text(first(data, "status")),
    customerName: text(first(data, "customer.name", "customer_name")),
    customerPhone: text(first(data, "customer.phone", "customer_phone")),
  };
}

export function customerMirror(data: Doc) {
  return {
    id: text(first(data, "id")),
    name: text(first(data, "name", "full_name")),
    email: text(first(data, "email")),
    phone: text(first(data, "phone")),
  };
}

/** csat.submitted: the rating as a number, if there is one. */
export function csatRating(data: Doc): number | null {
  return amount(first(data, "rating", "score", "csat.rating"));
}

/** conversation.handoff: a link to the conversation in Voicollo, https only. */
export function handoffLink(data: Doc): string | null {
  const link = text(first(data, "url", "conversation_url", "link", "conversation.url"));
  return link && /^https:\/\//.test(link) ? link : null;
}

/** A short reference for an event list ("CB-10007", "BK-2041", a conversation id). */
export function eventRef(type: string | null, data: Doc): string | null {
  if (!type) return null;
  if (type.startsWith("order.")) return orderMirror(data).number ?? orderMirror(data).id;
  if (type.startsWith("booking.")) return bookingMirror(data).number ?? bookingMirror(data).id;
  if (type.startsWith("customer.")) return customerMirror(data).name ?? customerMirror(data).id;
  if (type === "csat.submitted") {
    const rating = csatRating(data);
    return rating === null ? null : `${rating}/5`;
  }
  return text(first(data, "conversation_id", "conversation.id", "id"));
}
