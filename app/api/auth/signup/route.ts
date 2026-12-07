import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { newCustomerId, normalizeEmail, parsePhone } from "@/lib/auth/identity-fields";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { authNext, withNext } from "@/lib/auth/routes";
import { contactTaken, issueSession, sessionCookie } from "@/lib/auth/session";
import { requestLocale } from "@/lib/cart/http";
import { getDb } from "@/lib/db/client";
import { customers } from "@/lib/db/schema";
import { formErrors, formOk, type FieldErrors } from "@/lib/http/form";
import { isSameOrigin } from "@/lib/http/request";
import { later } from "@/lib/http/later";
import { queueMail } from "@/lib/mail/outbox";
import { createCustomer, signupCreatesCustomer } from "@/lib/voicollo/public-api";
import { absoluteUrl } from "@/lib/site";

const form = z.object({
  name: z.string().max(200),
  phone: z.string().max(40),
  email: z.string().max(200),
  password: z.string().max(200),
  marketing: z.string().max(10).optional(),
});

/** POST /api/auth/signup — phone is required (delivery needs it), e-mail is optional. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const data = await request.formData().catch(() => null);
  const next = authNext(data?.get("next"), "/account?welcome=1");
  const back = withNext("/signup", next, "/account?welcome=1");
  const parsed = form.safeParse({
    name: data?.get("name") ?? "",
    phone: data?.get("phone") ?? "",
    email: data?.get("email") ?? "",
    password: data?.get("password") ?? "",
    marketing: data?.get("marketing") ?? undefined,
  });
  if (!parsed.success) return formErrors(request, back, { form: "invalid" });
  const input = parsed.data;

  const errors: FieldErrors = {};
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) errors.name = name ? "too_short" : "required";
  const phone = parsePhone(input.phone);
  if (!phone) errors.phone = input.phone.trim() ? "invalid" : "required";
  const email = input.email.trim() ? normalizeEmail(input.email) : null;
  if (input.email.trim() && !email) errors.email = "invalid";
  const weak = passwordProblem(input.password);
  if (weak) errors.password = weak;
  if (phone && !errors.email) {
    const taken = await contactTaken(email, phone);
    if (taken) errors[taken] = "taken";
  }
  if (Object.keys(errors).length > 0) return formErrors(request, back, errors);

  const locale = await requestLocale(request);
  const passwordHash = await hashPassword(input.password);
  const id = newCustomerId();
  try {
    await getDb()
      .insert(customers)
      .values({
        id,
        name,
        phone: phone!,
        email,
        passwordHash,
        marketingConsent: input.marketing === "on",
        preferredLocale: locale,
        createdAt: new Date(),
      });
  } catch (error) {
    // Two sign-ups racing for the same number or address: the unique index decides.
    if (String(error).includes("UNIQUE")) return formErrors(request, back, { phone: "taken" });
    throw error;
  }
  // /lab can make a new account exist in Voicollo before the person ever chats (docs/03 §9).
  if (await signupCreatesCustomer()) {
    later(() => createCustomer({ id, name, phone: phone!, email, marketingConsent: input.marketing === "on" }));
  }
  if (email) {
    const t = await getTranslations({ locale, namespace: "mail.welcome" });
    await queueMail({
      to: email,
      subject: t("subject"),
      body: t("body", { name, link: absoluteUrl("/account") }),
      kind: "welcome",
      link: absoluteUrl("/account"),
    });
  }
  return formOk(request, next, { "Set-Cookie": sessionCookie(request, await issueSession(id, passwordHash)) });
}
