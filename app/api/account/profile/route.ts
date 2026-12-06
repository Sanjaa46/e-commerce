import { and, eq, ne, or } from "drizzle-orm";
import { z } from "zod";
import { normalizeEmail, parsePhone } from "@/lib/auth/identity-fields";
import { currentCustomer } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { customers } from "@/lib/db/schema";
import { formErrors, formOk, type FieldErrors } from "@/lib/http/form";
import { isSameOrigin, seeOther } from "@/lib/http/request";

const form = z.object({
  name: z.string().max(200),
  phone: z.string().max(40),
  email: z.string().max(200),
  marketing: z.string().max(10).optional(),
  locale: z.enum(["mn", "en"]),
});

/** POST /api/account/profile — name, contacts, marketing consent and the language of messages. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const customer = await currentCustomer();
  if (!customer) return seeOther("/login?next=%2Faccount%2Fprofile");
  const data = await request.formData().catch(() => null);
  const back = "/account/profile?section=profile";
  const parsed = form.safeParse({
    name: data?.get("name") ?? "",
    phone: data?.get("phone") ?? "",
    email: data?.get("email") ?? "",
    marketing: data?.get("marketing") ?? undefined,
    locale: data?.get("locale") ?? "mn",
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
  const db = getDb();
  if (phone && !errors.email) {
    const clash = await db
      .select({ phone: customers.phone, email: customers.email })
      .from(customers)
      .where(
        and(
          ne(customers.id, customer.id),
          email ? or(eq(customers.phone, phone), eq(customers.email, email)) : eq(customers.phone, phone),
        ),
      )
      .all();
    if (clash.some((c) => c.phone === phone)) errors.phone = "taken";
    else if (email && clash.some((c) => c.email === email)) errors.email = "taken";
  }
  if (Object.keys(errors).length > 0) return formErrors(request, back, errors);
  await db
    .update(customers)
    .set({ name, phone: phone!, email, marketingConsent: input.marketing === "on", preferredLocale: input.locale })
    .where(eq(customers.id, customer.id));
  return formOk(request, "/account/profile?saved=profile");
}
