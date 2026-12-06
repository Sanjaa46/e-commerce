import { SignJWT, jwtVerify } from "jose";
import { labPasscode, secretKey } from "./secrets";

/** Cookie that unlocks /lab and /admin (docs/01 §6: behind LAB_PASSCODE). */
export const LAB_COOKIE = "tal_lab";
const LAB_TTL_SECONDS = 60 * 60 * 12;

async function passcodeFingerprint(): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(labPasscode()));
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function issueLabToken(): Promise<string> {
  return new SignJWT({ lab: true, pf: await passcodeFingerprint() })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(`${LAB_TTL_SECONDS}s`)
    .sign(secretKey("lab"));
}

/** A token stops working when it expires or when LAB_PASSCODE changes. */
export async function verifyLabToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secretKey("lab"), { algorithms: ["HS256"] });
    return payload.lab === true && payload.pf === (await passcodeFingerprint());
  } catch {
    return false;
  }
}

export const LAB_COOKIE_MAX_AGE = LAB_TTL_SECONDS;
