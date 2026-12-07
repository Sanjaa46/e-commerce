import { EXPORT_FILES, exportFile, type ExportFile } from "@/lib/admin/exports";
import { hasLabAccess } from "@/lib/auth/lab-access";

/**
 * GET /admin/export/{file} — downloads, never cached. The middleware skips paths that
 * end in a file extension, so this route checks the lab passcode itself.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const file = (await params).file;
  if (!(await hasLabAccess())) {
    return new Response(null, {
      status: 307,
      headers: {
        location: `/lab/login?next=${encodeURIComponent(`/admin/export/${file}`)}`,
        "cache-control": "no-store",
      },
    });
  }
  if (!(EXPORT_FILES as readonly string[]).includes(file)) return new Response("Not found", { status: 404 });
  const { body, type } = await exportFile(file as ExportFile);
  return new Response(body, {
    headers: {
      "content-type": type,
      "content-disposition": `attachment; filename="${file}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
