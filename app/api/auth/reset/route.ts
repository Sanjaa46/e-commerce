import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { findResetToken } from "@/lib/auth/reset";
import { issueSession, sessionCookie } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { customers, passwordResetTokens } from "@/lib/db/schema";
import { formErrors, formOk } from "@/lib/http/form";
import { isSameOrigin } from "@/lib/http/request";

const form = z.object({ token: z.string().min(16).max(100), password: z.string().max(200) });

/** POST /api/auth/reset — sets the new password, spends the link, ends older sessions, logs in. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const data = await request.formData().catch(() => null);
  const parsed = form.safeParse({ token: data?.get("token"), password: data?.get("password") ?? "" });
  if (!parsed.success) return formErrors(request, "/forgot-password", { form: "expired" });
  const back = `/reset-password/${encodeURIComponent(parsed.data.token)}`;
  const found = await findResetToken(parsed.data.token);
  if (!found) return formErrors(request, "/forgot-password", { form: "expired" });
  const weak = passwordProblem(parsed.data.password);
  if (weak) return formErrors(request, back, { password: weak });

  const passwordHash = await hashPassword(parsed.data.password);
  const db = getDb();
  const now = new Date();
  await db.batch([
    db.update(customers).set({ passwordHash }).where(eq(customers.id, found.customerId)),
    db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.customerId, found.customerId), isNull(passwordResetTokens.usedAt))),
  ]);
  return formOk(request, "/account?reset=1", {
    "Set-Cookie": sessionCookie(request, await issueSession(found.customerId, passwordHash)),
  });
}
