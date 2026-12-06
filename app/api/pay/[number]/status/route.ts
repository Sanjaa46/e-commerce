import { payContext } from "@/lib/payments/route";

/** GET /api/pay/[number]/status — what the pay and result pages poll while a payment waits. */
export async function GET(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const ctx = await payContext(request, params, { write: false });
  if (ctx instanceof Response) return ctx;
  return Response.json({ state: ctx.state }, { headers: { "cache-control": "no-store" } });
}
