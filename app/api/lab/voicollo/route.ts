import { z } from "zod";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { LAB_SETTING, writeLabSetting } from "@/lib/lab/settings";
import { isUsableUrl } from "@/lib/voicollo/config";
import { IDENTITY_SWITCHES } from "@/lib/voicollo/identity-claims";

const noSpaces = /^\S*$/;
const settingsInput = z.object({
  api_url: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || isUsableUrl(v), "api_url"),
  // Blank falls back to VOICOLLO_WIDGET_URL, then Voicollo's own address (D-070).
  widget_url: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || isUsableUrl(v), "widget_url"),
  widget_key: z.string().trim().max(200).regex(noSpaces, "widget_key"),
  // Blank keeps the stored secret; it is never sent back to the page.
  identity_secret: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || (v.length >= 16 && noSpaces.test(v)), "identity_secret"),
  clear_identity_secret: z.boolean(),
  api_key: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || (v.length >= 8 && noSpaces.test(v)), "api_key"),
  clear_api_key: z.boolean(),
});

const switchesInput = z.array(z.enum(IDENTITY_SWITCHES)).max(IDENTITY_SWITCHES.length);

/** POST /api/lab/voicollo — the widget's keys and the identity token's test switches (lab only). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const data = await request.formData().catch(() => null);
  if (!data) return new Response("Bad request", { status: 400 });

  if (data.get("action") === "signup") {
    await writeLabSetting(LAB_SETTING.signupCustomers, data.get("signup_customers") === "1" ? "1" : null);
    return seeOther("/lab/voicollo?saved=signup#public-api");
  }

  if (data.get("action") === "switches") {
    const parsed = switchesInput.safeParse(data.getAll("switch"));
    if (!parsed.success) return new Response("Bad request", { status: 400 });
    await writeLabSetting(LAB_SETTING.identitySwitches, [...new Set(parsed.data)].join(",") || null);
    return seeOther("/lab/voicollo?saved=switches#identity");
  }

  const parsed = settingsInput.safeParse({
    api_url: String(data.get("api_url") ?? ""),
    widget_url: String(data.get("widget_url") ?? ""),
    widget_key: String(data.get("widget_key") ?? ""),
    identity_secret: String(data.get("identity_secret") ?? ""),
    clear_identity_secret: data.get("clear_identity_secret") === "1",
    api_key: String(data.get("api_key") ?? ""),
    clear_api_key: data.get("clear_api_key") === "1",
  });
  if (!parsed.success) {
    return seeOther(`/lab/voicollo?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "invalid")}`);
  }
  const { api_url, widget_url, widget_key, identity_secret, clear_identity_secret, api_key, clear_api_key } =
    parsed.data;
  await writeLabSetting(LAB_SETTING.voicolloApiUrl, api_url || null);
  await writeLabSetting(LAB_SETTING.voicolloWidgetUrl, widget_url || null);
  await writeLabSetting(LAB_SETTING.voicolloWidgetKey, widget_key || null);
  if (clear_identity_secret) await writeLabSetting(LAB_SETTING.voicolloIdentitySecret, null);
  else if (identity_secret) await writeLabSetting(LAB_SETTING.voicolloIdentitySecret, identity_secret);
  if (clear_api_key) await writeLabSetting(LAB_SETTING.voicolloApiKey, null);
  else if (api_key) await writeLabSetting(LAB_SETTING.voicolloApiKey, api_key);
  return seeOther("/lab/voicollo?saved=settings");
}
