import { logged } from "@/lib/lab/inbound";
import { wooError } from "@/lib/woo/auth";

/** Anything else under /wp-json answers as WordPress does for an unknown route. */
async function noRoute(request: Request) {
  return logged("woo", request, async (meta) => {
    meta.note = "no such route";
    return wooError(404, "rest_no_route", "No route was found matching the URL and request method.");
  });
}

export const GET = noRoute;
export const POST = noRoute;
export const PUT = noRoute;
export const DELETE = noRoute;
