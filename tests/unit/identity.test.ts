import { decodeJwt, decodeProtectedHeader, jwtVerify } from "jose";
import { describe, expect, it } from "vitest";
import { IDENTITY_TTL_SECONDS, identityClaims, parseSwitches } from "@/lib/voicollo/identity-claims";
import { signIdentity } from "@/lib/voicollo/identity";

/*
 * Contract: docs/03 §1.2 — the widget identity token. Voicollo verifies it with HS256
 * and the widget's identity secret, and checks `exp` when present.
 */
const key = (s: string) => new TextEncoder().encode(s);
const SECRET = "test-identity-secret-0123456789abcdef";
const now = new Date("2026-12-05T04:00:00Z");
const batbold = {
  id: "cust_01JE7Q9N0K2M6Y",
  name: "Батболд Ганбаатар",
  email: "batbold@example.mn",
  phone: "99000012",
};

describe("widget identity token (docs/03 §1.2)", () => {
  it("carries sub, name, email, phone, iat and exp one hour later, in that order", () => {
    const claims = identityClaims(batbold, now);
    expect(Object.keys(claims)).toEqual(["sub", "name", "email", "phone", "iat", "exp"]);
    expect(claims).toEqual({
      sub: "cust_01JE7Q9N0K2M6Y",
      name: "Батболд Ганбаатар",
      email: "batbold@example.mn",
      phone: "99000012",
      iat: now.getTime() / 1000,
      exp: now.getTime() / 1000 + 3600,
    });
    expect(IDENTITY_TTL_SECONDS).toBe(3600);
    expect(claims.sub).toMatch(/^cust_[0-9A-HJKMNP-TV-Z]{14}$/);
    expect(claims.phone).toMatch(/^\d{8}$/);
  });

  it("is an HS256 JWT that verifies with the identity secret and nothing else", async () => {
    const token = await signIdentity(identityClaims(batbold, now), SECRET);
    expect(decodeProtectedHeader(token)).toEqual({ alg: "HS256", typ: "JWT" });
    const { payload } = await jwtVerify(token, key(SECRET), { algorithms: ["HS256"], currentDate: now });
    expect(payload.sub).toBe(batbold.id);
    await expect(
      jwtVerify(token, key("another-secret-0123456789abcdef"), { algorithms: ["HS256"], currentDate: now }),
    ).rejects.toMatchObject({ code: "ERR_JWS_SIGNATURE_VERIFICATION_FAILED" });
  });

  it("test switches: expired an hour ago, without e-mail, without phone", async () => {
    const expired = identityClaims(batbold, now, parseSwitches("expired"));
    expect(expired.exp).toBe(now.getTime() / 1000 - 3600);
    const token = await signIdentity(expired, SECRET);
    await expect(jwtVerify(token, key(SECRET), { algorithms: ["HS256"], currentDate: now })).rejects.toMatchObject({
      code: "ERR_JWT_EXPIRED",
    });
    const bare = identityClaims(batbold, now, parseSwitches("no_email,no_phone"));
    expect(Object.keys(bare)).toEqual(["sub", "name", "iat", "exp"]);
  });

  it("a phone-only customer's token has no e-mail claim", async () => {
    const token = await signIdentity(identityClaims({ ...batbold, email: null }, now), SECRET);
    expect(decodeJwt(token)).not.toHaveProperty("email");
    expect(decodeJwt(token).phone).toBe("99000012");
  });

  it("unknown switches are ignored", () => {
    expect([...parseSwitches("omit,bogus,,expired")]).toEqual(["omit", "expired"]);
    expect(parseSwitches(undefined).size).toBe(0);
  });
});
