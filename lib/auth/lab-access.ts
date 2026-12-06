import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { LAB_COOKIE, verifyLabToken } from "./lab-token";
import { labPasscode } from "./secrets";

/** Route handlers under /api are outside the middleware gate: they check this themselves. */
export async function hasLabAccess(): Promise<boolean> {
  return verifyLabToken((await cookies()).get(LAB_COOKIE)?.value);
}

/** Constant-time passcode check (hashes first, so lengths never leak). */
export function passcodeMatches(candidate: string): boolean {
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(labPasscode()).digest();
  return timingSafeEqual(a, b);
}
