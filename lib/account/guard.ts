import "server-only";
import { redirect } from "next/navigation";
import { withNext } from "@/lib/auth/routes";
import { currentCustomer, type SessionCustomer } from "@/lib/auth/session";

/** The logged-in customer, or a redirect to /login that comes back to `path` afterwards. */
export async function requireCustomer(path: string): Promise<SessionCustomer> {
  const customer = await currentCustomer();
  if (!customer) redirect(withNext("/login", path));
  return customer;
}
