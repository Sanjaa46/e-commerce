import type { OpeningHours } from "@/lib/db/schema";
import { ubIsoDate, ubParts } from "@/lib/i18n/format";

/*
 * «Одоо нээлттэй»: a store's state at a moment, in Ulaanbaatar time, honouring the
 * shop-wide closed days (Цагаан сар, stock count — docs/04 §4).
 */
export type OpenState =
  | { open: true; closesAt: string }
  | {
      open: false;
      reason: "closed_day" | "outside_hours";
      opensAt: string | null;
      opensOn: "today" | "tomorrow" | "later" | null;
    };

const toMinutes = (clock: string) => {
  const [h, m] = clock.split(":").map(Number) as [number, number];
  return h * 60 + m;
};

function slotFor(hours: OpeningHours, weekday: number) {
  return hours.find((h) => h.days.includes(weekday)) ?? null;
}

export function openState(hours: OpeningHours, closedDates: readonly string[], now: Date): OpenState {
  const p = ubParts(now);
  const today = ubIsoDate(now);
  const minutes = p.hour * 60 + p.minute;
  const slot = slotFor(hours, p.weekday);
  const closedToday = closedDates.includes(today);
  if (!closedToday && slot && minutes >= toMinutes(slot.open) && minutes < toMinutes(slot.close)) {
    return { open: true, closesAt: slot.close };
  }
  if (!closedToday && slot && minutes < toMinutes(slot.open)) {
    return { open: false, reason: "outside_hours", opensAt: slot.open, opensOn: "today" };
  }
  for (let d = 1; d <= 7; d++) {
    const next = new Date(now.getTime() + d * 86_400_000);
    const nextSlot = slotFor(hours, ubParts(next).weekday);
    if (nextSlot && !closedDates.includes(ubIsoDate(next))) {
      return {
        open: false,
        reason: closedToday ? "closed_day" : "outside_hours",
        opensAt: nextSlot.open,
        opensOn: d === 1 ? "tomorrow" : "later",
      };
    }
  }
  return { open: false, reason: closedToday ? "closed_day" : "outside_hours", opensAt: null, opensOn: null };
}

const DAY_MN = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"];
const DAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Даваа–Бямба 10:00–20:00 · Ням 11:00–18:00" */
export function hoursText(hours: OpeningHours, locale: "mn" | "en"): string {
  const names = locale === "en" ? DAY_EN : DAY_MN;
  return hours
    .map((h) => {
      const days = [...h.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      const first = names[days[0]!]!;
      const last = names[days[days.length - 1]!]!;
      const span =
        days.length === 7 ? (locale === "en" ? "Every day" : "Өдөр бүр") : days.length > 1 ? `${first}–${last}` : first;
      return `${span} ${h.open}–${h.close}`;
    })
    .join(" · ");
}
