import { describe, expect, it } from "vitest";
import { deliveryFeeFor, deliveryWindow, matchArea, type AreaRule } from "@/lib/delivery/quote";
import { evaluatePromo, normalizePromoCode, type PromoRule } from "@/lib/pricing/promo";

const rule = (r: Partial<PromoRule> & Pick<PromoRule, "code" | "kind" | "value">): PromoRule => ({
  minTotalMnt: null,
  firstOrderOnly: false,
  validFrom: new Date("2026-01-01T00:00:00+08:00"),
  validTo: new Date("2027-12-31T23:59:59+08:00"),
  maxUses: null,
  used: 0,
  ...r,
});
const now = new Date("2026-12-05T06:00:00Z");

describe("promo codes (docs/04 §7)", () => {
  it("WELCOME10: 10% off a first order, refused otherwise", () => {
    const welcome = rule({ code: "WELCOME10", kind: "percent", value: 10, firstOrderOnly: true });
    expect(evaluatePromo(welcome, { code: "welcome10", subtotalMnt: 229000, now, isFirstOrder: true })).toMatchObject({
      ok: true,
      discountMnt: 22900,
    });
    expect(evaluatePromo(welcome, { code: "WELCOME10", subtotalMnt: 229000, now, isFirstOrder: false })).toMatchObject({
      ok: false,
      reason: "first_order_only",
    });
    expect(evaluatePromo(welcome, { code: "WELCOME10", subtotalMnt: 229000, now, isFirstOrder: null })).toMatchObject({
      ok: true,
      conditions: ["first_order_only"],
    });
  });

  it("TAL20 needs 200,000₮; GIFT50K takes 50,000₮ from 300,000₮; FREESHIP frees delivery", () => {
    const tal20 = rule({ code: "TAL20", kind: "percent", value: 20, minTotalMnt: 200000 });
    expect(evaluatePromo(tal20, { code: "TAL20", subtotalMnt: 199000, now, isFirstOrder: null })).toMatchObject({
      ok: false,
      reason: "min_total",
      minTotalMnt: 200000,
    });
    expect(evaluatePromo(tal20, { code: "TAL20", subtotalMnt: 289000, now, isFirstOrder: null })).toMatchObject({
      discountMnt: 57800,
    });
    const gift = rule({ code: "GIFT50K", kind: "amount", value: 50000, minTotalMnt: 300000 });
    expect(evaluatePromo(gift, { code: "GIFT50K", subtotalMnt: 890000, now, isFirstOrder: null })).toMatchObject({
      discountMnt: 50000,
    });
    const free = rule({ code: "FREESHIP", kind: "free_delivery", value: 0 });
    expect(evaluatePromo(free, { code: "FREESHIP", subtotalMnt: 1000, now, isFirstOrder: null })).toMatchObject({
      ok: true,
      discountMnt: 0,
      freeDelivery: true,
    });
  });

  it("WINTER2025 is expired, LIMITED is exhausted, unknown codes are not found", () => {
    const winter = rule({
      code: "WINTER2025",
      kind: "percent",
      value: 15,
      validTo: new Date("2026-03-01T23:59:59+08:00"),
    });
    expect(evaluatePromo(winter, { code: "WINTER2025", subtotalMnt: 300000, now, isFirstOrder: null })).toMatchObject({
      ok: false,
      reason: "expired",
    });
    const limited = rule({ code: "LIMITED", kind: "percent", value: 25, maxUses: 50, used: 50 });
    expect(evaluatePromo(limited, { code: "LIMITED", subtotalMnt: 300000, now, isFirstOrder: null })).toMatchObject({
      ok: false,
      reason: "exhausted",
    });
    expect(evaluatePromo(undefined, { code: "nope", subtotalMnt: 1, now, isFirstOrder: null })).toMatchObject({
      ok: false,
      code: "NOPE",
      reason: "not_found",
    });
    expect(normalizePromoCode(" tal 20 ")).toBe("TAL20");
  });
});

const area = (a: Partial<AreaRule>): AreaRule => ({
  id: "x",
  name: "X",
  nameEn: "X",
  type: "district",
  feeMnt: 5000,
  freeFromMnt: 150000,
  eta: "days:1",
  cashOnDelivery: true,
  storeSlug: null,
  aliases: [],
  ...a,
});
const rules = { days: [1, 2, 3, 4, 5, 6], sameDayCutoff: "14:00" };

describe("delivery (docs/03 §11.3)", () => {
  it("charges the area fee until the free-delivery threshold", () => {
    expect(deliveryFeeFor(area({}), 149999)).toBe(5000);
    expect(deliveryFeeFor(area({}), 150000)).toBe(0);
    expect(deliveryFeeFor(area({ feeMnt: 20000, freeFromMnt: null }), 900000)).toBe(20000);
    expect(deliveryFeeFor(area({ type: "pickup", feeMnt: 0 }), 1000)).toBe(0);
    expect(deliveryFeeFor(area({}), 1000, { freeDelivery: true })).toBe(0);
    expect(deliveryFeeFor(area({}), 1000, { digitalOnly: true })).toBe(0);
  });

  it("delivers same day before 14:00 on working days, otherwise the next working day", () => {
    const sameDay = area({ eta: "same_day" });
    // Friday 2026-12-04 10:00 UB
    expect(deliveryWindow(sameDay, new Date("2026-12-04T02:00:00Z"), rules)).toEqual({
      from: "2026-12-04",
      to: "2026-12-04",
      sameDay: true,
    });
    // Friday 15:00 UB → Saturday
    expect(deliveryWindow(sameDay, new Date("2026-12-04T07:00:00Z"), rules).from).toBe("2026-12-05");
    // Saturday 16:00 UB → Monday (no Sunday deliveries)
    expect(deliveryWindow(sameDay, new Date("2026-12-05T08:00:00Z"), rules).from).toBe("2026-12-07");
  });

  it("counts working days for days:N, skipping Sundays and closed dates", () => {
    // Saturday 2026-12-05 → +1 working day = Monday 12-07
    expect(deliveryWindow(area({ eta: "days:1" }), new Date("2026-12-05T02:00:00Z"), rules).from).toBe("2026-12-07");
    // Monday 2026-12-28, days:1 with 12-29 closed → 12-30
    expect(deliveryWindow(area({ eta: "days:1" }), new Date("2026-12-28T02:00:00Z"), rules, ["2026-12-29"]).from).toBe(
      "2026-12-30",
    );
    const range = deliveryWindow(area({ eta: "days:3-5" }), new Date("2026-12-07T02:00:00Z"), rules);
    expect(range).toEqual({ from: "2026-12-10", to: "2026-12-12", sameDay: false });
  });

  it("finds areas by name, English name or alias", () => {
    const areas = [
      area({ id: "bayanzurkh", name: "Баянзүрх", nameEn: "Bayanzürkh", aliases: ["13-р хороолол", "Амгалан"] }),
      area({ id: "orkhon", name: "Орхон", nameEn: "Orkhon", type: "aimag", aliases: ["Эрдэнэт"] }),
    ];
    expect(matchArea(areas, "Баянзүрх дүүрэг")?.id).toBe("bayanzurkh");
    expect(matchArea(areas, "13-р хороолол")?.id).toBe("bayanzurkh");
    expect(matchArea(areas, "эрдэнэт")?.id).toBe("orkhon");
    expect(matchArea(areas, "orkhon aimag")?.id).toBe("orkhon");
    expect(matchArea(areas, "Хөвсгөл")).toBeUndefined();
  });
});
