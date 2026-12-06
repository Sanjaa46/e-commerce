import { LAB_COOKIE } from "@/lib/auth/lab-token";
import { isSameOrigin, seeOther } from "@/lib/http/request";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const response = seeOther("/lab/login");
  response.headers.append("Set-Cookie", `${LAB_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return response;
}
