import "server-only";
import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { customers, passwordResetTokens } from "@/lib/db/schema";

/** How long a reset link works. */
export const RESET_TTL_MINUTES = 60;

/** A reset link's token that is unused and unexpired, with its customer; null otherwise. */
export async function findResetToken(token: string) {
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(token)) return null;
  const row = await getDb()
    .select({ id: passwordResetTokens.id, customerId: passwordResetTokens.customerId, name: customers.name })
    .from(passwordResetTokens)
    .innerJoin(customers, eq(customers.id, passwordResetTokens.customerId))
    .where(
      and(
        eq(passwordResetTokens.tokenHash, createHash("sha256").update(token).digest("hex")),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, new Date()),
      ),
    )
    .get();
  return row ?? null;
}
