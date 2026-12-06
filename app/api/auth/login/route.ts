import { z } from "zod";
import { parseIdentifier } from "@/lib/auth/identity-fields";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { authNext, withNext } from "@/lib/auth/routes";
import { findCustomer, issueSession, sessionCookie } from "@/lib/auth/session";
import { delay, formErrors, formOk } from "@/lib/http/form";
import { isSameOrigin } from "@/lib/http/request";

const form = z.object({
  identifier: z.string().min(1).max(200),
  password: z.string().min(1).max(200),
});

// Checked when no account matches, so the response time does not reveal which addresses exist.
let decoy: Promise<string> | null = null;

/** POST /api/auth/login — e-mail or phone and password; the persona picker posts here too. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const data = await request.formData().catch(() => null);
  const next = authNext(data?.get("next"));
  const parsed = form.safeParse({ identifier: data?.get("identifier"), password: data?.get("password") });
  const who = parsed.success ? parseIdentifier(parsed.data.identifier) : null;
  const customer = who ? await findCustomer(who) : null;
  const ok = customer
    ? await verifyPassword(parsed.data!.password, customer.passwordHash)
    : await verifyPassword(parsed.data?.password ?? "", await (decoy ??= hashPassword("decoy-password-1"))).then(
        () => false,
      );
  if (!customer || !ok) {
    await delay(300);
    return formErrors(request, withNext("/login", next), { form: "invalid" });
  }
  return formOk(request, next, {
    "Set-Cookie": sessionCookie(request, await issueSession(customer.id, customer.passwordHash)),
  });
}
