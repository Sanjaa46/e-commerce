import { z } from "zod";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin, seeOther } from "@/lib/http/request";
import { LAB_SETTING, writeLabSetting } from "@/lib/lab/settings";

const form = z.object({
  widget_mode: z.enum(["auto", "stub", "off"]),
  widget_corner: z.enum(["right", "left"]),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  const data = await request.formData().catch(() => null);
  const parsed = form.safeParse({ widget_mode: data?.get("widget_mode"), widget_corner: data?.get("widget_corner") });
  if (!parsed.success) return new Response("Bad request", { status: 400 });
  await writeLabSetting(LAB_SETTING.widgetMode, parsed.data.widget_mode);
  await writeLabSetting(LAB_SETTING.widgetCorner, parsed.data.widget_corner === "left" ? "left" : null);
  return seeOther("/lab?saved=1");
}
