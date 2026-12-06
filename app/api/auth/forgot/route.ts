import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { parseIdentifier } from "@/lib/auth/identity-fields";
import { RESET_TTL_MINUTES } from "@/lib/auth/reset";
import { findCustomer } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { passwordResetTokens } from "@/lib/db/schema";
import { delay, formErrors, formOk } from "@/lib/http/form";
import { isSameOrigin } from "@/lib/http/request";
import { localeHref } from "@/lib/i18n/href";
import { queueMail, queueSms } from "@/lib/mail/outbox";
import { absoluteUrl } from "@/lib/site";

const form = z.object({ identifier: z.string().min(1).max(200) });

/**
 * POST /api/auth/forgot — the answer is the same whether or not an account exists.
 * The link goes to the e-mail outbox, or to the SMS outbox for phone-only accounts.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const data = await request.formData().catch(() => null);
  const parsed = form.safeParse({ identifier: data?.get("identifier") });
  const who = parsed.success ? parseIdentifier(parsed.data.identifier) : null;
  if (!who) return formErrors(request, "/forgot-password", { identifier: "invalid" });

  const customer = await findCustomer(who);
  if (customer) {
    const db = getDb();
    const token = randomBytes(32).toString("base64url");
    const now = new Date();
    // Only the newest link works.
    await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.customerId, customer.id), isNull(passwordResetTokens.usedAt)));
    await db.insert(passwordResetTokens).values({
      customerId: customer.id,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(now.getTime() + RESET_TTL_MINUTES * 60_000),
      createdAt: now,
    });
    const locale = customer.preferredLocale;
    const link = absoluteUrl(localeHref(`/reset-password/${token}`, locale));
    const t = await getTranslations({ locale, namespace: "mail.reset" });
    if (customer.email) {
      await queueMail({
        to: customer.email,
        subject: t("subject"),
        body: t("body", { name: customer.name, link, minutes: RESET_TTL_MINUTES }),
        kind: "password_reset",
        link,
      });
    } else if (customer.phone) {
      await queueSms({ to: customer.phone, text: t("sms", { link }), source: "password_reset" });
    }
  } else {
    await delay(150);
  }
  return formOk(request, "/forgot-password?sent=1");
}
