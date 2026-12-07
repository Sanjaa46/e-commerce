/*
 * Formatting rules (docs/02 §4, §12): prices `129,000₮` (comma thousands, no space
 * before ₮, the way Voicollo writes amounts), dates `2026.12.05`, times `14:30` in
 * Ulaanbaatar time (UTC+8, no daylight saving), phones `9900 0012`.
 */
export const UB_OFFSET_MINUTES = 8 * 60;

/** Whole numbers with comma thousands: `2,450`. */
export function formatNumber(value: number): string {
  const sign = value < 0 ? "−" : "";
  const digits = Math.round(Math.abs(value)).toString();
  return `${sign}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

export function formatMnt(amount: number): string {
  return `${formatNumber(amount)}₮`;
}

/** Shift a UTC instant to Ulaanbaatar wall-clock parts. */
export function ubParts(input: Date | string | number) {
  const date = input instanceof Date ? input : new Date(input);
  const shifted = new Date(date.getTime() + UB_OFFSET_MINUTES * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  };
}

const pad = (value: number) => value.toString().padStart(2, "0");

export function formatDate(input: Date | string | number): string {
  const p = ubParts(input);
  return `${p.year}.${pad(p.month)}.${pad(p.day)}`;
}

export function formatTime(input: Date | string | number): string {
  const p = ubParts(input);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** HH:MM:SS in Ulaanbaatar — for event logs, where seconds matter. */
export function formatClock(input: Date | string | number): string {
  const date = input instanceof Date ? input : new Date(input);
  return `${formatTime(date)}:${pad(date.getUTCSeconds())}`;
}

/** Whole minutes, hours or days since an instant, for "2 min ago". */
export function elapsed(from: Date, now = new Date()): { unit: "now" | "minutes" | "hours" | "days"; n: number } {
  const minutes = Math.floor((now.getTime() - from.getTime()) / 60_000);
  if (minutes < 1) return { unit: "now", n: 0 };
  if (minutes < 60) return { unit: "minutes", n: minutes };
  if (minutes < 48 * 60) return { unit: "hours", n: Math.floor(minutes / 60) };
  return { unit: "days", n: Math.floor(minutes / (24 * 60)) };
}

export function formatDateTime(input: Date | string | number): string {
  return `${formatDate(input)} ${formatTime(input)}`;
}

/** ISO calendar date (YYYY-MM-DD) of an instant in Ulaanbaatar. */
export function ubIsoDate(input: Date | string | number): string {
  const p = ubParts(input);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 8 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : phone;
}

export function normalizePhone(input: string): string {
  return input.replace(/\D/g, "").replace(/^976(?=\d{8}$)/, "");
}
