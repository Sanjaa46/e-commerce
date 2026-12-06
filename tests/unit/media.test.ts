import { describe, expect, it } from "vitest";
import imageLoader from "@/lib/media/loader";
import { RENDITION_WIDTHS, renditionPath, renditionWidth } from "@/lib/media/renditions";
import nextConfig from "../../next.config";

describe("picture renditions (D-019)", () => {
  it("picks the smallest rendition at least as wide as asked, else the largest", () => {
    expect(renditionWidth(1)).toBe(160);
    expect(renditionWidth(160)).toBe(160);
    expect(renditionWidth(161)).toBe(320);
    expect(renditionWidth(750)).toBe(960);
    expect(renditionWidth(1600)).toBe(1600);
    expect(renditionWidth(3840)).toBe(1600);
  });

  it("maps product JPEGs to their WebP renditions and leaves other files alone", () => {
    expect(renditionPath("/media/products/TAL-W-SW-003-1.jpg", 640)).toBe("/media/products/r/TAL-W-SW-003-1-640.webp");
    expect(renditionPath("/media/products/TAL-W-SW-003-1.jpg", 700)).toBe("/media/products/r/TAL-W-SW-003-1-960.webp");
    expect(renditionPath("/media/other/picture.jpg", 640)).toBeNull();
    expect(renditionPath("/media/products/../secret.jpg", 640)).toBeNull();
    expect(renditionPath("https://example.mn/media/products/TAL-W-SW-003-1.jpg", 640)).toBeNull();
  });

  it("the next/image loader serves renditions, and anything else unchanged", () => {
    expect(imageLoader({ src: "/media/products/TAL-H-RG-001-3.jpg", width: 320 })).toBe(
      "/media/products/r/TAL-H-RG-001-3-320.webp",
    );
    expect(imageLoader({ src: "/icon.svg", width: 320 })).toBe("/icon.svg");
  });

  it("every srcset width Next can ask for is a rendition the generator writes", () => {
    const images = nextConfig.images!;
    expect(images.loader).toBe("custom");
    const asked = [...(images.imageSizes ?? []), ...(images.deviceSizes ?? [])].sort((a, b) => a - b);
    expect(asked).toEqual([...RENDITION_WIDTHS]);
  });
});
