import { formatDate, ubIsoDate } from "@/lib/i18n/format";
import { deliveryWindow, type AreaRule, type DeliveryRules } from "./quote";

type Translate = (key: "today" | "tomorrow" | "on" | "between", values?: Record<string, string>) => string;

/** «маргааш», «2026.12.08» or «2026.12.08 – 2026.12.10»: when an order placed now arrives. */
export function deliveryWhen(
  area: Pick<AreaRule, "eta" | "type">,
  rules: DeliveryRules,
  closed: readonly string[],
  t: Translate,
  now = new Date(),
): string {
  const win = deliveryWindow(area, now, rules, closed);
  const today = ubIsoDate(now);
  const tomorrow = ubIsoDate(new Date(now.getTime() + 86_400_000));
  const show = (iso: string) => formatDate(new Date(`${iso}T12:00:00+08:00`));
  const day = (iso: string) =>
    iso === today ? t("today") : iso === tomorrow ? t("tomorrow") : t("on", { date: show(iso) });
  return win.from === win.to ? day(win.from) : t("between", { from: show(win.from), to: show(win.to) });
}
