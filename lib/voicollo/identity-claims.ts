/*
 * The claims of the widget identity token (docs/03 §1.2), kept apart from the signing
 * so they can be tested without a server: `sub` (the stable site customer id),
 * `name`, `email`, `phone` (8 digits), `iat`, `exp` (one hour later).
 */

export const IDENTITY_TTL_SECONDS = 60 * 60;

export const IDENTITY_SWITCHES = ["wrong_secret", "expired", "no_email", "no_phone", "omit"] as const;
export type IdentitySwitch = (typeof IDENTITY_SWITCHES)[number];

export function parseSwitches(raw: string | null | undefined): Set<IdentitySwitch> {
  const known = new Set<string>(IDENTITY_SWITCHES);
  return new Set((raw ?? "").split(",").filter((s): s is IdentitySwitch => known.has(s)));
}

export type IdentityClaims = {
  sub: string;
  name: string;
  email?: string;
  phone?: string;
  iat: number;
  exp: number;
};

export function identityClaims(
  customer: { id: string; name: string; email: string | null; phone: string | null },
  now: Date,
  switches: ReadonlySet<IdentitySwitch> = new Set(),
): IdentityClaims {
  // An expired token was issued two hours ago, so it ran out an hour ago.
  const iat = Math.floor(now.getTime() / 1000) - (switches.has("expired") ? 2 * IDENTITY_TTL_SECONDS : 0);
  const who: Omit<IdentityClaims, "iat" | "exp"> = { sub: customer.id, name: customer.name };
  if (customer.email && !switches.has("no_email")) who.email = customer.email;
  if (customer.phone && !switches.has("no_phone")) who.phone = customer.phone;
  // In the documented order: sub, name, email, phone, iat, exp.
  return { ...who, iat, exp: iat + IDENTITY_TTL_SECONDS };
}
