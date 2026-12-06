import { z } from "zod";
import { cartIdFromCookie, readCart, setLineQty } from "@/lib/cart/cart";
import { guardWrite, noStore, requestLocale } from "@/lib/cart/http";

const body = z.object({ qty: z.number().int().min(0).max(10) });

async function change(request: Request, params: Promise<{ id: string }>, qty: number | null) {
  const refused = guardWrite(request);
  if (refused) return refused;
  const lineId = Number.parseInt((await params).id, 10);
  const cartId = await cartIdFromCookie();
  if (!cartId || !Number.isInteger(lineId))
    return Response.json({ error: "not_in_cart" }, { status: 404, headers: noStore });
  let wanted = qty;
  if (wanted === null) {
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400, headers: noStore });
    wanted = parsed.data.qty;
  }
  const error = await setLineQty(cartId, lineId, wanted);
  return Response.json(
    { cart: await readCart(await requestLocale(request), cartId), error },
    { status: error ? 404 : 200, headers: noStore },
  );
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return change(request, params, null);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return change(request, params, 0);
}
