import { describe, expect, it } from "vitest";
import { expandImages, sizeCode } from "@/lib/fixtures/catalog";
import { loadFixtures } from "@/lib/fixtures/load";

const f = loadFixtures({ fresh: true });
const product = (sku: string) => f.products.find((p) => p.sku === sku)!;
const variants = (sku: string) => f.variantsBySku.get(sku)!;

describe("catalog fixtures (docs/04 §3)", () => {
  it("has 70 products spread over the documented categories", () => {
    expect(f.products).toHaveLength(70);
    const per = (prefix: string) => f.products.filter((p) => p.category === prefix).length;
    expect(per("emegtei/tsamts")).toBe(10);
    expect(per("emegtei/kardigan")).toBe(6);
    expect(per("emegtei/palto")).toBe(4);
    expect(per("emegtei/daashinz")).toBe(4);
    expect(per("eregtei/tsamts")).toBe(8);
    expect(per("eregtei/palto")).toBe(3);
    expect(per("eregtei/khantaaz")).toBe(3);
    expect(per("khuukhed")).toBe(6);
    expect(per("ger-akhui/khunjil")).toBe(4);
    expect(per("ger-akhui/der")).toBe(3);
    expect(per("ger-akhui/esgii-khivs")).toBe(3);
    expect(per("dagaldakh/oroolt")).toBe(5);
    expect(per("dagaldakh/malgai-beelii")).toBe(4);
    expect(per("dagaldakh/oims")).toBe(3);
    expect(per("esgii/shaakhai")).toBe(2);
    expect(per("belgiin-kart")).toBe(1);
    expect(per("turshilt/nuuts")).toBe(1);
  });

  it("keeps every documented edge case", () => {
    // many variants: 11 sizes × 3 colours
    expect(variants("TAL-F-SL-001")).toHaveLength(33);
    // variant prices differ: gift card amounts
    expect(variants("TAL-G-GC-001").map((v) => v.priceMnt)).toEqual([50000, 100000, 200000, 500000]);
    // no variants, stock not counted
    const classic = variants("TAL-A-SC-001");
    expect(classic).toHaveLength(1);
    expect(classic[0]).toMatchObject({ sku: "TAL-A-SC-001", size: null, colorKey: null, stock: null });
    // sold-out product
    expect(variants("TAL-W-CT-001").every((v) => v.stock === 0)).toBe(true);
    // one variant sold out: Говийн цамц, Тэмээн L
    expect(variants("TAL-W-SW-003").find((v) => v.key === "CAM-L")!.stock).toBe(0);
    // old prices on 11 products
    expect(f.products.filter((p) => p.compare_at_price_mnt)).toHaveLength(11);
    // the long Mongolian name, the Latin-only name, the near-duplicates
    expect(product("TAL-H-RG-001").name.mn).toBe(
      "Говь-Алтайн хонины ноосон гар хийцийн эсгий хивс, 200×300 см, үндэсний хээтэй",
    );
    expect(product("TAL-A-SC-003").name.mn).toBe("Cashmere Travel Wrap");
    expect(product("TAL-W-SW-001").name.mn).toBe("Ноолууран цамц Classic");
    expect(product("TAL-W-SW-002").name.mn).toBe("Ноолууран цамц Classic+");
    // hidden, draft, excluded category
    expect(f.products.filter((p) => p.status === "hidden")).toHaveLength(3);
    expect(f.products.filter((p) => p.status === "draft")).toHaveLength(2);
    expect(product("TAL-T-XX-001").category).toBe("turshilt/nuuts");
    expect(f.categories.find((c) => c.slug === "turshilt")!.hidden).toBe(true);
    // price boundaries
    expect(
      Math.min(...f.products.filter((p) => p.status === "active" && p.price_mnt > 1000).map((p) => p.price_mnt)),
    ).toBe(19000);
    expect(Math.max(...f.products.map((p) => p.price_mnt))).toBe(1890000);
  });

  it("has exactly six low-stock variants (1–3 left)", () => {
    const low = [...f.orderable.values()].filter(
      (o) => o.variant.stock !== null && o.variant.stock >= 1 && o.variant.stock <= 3,
    );
    expect(low.map((o) => `${o.variant.sku}=${o.variant.stock}`).sort()).toEqual(
      [
        "TAL-A-SC-002-PNK=3",
        "TAL-A-SC-002-TRQ=1",
        "TAL-F-SL-001-GRY-38=2",
        "TAL-M-SW-005-WHT-L=3",
        "TAL-W-CT-002-CAM-M=1",
        "TAL-W-SW-003-CAM-M=2",
      ].sort(),
    );
  });

  it("gives every product 3–5 images with stable names, one of them deliberately missing", () => {
    for (const p of f.products) {
      const images = expandImages(p);
      expect(images.length).toBeGreaterThanOrEqual(3);
      expect(images.length).toBeLessThanOrEqual(5);
      images.forEach((img, i) => expect(img.path).toBe(`/media/products/${p.sku}-${i + 1}.jpg`));
    }
    expect(
      expandImages(product("TAL-A-HT-002"))
        .filter((i) => i.missing)
        .map((i) => i.n),
    ).toEqual([2]);
    const total = f.products.reduce((n, p) => n + p.images, 0);
    expect(total).toBeGreaterThanOrEqual(270);
  });

  it("builds variant codes as <product>-<COLOR>-<SIZE>", () => {
    expect(sizeCode("4–5 нас")).toBe("4-5Y");
    expect(sizeCode("150×200")).toBe("150X200");
    expect(sizeCode("Ø120")).toBe("D120");
    expect(sizeCode("36–38")).toBe("36-38");
    expect(variants("TAL-W-SW-003").map((v) => v.sku)).toContain("TAL-W-SW-003-CAM-M");
  });
});

describe("people, orders and places (docs/04 §5–§7)", () => {
  it("uses only reserved phones and @example.mn e-mails", () => {
    for (const c of f.customers.customers) {
      if (c.phone) expect(c.phone).toMatch(/^990000\d\d$/);
      if (c.email) expect(c.email).toMatch(/@example\.mn$/);
    }
    for (const o of f.orders.orders) if (o.contact) expect(o.contact.phone).toMatch(/^990000\d\d$/);
  });

  it("seeds 28 orders with the documented status mix", () => {
    const count = (status: string) => f.orders.orders.filter((o) => o.status === status).length;
    expect(f.orders.orders).toHaveLength(28);
    expect(count("awaiting_payment")).toBe(3);
    expect(count("paid")).toBe(4);
    expect(count("packing")).toBe(3);
    expect(count("shipped")).toBe(5);
    expect(count("delivered")).toBe(9);
    expect(count("cancelled")).toBe(2);
    expect(count("returned")).toBe(2);
    expect(f.orders.orders.filter((o) => o.customer === "batbold")).toHaveLength(6);
    expect(f.orders.orders.find((o) => o.number === "TAL-10023")).toMatchObject({
      status: "shipped",
      customer: "batbold",
    });
  });

  it("offers cash on delivery only in Ulaanbaatar districts", () => {
    for (const a of f.delivery.areas) expect(a.cod).toBe(a.type === "district");
  });

  it("has the six promo codes", () => {
    expect(f.promoCodes.map((p) => p.code).sort()).toEqual([
      "FREESHIP",
      "GIFT50K",
      "LIMITED",
      "TAL20",
      "WELCOME10",
      "WINTER2025",
    ]);
  });
});
