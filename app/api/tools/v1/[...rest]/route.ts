import { runTool, toolJson } from "@/lib/tools/route";

/** Any other address under /api/tools/v1 (logged, so a typo in Voicollo's tool setup shows in /lab). */
async function unknownTool(request: Request) {
  return runTool("unknown", request, {}, async () => toolJson({ error: "Ийм хэрэгсэл алга." }, 404));
}

export const GET = unknownTool;
export const POST = unknownTool;
