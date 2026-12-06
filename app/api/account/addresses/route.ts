import { z } from "zod";
import {
  addressInput,
  deleteAddress,
  deliveryAreaOptions,
  makeDefaultAddress,
  saveAddress,
} from "@/lib/account/addresses";
import { currentCustomer } from "@/lib/auth/session";
import { formErrors, formOk, type FieldErrors } from "@/lib/http/form";
import { isSameOrigin, seeOther } from "@/lib/http/request";

const action = z.enum(["save", "delete", "default"]);
const id = z.coerce.number().int().positive().optional();

/** POST /api/account/addresses — save (new or edited), delete, or make default. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const customer = await currentCustomer();
  if (!customer) return seeOther("/login?next=%2Faccount%2Faddresses");
  const data = await request.formData().catch(() => null);
  const which = action.safeParse(data?.get("action") ?? "save");
  const target = id.safeParse(data?.get("id") || undefined);
  if (!which.success || !target.success) return new Response("Bad request", { status: 400 });

  if (which.data === "delete" && target.data) {
    await deleteAddress(customer.id, target.data);
    return seeOther("/account/addresses");
  }
  if (which.data === "default" && target.data) {
    await makeDefaultAddress(customer.id, target.data);
    return seeOther("/account/addresses");
  }

  const back = target.data ? `/account/addresses?edit=${target.data}` : "/account/addresses";
  const parsed = addressInput.safeParse({
    label: data?.get("label") ?? "",
    areaId: data?.get("areaId") ?? "",
    khoroo: data?.get("khoroo") ?? "",
    building: data?.get("building") ?? "",
    door: data?.get("door") ?? "",
    note: data?.get("note") ?? "",
    isDefault: data?.get("isDefault") === "on",
  });
  const errors: FieldErrors = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "form")] = "invalid";
    return formErrors(request, back, errors);
  }
  const input = parsed.data;
  const areas = await deliveryAreaOptions();
  if (!areas.some((a) => a.id === input.areaId)) errors.areaId = "invalid";
  if (input.building.length < 3) errors.building = input.building ? "too_short" : "required";
  if (Object.keys(errors).length > 0) return formErrors(request, back, errors);

  const result = await saveAddress(customer.id, input, target.data);
  if (result === "too_many") return formErrors(request, back, { form: "too_many" });
  if (result === "not_found") return formErrors(request, "/account/addresses", { form: "unknown" });
  return formOk(request, "/account/addresses?saved=1");
}
