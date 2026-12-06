import { describe, expect, it } from "vitest";
import { matchesQuery, skeleton } from "@/lib/catalog/search";

const product = (over: Partial<Parameters<typeof matchesQuery>[0]>) => ({
  sku: "TAL-X",
  slug: "x",
  nameMn: "",
  nameEn: "",
  materialMn: "",
  materialEn: "",
  descriptionMn: "",
  descriptionEn: "",
  categorySlug: "dagaldakh/oroolt",
  tags: [],
  ...over,
});

const lookup = {
  categoryBySlug: new Map([
    ["dagaldakh/oroolt", { nameMn: "Ороолт", nameEn: "Scarves", parentSlug: "dagaldakh" }],
    ["dagaldakh", { nameMn: "Дагалдах", nameEn: "Accessories", parentSlug: null }],
  ]),
};

describe("search across scripts", () => {
  it("reduces Cyrillic and Latin spellings to one skeleton", () => {
    expect(skeleton("Ноолууран цамц")).toBe("noolooran tsamts");
    expect(skeleton("noolooran-tsamts")).toBe("noolooran tsamts");
    expect(skeleton("nooluuran")).toBe("noolooran");
    expect(skeleton("Хүүхэд")).toBe(skeleton("khuukhed"));
    expect(skeleton("Өвөл")).toBe(skeleton("uvul"));
  });

  it("finds the Latin-only wrap by English words and by its Mongolian category", () => {
    const wrap = product({ nameMn: "Cashmere Travel Wrap", nameEn: "Cashmere Travel Wrap" });
    expect(matchesQuery(wrap, "travel", lookup)).toBe(true);
    expect(matchesQuery(wrap, "ороолт", lookup)).toBe(true);
    expect(matchesQuery(wrap, "oroolt", lookup)).toBe(true);
    expect(matchesQuery(wrap, "пальто", lookup)).toBe(false);
  });

  it("finds Mongolian names typed in Latin letters", () => {
    const sweater = product({ nameMn: "Говийн ноолууран цамц", nameEn: "Gobi Cashmere Sweater", categorySlug: "x" });
    expect(matchesQuery(sweater, "goviin noolooran", lookup)).toBe(true);
    expect(matchesQuery(sweater, "говийн", lookup)).toBe(true);
    expect(matchesQuery(sweater, "gobi sweater", lookup)).toBe(true);
  });
});
