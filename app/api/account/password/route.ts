import { eq } from "drizzle-orm";
import { z } from "zod";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { currentCustomer, issueSession, sessionCookie } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { customers } from "@/lib/db/schema";
import { delay, formErrors, formOk } from "@/lib/http/form";
import { isSameOrigin, seeOther } from "@/lib/http/request";

const form = z.object({ current: z.string().max(200), password: z.string().max(200) });

/** POST /api/account/password — needs the current password; ends every other session. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const customer = await currentCustomer();
  if (!customer) return seeOther("/login?next=%2Faccount%2Fprofile");
  const data = await request.formData().catch(() => null);
  const back = "/account/profile?section=password";
  const parsed = form.safeParse({ current: data?.get("current") ?? "", password: data?.get("password") ?? "" });
  if (!parsed.success) return formErrors(request, back, { form: "invalid" });
  const db = getDb();
  const row = await db
    .select({ passwordHash: customers.passwordHash })
    .from(customers)
    .where(eq(customers.id, customer.id))
    .get();
  if (!row || !(await verifyPassword(parsed.data.current, row.passwordHash))) {
    await delay(300);
    return formErrors(request, back, { current: "wrong" });
  }
  const weak = passwordProblem(parsed.data.password);
  if (weak) return formErrors(request, back, { password: weak });
  const passwordHash = await hashPassword(parsed.data.password);
  await db.update(customers).set({ passwordHash }).where(eq(customers.id, customer.id));
  return formOk(request, "/account/profile?saved=password", {
    "Set-Cookie": sessionCookie(request, await issueSession(customer.id, passwordHash)),
  });
}
