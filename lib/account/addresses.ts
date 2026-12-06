import "server-only";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { addresses, deliveryAreas } from "@/lib/db/schema";

/** A customer keeps at most this many addresses. */
export const MAX_ADDRESSES = 10;

export async function customerAddresses(customerId: string) {
  return getDb()
    .select({
      id: addresses.id,
      label: addresses.label,
      areaId: addresses.areaId,
      areaName: deliveryAreas.name,
      areaNameEn: deliveryAreas.nameEn,
      khoroo: addresses.khoroo,
      building: addresses.building,
      door: addresses.door,
      note: addresses.note,
      isDefault: addresses.isDefault,
    })
    .from(addresses)
    .innerJoin(deliveryAreas, eq(deliveryAreas.id, addresses.areaId))
    .where(eq(addresses.customerId, customerId))
    .orderBy(desc(addresses.isDefault), asc(addresses.id))
    .all();
}

/** Areas a courier delivers to (store pickup is not an address). */
export async function deliveryAreaOptions() {
  return getDb()
    .select({ id: deliveryAreas.id, name: deliveryAreas.name, nameEn: deliveryAreas.nameEn, type: deliveryAreas.type })
    .from(deliveryAreas)
    .where(ne(deliveryAreas.type, "pickup"))
    .orderBy(asc(deliveryAreas.sort))
    .all();
}

const text = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.trim().replace(/\s+/g, " "));

export const addressInput = z.object({
  label: text(40),
  areaId: z.string().regex(/^[a-z0-9-]{2,40}$/),
  khoroo: text(20),
  building: text(160),
  door: text(80),
  note: text(240),
  isDefault: z.boolean(),
});
export type AddressInput = z.infer<typeof addressInput>;

/** Saves a new or edited address; making it the default clears the others in the same batch. */
export async function saveAddress(customerId: string, input: AddressInput, id?: number) {
  const db = getDb();
  const existing = await db
    .select({ id: addresses.id, isDefault: addresses.isDefault })
    .from(addresses)
    .where(eq(addresses.customerId, customerId))
    .all();
  if (id === undefined && existing.length >= MAX_ADDRESSES) return "too_many" as const;
  if (id !== undefined && !existing.some((a) => a.id === id)) return "not_found" as const;
  // The first address is the default whether or not the box was ticked.
  const isDefault = input.isDefault || existing.length === 0 || (existing.length === 1 && id !== undefined);
  const values = {
    label: input.label || null,
    areaId: input.areaId,
    khoroo: input.khoroo || null,
    building: input.building,
    door: input.door || null,
    note: input.note || null,
    isDefault,
  };
  const clear = db
    .update(addresses)
    .set({ isDefault: false })
    .where(
      id === undefined
        ? eq(addresses.customerId, customerId)
        : and(eq(addresses.customerId, customerId), ne(addresses.id, id)),
    );
  const write =
    id === undefined
      ? db.insert(addresses).values({ customerId, ...values })
      : db
          .update(addresses)
          .set(values)
          .where(and(eq(addresses.id, id), eq(addresses.customerId, customerId)));
  if (isDefault) await db.batch([clear, write]);
  else await write;
  return "ok" as const;
}

export async function deleteAddress(customerId: string, id: number) {
  const db = getDb();
  const row = await db
    .select({ isDefault: addresses.isDefault })
    .from(addresses)
    .where(and(eq(addresses.id, id), eq(addresses.customerId, customerId)))
    .get();
  if (!row) return;
  await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.customerId, customerId)));
  if (row.isDefault) {
    // Another address, if any, becomes the default.
    const next = await db
      .select({ id: addresses.id })
      .from(addresses)
      .where(eq(addresses.customerId, customerId))
      .orderBy(asc(addresses.id))
      .get();
    if (next) await db.update(addresses).set({ isDefault: true }).where(eq(addresses.id, next.id));
  }
}

export async function makeDefaultAddress(customerId: string, id: number) {
  const db = getDb();
  const row = await db
    .select({ id: addresses.id })
    .from(addresses)
    .where(and(eq(addresses.id, id), eq(addresses.customerId, customerId)))
    .get();
  if (!row) return;
  await db.batch([
    db
      .update(addresses)
      .set({ isDefault: false })
      .where(and(eq(addresses.customerId, customerId), ne(addresses.id, id))),
    db.update(addresses).set({ isDefault: true }).where(eq(addresses.id, id)),
  ]);
}
