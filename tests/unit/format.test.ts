import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatMnt,
  formatPhone,
  formatTime,
  normalizePhone,
  ubIsoDate,
} from "@/lib/i18n/format";
import { localeHref, switchLocaleHref } from "@/lib/i18n/href";

describe("money, dates and phones (docs/02 §12)", () => {
  it("formats tugrik with comma thousands and ₮ after the number", () => {
    expect(formatMnt(129000)).toBe("129,000₮");
    expect(formatMnt(1890000)).toBe("1,890,000₮");
    expect(formatMnt(0)).toBe("0₮");
    expect(formatMnt(19000)).toBe("19,000₮");
    expect(formatMnt(-50000)).toBe("−50,000₮");
  });

  it("shows dates and times in Ulaanbaatar (UTC+8)", () => {
    const instant = new Date("2026-12-04T18:30:00Z"); // 02:30 on the 5th in Ulaanbaatar
    expect(formatDate(instant)).toBe("2026.12.05");
    expect(formatTime(instant)).toBe("02:30");
    expect(formatDateTime(instant)).toBe("2026.12.05 02:30");
    expect(ubIsoDate(instant)).toBe("2026-12-05");
  });

  it("groups phones as 9900 0012 and normalises input", () => {
    expect(formatPhone("99000012")).toBe("9900 0012");
    expect(normalizePhone("+976 9900-0012")).toBe("99000012");
    expect(normalizePhone("9900 0012")).toBe("99000012");
  });
});

describe("language links keep the path (docs/01 §6)", () => {
  it("adds ?lang=en to internal links in English only", () => {
    expect(localeHref("/product/x", "mn")).toBe("/product/x");
    expect(localeHref("/product/x", "en")).toBe("/product/x?lang=en");
    expect(localeHref("/catalog?sort=new", "en")).toBe("/catalog?sort=new&lang=en");
    expect(localeHref("/help#returns", "en")).toBe("/help?lang=en#returns");
    expect(localeHref("https://example.mn/x", "en")).toBe("https://example.mn/x");
    expect(localeHref("/x?lang=en", "en")).toBe("/x?lang=en");
  });

  it("switches language on the same path", () => {
    expect(switchLocaleHref("/product/x", "", "en")).toBe("/product/x?lang=en");
    expect(switchLocaleHref("/catalog", "sort=new&lang=en", "mn")).toBe("/catalog?sort=new&lang=mn");
  });
});
