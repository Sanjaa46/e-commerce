import "server-only";
import { randomBytes } from "node:crypto";
import { apiBase } from "./config";

/*
 * Sample events for /lab → Webhooks → «Тест event илгээх»: each goes through the real
 * receiver, signed with the configured secret (or a wrong one), so testers can see the
 * whole path before Voicollo is connected. The documents follow docs/03 §3–§9.
 */

export const SAMPLE_TYPES = [
  "order.created",
  "order.paid",
  "order.status_changed",
  "booking.created",
  "customer.updated",
  "conversation.handoff",
  "csat.submitted",
  "message.received",
] as const;
export type SampleType = (typeof SAMPLE_TYPES)[number];

const voicolloApp = () => apiBase(process.env.VOICOLLO_API_URL) ?? "https://api.voicollo.example";

export function sampleEnvelope(type: SampleType, now = new Date()) {
  const customer = { name: "Батболд Ганбаатар", phone: "99000012", email: "batbold@example.mn" };
  const order = {
    // Voicollo's orders are uuids (OrderOut.id), and PATCH /orders/{order_id} takes nothing else.
    id: "7c1e4b2a-9d3f-4e8a-b5c6-cb0000010001",
    number: "CB-10001",
    status: "new",
    payment_status: "unpaid",
    customer,
    items: [{ name: "Говийн ноолууран цамц", sku: "TAL-W-SW-003-CAM-M", qty: 1, price_mnt: 389000 }],
    total_mnt: 389000,
  };
  const data: Record<string, unknown> = {
    "order.created": order,
    "order.paid": { ...order, payment_status: "paid" },
    "order.status_changed": { ...order, status: "shipped", payment_status: "paid" },
    "booking.created": {
      id: "bkg_test_1001",
      number: "BK-1001",
      service: { name: "Стилистийн зөвлөгөө" },
      staff: { name: "Уянга" },
      starts_at: "2026-12-10T11:00:00+08:00",
      status: "confirmed",
      customer,
    },
    "customer.updated": { id: "cus_test_batbold", ...customer, marketing_consent: true },
    "conversation.handoff": {
      id: "conv_test_1",
      reason: "high_order_value",
      url: `${voicolloApp()}/app/conversations/conv_test_1`,
    },
    "csat.submitted": { conversation_id: "conv_test_1", rating: 5, comment: "Маш сайн тусалсан" },
    "message.received": { conversation_id: "conv_test_1", text: "Хэмжээ сонгоход туслаарай", channel: "web" },
  }[type];
  return {
    id: `evt_test_${randomBytes(6).toString("hex")}`,
    type,
    created_at: now.toISOString(),
    tenant_id: "ten_test_tal",
    data,
  };
}
