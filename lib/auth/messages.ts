import { getTranslations } from "next-intl/server";

/** Every error text an account form can show, keyed `field.code` or `code` (components/forms/AuthForm). */
export async function authErrorMessages(extra: string[] = []): Promise<Record<string, string>> {
  const t = await getTranslations("auth.errors");
  const keys = [
    "form.invalid",
    "form.expired",
    "form.network",
    "form.unknown",
    "required",
    "name.too_short",
    "phone.invalid",
    "phone.taken",
    "email.invalid",
    "email.taken",
    "identifier.invalid",
    "too_short",
    "needs_letter_and_digit",
    "invalid",
    ...extra,
  ];
  // next-intl keys cannot contain dots, so the messages use underscores.
  return Object.fromEntries([...new Set(keys)].map((k) => [k, t(k.replace(".", "__"))]));
}
