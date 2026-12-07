import { expect, test } from "@playwright/test";

/*
 * docs/03 §6.2's documents and pictures, and §1.1's widget logo: the build generates them
 * and the site serves them at the addresses the setup sheet gives Voicollo.
 */
const ASSETS: [string, string, (body: Buffer) => boolean][] = [
  ["/media/docs/tal-une-2026.pdf", "application/pdf", (b) => b.subarray(0, 5).toString() === "%PDF-"],
  [
    "/media/docs/tal-archilgaa.docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    (b) => b.subarray(0, 2).toString() === "PK",
  ],
  ["/media/docs/tal-faq.md", "text/markdown", (b) => b.toString().includes("Хэдэн хоногийн дотор буцааж болох вэ?")],
  ["/media/knowledge/size-chart-women.png", "image/png", (b) => b.subarray(1, 4).toString() === "PNG"],
  ["/media/knowledge/size-chart-men.png", "image/png", (b) => b.subarray(1, 4).toString() === "PNG"],
  ["/media/knowledge/care-symbols.png", "image/png", (b) => b.subarray(1, 4).toString() === "PNG"],
  ["/media/knowledge/store-map.png", "image/png", (b) => b.subarray(1, 4).toString() === "PNG"],
  ["/media/brand/tal-mark.png", "image/png", (b) => b.subarray(1, 4).toString() === "PNG"],
];

test.describe("knowledge assets (docs/03 §6.2)", () => {
  for (const [path, type, looksRight] of ASSETS) {
    test(`${path} is served as ${type}`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain(type);
      expect(looksRight(await response.body())).toBe(true);
    });
  }
});
