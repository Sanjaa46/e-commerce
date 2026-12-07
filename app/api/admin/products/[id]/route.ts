import { adminGuard, hookOutcome } from "@/lib/admin/guard";
import {
  deleteProduct,
  duplicateProduct,
  productWithVariants,
  readProductForm,
  saveProduct,
} from "@/lib/admin/products";
import { seeOther } from "@/lib/http/request";

/** POST /api/admin/products/{id} — save (price, old price, status, stock), copy, or delete; each sends a Woo webhook. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = await adminGuard(request);
  if (refused) return refused;
  const id = Number((await params).id);
  const current = Number.isSafeInteger(id) ? await productWithVariants(id) : null;
  if (!current) return new Response("Not found", { status: 404 });
  const data = await request.formData().catch(() => null);
  if (!data) return new Response("Bad request", { status: 400 });
  const action = data.get("action");

  if (action === "duplicate") {
    const copy = await duplicateProduct(id);
    return seeOther(`/admin/products/${copy!.id}?created=1&hook=${encodeURIComponent(hookOutcome(copy!.webhook))}`);
  }
  if (action === "delete") {
    if (data.get("confirm") !== current.product.sku) return seeOther(`/admin/products/${id}?error=confirm#delete`);
    const gone = await deleteProduct(id);
    return seeOther(
      `/admin/products?deleted=${encodeURIComponent(gone!.sku)}&hook=${encodeURIComponent(hookOutcome(gone!.webhook))}`,
    );
  }
  const parsed = readProductForm(
    data,
    current.variants.map((v) => v.id),
  );
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "form");
    return seeOther(`/admin/products/${id}?error=${encodeURIComponent(field)}`);
  }
  const saved = await saveProduct(id, parsed.data);
  return seeOther(`/admin/products/${id}?saved=1&hook=${encodeURIComponent(hookOutcome(saved!.webhook))}`);
}
