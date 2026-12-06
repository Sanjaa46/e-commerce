import { ubParts } from "@/lib/i18n/format";

/*
 * Delivery fees and days (docs/03 §11.3). One table — data/delivery-areas.json,
 * seeded into `delivery_area` — feeds checkout, the product page estimator and
 * the `get_delivery_quote` tool.
 */

export type AreaRule = {
  id: string;
  name: string;
  nameEn: string;
  type: "district" | "aimag" | "soum" | "pickup";
  feeMnt: number;
  freeFromMnt: number | null;
  eta: string;
  cashOnDelivery: boolean;
  storeSlug: string | null;
  aliases: string[];
};

export type DeliveryRules = { days: number[]; sameDayCutoff: string };

/** The goods total is after discounts; gift cards alone travel by e-mail for free. */
export function deliveryFeeFor(
  area: Pick<AreaRule, "type" | "feeMnt" | "freeFromMnt">,
  goodsTotalMnt: number,
  options: { freeDelivery?: boolean; digitalOnly?: boolean } = {},
): number {
  if (area.type === "pickup" || options.freeDelivery || options.digitalOnly) return 0;
  if (area.freeFromMnt !== null && goodsTotalMnt >= area.freeFromMnt) return 0;
  return area.feeMnt;
}

const DAY = 86_400_000;

function isoFromParts(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y, m - 1, d) + days * DAY);
  return isoFromParts(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function isWorkingDay(iso: string, rules: DeliveryRules, closed: ReadonlySet<string>) {
  return rules.days.includes(weekdayOf(iso)) && !closed.has(iso);
}

/** The n-th working day after `iso` (n ≥ 1). */
function workingDaysAfter(iso: string, n: number, rules: DeliveryRules, closed: ReadonlySet<string>): string {
  let day = iso;
  let left = n;
  for (let guard = 0; left > 0 && guard < 60; guard++) {
    day = addDays(day, 1);
    if (isWorkingDay(day, rules, closed)) left--;
  }
  return day;
}

export type DeliveryWindow = { from: string; to: string; sameDay: boolean };

/** Earliest and latest delivery (or pickup) day, as Ulaanbaatar calendar dates. */
export function deliveryWindow(
  area: Pick<AreaRule, "eta" | "type">,
  now: Date,
  rules: DeliveryRules,
  closedDates: readonly string[] = [],
): DeliveryWindow {
  const closed = new Set(closedDates);
  const p = ubParts(now);
  const today = isoFromParts(p.year, p.month, p.day);
  const [ch, cm] = rules.sameDayCutoff.split(":").map(Number) as [number, number];
  const beforeCutoff = p.hour * 60 + p.minute < ch * 60 + cm;

  if (area.eta === "same_day" || area.eta === "pickup") {
    if (beforeCutoff && isWorkingDay(today, rules, closed)) return { from: today, to: today, sameDay: true };
    const next = workingDaysAfter(today, 1, rules, closed);
    return { from: next, to: next, sameDay: false };
  }
  const match = /^days:(\d)(?:-(\d))?$/.exec(area.eta);
  const min = match ? Number(match[1]) : 1;
  const max = match?.[2] ? Number(match[2]) : min;
  // The cut-off only decides same-day delivery; "days:N" counts working days from today.
  return {
    from: workingDaysAfter(today, min, rules, closed),
    to: workingDaysAfter(today, max, rules, closed),
    sameDay: false,
  };
}

function normalizePlace(input: string): string {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[«»"'.,]/g, " ")
    .replace(/\b(дүүрэг|аймаг|сум|district|province|aimag)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Find an area by id, Mongolian or English name, or one of its aliases ("13-р хороолол", "Эрдэнэт"). */
export function matchArea<T extends AreaRule>(areas: readonly T[], query: string): T | undefined {
  const q = normalizePlace(query);
  if (!q) return undefined;
  const exact = areas.find((a) => [a.id, a.name, a.nameEn, ...a.aliases].some((n) => normalizePlace(n) === q));
  if (exact) return exact;
  return areas.find((a) =>
    [a.name, a.nameEn, ...a.aliases].some((n) => {
      const name = normalizePlace(n);
      return name.length >= 4 && (q.includes(name) || name.includes(q));
    }),
  );
}
