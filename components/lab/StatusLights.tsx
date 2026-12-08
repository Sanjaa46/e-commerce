import { getTranslations } from "next-intl/server";
import { elapsed } from "@/lib/i18n/format";
import type { Light } from "@/lib/lab/status";

/** docs/02 §10.10's row of lights: a dot, a short state and one line on what to do. */
export async function StatusLights({ lights, now = new Date() }: { lights: Light[]; now?: Date }) {
  const t = await getTranslations("lab.status");
  const tReason = await getTranslations("lab.overview.reason");
  const ago = (at: Date | null) => {
    if (!at) return "";
    const e = elapsed(at, now);
    return t(`ago.${e.unit}`, { n: e.n });
  };
  const describe = (light: Light): { label: string; detail: string } => {
    switch (light.key) {
      case "address":
        return {
          label: t(`address.${light.state}`),
          // Behind the quick tunnel SITE_URL does not decide the address, so the advice differs.
          detail: t(
            `addressDetail.${light.state === "mismatch" && light.source === "tunnel" ? "mismatchTunnel" : light.state}`,
            {
              site: light.site,
              opened: light.opened ?? "—",
            },
          ),
        };
      case "widget":
        return {
          label: t(`widget.${light.state}`),
          detail:
            light.state === "off" && light.reason
              ? tReason(light.reason as "no_key" | "no_api_url" | "bad_api_url" | "off")
              : t(`widgetDetail.${light.state}`, { ago: ago(light.at) }),
        };
      case "origin":
        return {
          label: t(`origin.${light.state}`),
          detail: t(`originDetail.${light.state}`, { origin: light.origin }),
        };
      case "identity":
        return { label: t(`identity.${light.state}`), detail: t(`identityDetail.${light.state}`) };
      case "apiKey":
        return {
          label: t(`apiKey.${light.state}`),
          detail: t(`apiKeyDetail.${light.state}`, { status: light.status ?? "—", ago: ago(light.at) }),
        };
      case "webhookSecret":
        return { label: t(`webhookSecret.${light.state}`), detail: t(`webhookSecretDetail.${light.state}`) };
      case "lastWebhook":
        return {
          label: t(`lastWebhook.${light.state}`, { ago: ago(light.at) }),
          detail: t(`lastWebhookDetail.${light.state}`, { type: light.type ?? "?", ago: ago(light.at) }),
        };
    }
  };
  return (
    <ul className="lab-lights">
      {lights.map((light) => {
        const { label, detail } = describe(light);
        return (
          <li key={light.key} data-light={light.key} data-tone={light.tone} data-state={light.state}>
            <span className="lab-light" data-tone={light.tone} aria-hidden="true" />
            <span className="lab-lights-text">
              <strong>
                <span className="visually-hidden">{t(`tone.${light.tone}`)}: </span>
                {label}
              </strong>
              {detail ? <span className="lab-muted">{detail}</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
