import { readCart } from "@/lib/cart/cart";
import { noStore, requestLocale } from "@/lib/cart/http";

export async function GET(request: Request) {
  return Response.json({ cart: await readCart(await requestLocale(request)) }, { headers: noStore });
}
