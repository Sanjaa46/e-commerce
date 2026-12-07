import "server-only";
import { randomBytes } from "node:crypto";
import { SignJWT } from "jose";
import type { SessionCustomer } from "@/lib/auth/session";
import { LAB_SETTING, labSetting } from "@/lib/lab/settings";
import type { WidgetPlan } from "./config";
import { identityClaims, parseSwitches, type IdentitySwitch } from "./identity-claims";

/*
 * The identity token of a logged-in customer (docs/03 §1.2): an HS256 JWT signed on
 * the server with the widget's identity secret, put on the embed as
 * `data-identity-token`. The secret never reaches the browser. /lab switches can sign
 * it wrongly on purpose: a wrong secret, an expired token, no e-mail, no phone, or no
 * token at all for a logged-in customer.
 */

/**
 * The stub widget decodes tokens and never verifies them (D-017), so without a secret
 * stub mode still shows who is logged in. Never used for the real widget.
 */
const STUB_SECRET = "stub-identity-secret-local-only";

export type IdentitySource = "lab" | "env" | "none";

export async function identitySecret(): Promise<{ value: string | null; source: IdentitySource }> {
  const fromLab = await labSetting(LAB_SETTING.voicolloIdentitySecret);
  if (fromLab) return { value: fromLab, source: "lab" };
  const fromEnv = process.env.VOICOLLO_IDENTITY_SECRET?.trim();
  return fromEnv ? { value: fromEnv, source: "env" } : { value: null, source: "none" };
}

export async function identitySwitches(): Promise<Set<IdentitySwitch>> {
  return parseSwitches(await labSetting(LAB_SETTING.identitySwitches));
}

export async function signIdentity(claims: object, secret: string): Promise<string> {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .sign(new TextEncoder().encode(secret));
}

export type Identity =
  | { token: string; sub: string; signedWith: "secret" | "stub" | "wrong"; switches: IdentitySwitch[] }
  | { token: null; sub: null; reason: "anonymous" | "no_widget" | "no_secret" | "omitted" };

/** The token for this page's embed, or why there is none. */
export async function identityFor(
  customer: Pick<SessionCustomer, "id" | "name" | "email" | "phone"> | null,
  plan: WidgetPlan,
  now = new Date(),
): Promise<Identity> {
  if (!customer) return { token: null, sub: null, reason: "anonymous" };
  if (!plan.render) return { token: null, sub: null, reason: "no_widget" };
  const switches = await identitySwitches();
  if (switches.has("omit")) return { token: null, sub: null, reason: "omitted" };
  const secret = await identitySecret();
  let key = secret.value;
  let signedWith: "secret" | "stub" | "wrong" = "secret";
  if (!key) {
    if (plan.mode !== "stub") return { token: null, sub: null, reason: "no_secret" };
    key = STUB_SECRET;
    signedWith = "stub";
  }
  if (switches.has("wrong_secret")) {
    key = `wrong-${randomBytes(24).toString("base64url")}`;
    signedWith = "wrong";
  }
  const token = await signIdentity(identityClaims(customer, now, switches), key);
  return { token, sub: customer.id, signedWith, switches: [...switches] };
}
