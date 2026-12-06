import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { databaseUrl } from "@/lib/db/client";

/*
 * Bank-transfer receipts customers upload on /checkout/pay. They are kept beside the
 * SQLite file (the /data volume in Docker), never under public/: only /lab serves
 * them back. The type is read from the file's first bytes, not from its name.
 */

export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

export type ReceiptType = { ext: "jpg" | "png" | "pdf"; mime: string };

export function receiptsDir(): string {
  if (process.env.UPLOADS_DIR) return path.resolve(process.env.UPLOADS_DIR, "receipts");
  const url = databaseUrl();
  const file = url.startsWith("file:") ? url.slice("file:".length) : "";
  const base = file && file !== ":memory:" ? path.dirname(path.resolve(file)) : path.resolve(".data");
  return path.join(base, "uploads", "receipts");
}

/** JPEG, PNG or PDF by signature; anything else is refused. */
export function sniffReceipt(bytes: Uint8Array): ReceiptType | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return { ext: "jpg", mime: "image/jpeg" };
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { ext: "png", mime: "image/png" };
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return { ext: "pdf", mime: "application/pdf" };
  return null;
}

/** Stores the receipt under a random name; returns that name (what the payment row keeps). */
export async function saveReceipt(paymentId: number, bytes: Uint8Array, type: ReceiptType): Promise<string> {
  const dir = receiptsDir();
  await mkdir(dir, { recursive: true });
  const name = `${paymentId}-${randomBytes(8).toString("hex")}.${type.ext}`;
  await writeFile(path.join(dir, name), bytes, { mode: 0o600 });
  return name;
}

const NAME = /^\d+-[0-9a-f]{16}\.(jpg|png|pdf)$/;

export async function readReceipt(name: string): Promise<{ bytes: Buffer; type: ReceiptType } | null> {
  if (!NAME.test(name)) return null;
  try {
    const bytes = await readFile(path.join(receiptsDir(), name));
    const type = sniffReceipt(bytes);
    return type ? { bytes, type } : null;
  } catch {
    return null;
  }
}

export async function removeReceipt(name: string | null | undefined): Promise<void> {
  if (!name || !NAME.test(name)) return;
  await rm(path.join(receiptsDir(), name), { force: true });
}

/** /lab → «Өгөгдлийг сэргээх» starts again from the fixtures, which have no receipts. */
export async function clearReceipts(): Promise<number> {
  const dir = receiptsDir();
  const names = await readdir(dir).catch(() => [] as string[]);
  const ours = names.filter((n) => NAME.test(n));
  await Promise.all(ours.map((n) => rm(path.join(dir, n), { force: true })));
  return ours.length;
}

/** A file name safe to show back (the original name is only ever displayed, never used). */
export function displayName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[^\p{L}\p{N} ._()-]/gu, "").trim();
  return (clean || "receipt").slice(0, 80);
}
