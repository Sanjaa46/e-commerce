import { getTranslations } from "next-intl/server";
import type { OpeningHours } from "@/lib/db/schema";
import { openState } from "@/lib/stores/hours";

/** «Одоо нээлттэй · 20:00 хүртэл», computed per request in Ulaanbaatar time. */
export async function OpenBadge({
  hours,
  closedDates,
  now = new Date(),
}: {
  hours: OpeningHours;
  closedDates: string[];
  now?: Date;
}) {
  const t = await getTranslations("store");
  const state = openState(hours, closedDates, now);
  if (state.open) {
    return (
      <p className="open-state" data-open="">
        <span className="lab-light" data-tone="ok" aria-hidden="true" />
        {t("openNow", { time: state.closesAt })}
      </p>
    );
  }
  const text =
    state.reason === "closed_day" && state.opensOn !== "tomorrow"
      ? t("closedDay")
      : state.opensOn === "today"
        ? t("opensToday", { time: state.opensAt ?? "" })
        : state.opensOn === "tomorrow"
          ? t("opensTomorrow", { time: state.opensAt ?? "" })
          : state.opensAt
            ? t("opensLater", { time: state.opensAt })
            : t("closedNow");
  return (
    <p className="open-state">
      <span className="lab-light" data-tone="idle" aria-hidden="true" />
      {text}
    </p>
  );
}
