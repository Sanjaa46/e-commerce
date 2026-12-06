import { describe, expect, it } from "vitest";
import { hoursText, openState } from "@/lib/stores/hours";

const flagship = [
  { days: [1, 2, 3, 4, 5, 6], open: "10:00", close: "20:00" },
  { days: [0], open: "11:00", close: "18:00" },
];
const closed = ["2026-12-29"];
const ub = (iso: string) => new Date(`${iso}+08:00`);

describe("store hours (Ulaanbaatar time)", () => {
  it("is open inside the hours", () => {
    expect(openState(flagship, closed, ub("2026-12-05T12:00:00"))).toEqual({ open: true, closesAt: "20:00" });
  });
  it("opens later today before the opening time", () => {
    expect(openState(flagship, closed, ub("2026-12-05T08:30:00"))).toMatchObject({
      open: false,
      opensAt: "10:00",
      opensOn: "today",
    });
  });
  it("after closing, Saturday night opens Sunday at 11:00", () => {
    expect(openState(flagship, closed, ub("2026-12-05T21:00:00"))).toMatchObject({
      open: false,
      opensAt: "11:00",
      opensOn: "tomorrow",
    });
  });
  it("is closed all day on the stock-count day", () => {
    expect(openState(flagship, closed, ub("2026-12-29T12:00:00"))).toMatchObject({
      open: false,
      reason: "closed_day",
      opensOn: "tomorrow",
    });
  });
  it("prints the week compactly", () => {
    expect(hoursText(flagship, "mn")).toBe("Даваа–Бямба 10:00–20:00 · Ням 11:00–18:00");
    expect(hoursText([{ days: [0, 1, 2, 3, 4, 5, 6], open: "11:00", close: "20:00" }], "en")).toBe(
      "Every day 11:00–20:00",
    );
  });
});
