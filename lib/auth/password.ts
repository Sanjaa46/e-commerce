import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

/*
 * Passwords are hashed with scrypt (N=2^14, r=8, p=1, 32-byte key) and stored as
 * `scrypt$N$r$p$<salt>$<key>` (base64url), so the parameters can be raised later.
 */
const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;
const MAX_MEMORY = 64 * 1024 * 1024;

function derive(password: string, salt: Buffer, n: number, r: number, p: number, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password.normalize("NFKC"), salt, length, { N: n, r, p, maxmem: MAX_MEMORY }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string, salt: Buffer = randomBytes(16)): Promise<string> {
  const key = await derive(password, salt, N, R, P, KEY_LENGTH);
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltText, keyText] = parts as [string, string, string, string, string, string];
  const expected = Buffer.from(keyText, "base64url");
  if (expected.length === 0) return false;
  const actual = await derive(
    password,
    Buffer.from(saltText, "base64url"),
    Number(n),
    Number(r),
    Number(p),
    expected.length,
  );
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** A password policy shared by signup and reset: at least 8 characters with a letter and a digit. */
export function passwordProblem(password: string): "too_short" | "needs_letter_and_digit" | null {
  if (password.length < 8) return "too_short";
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return "needs_letter_and_digit";
  return null;
}
