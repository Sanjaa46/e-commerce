import { getTranslations } from "next-intl/server";

/**
 * A form's error texts for components/forms/AuthForm, keyed `field.code` or `code`.
 * next-intl keys cannot contain dots, so the messages spell them `field__code`.
 */
export async function formMessages(namespace: "pay" | "track"): Promise<Record<string, string>> {
  const t = await getTranslations(namespace);
  const raw = t.raw("errors") as Record<string, string>;
  return Object.fromEntries(Object.entries(raw).map(([key, text]) => [key.replace("__", "."), text]));
}
