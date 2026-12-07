/*
 * get_size_advice (docs/03 §4) by the rule in data/size-charts.json: weight decides
 * the size; a height above that size's range moves it up one; a relaxed fit moves it
 * up one more; slim keeps it. The tool has no gender, so it answers from both charts.
 */

export type SizeRow = { size: string; height_cm: readonly [number, number]; weight_kg: readonly [number, number] };
export type Fit = "relaxed" | "slim" | "regular";

export function fitOf(
  text: string | null | undefined,
  words: { relaxed: readonly string[]; slim: readonly string[] },
): Fit {
  const value = (text ?? "").trim().toLowerCase();
  if (!value) return "regular";
  if (words.relaxed.some((w) => value.includes(w.toLowerCase()))) return "relaxed";
  if (words.slim.some((w) => value.includes(w.toLowerCase()))) return "slim";
  return "regular";
}

export function sizeFor(rows: readonly SizeRow[], heightCm: number, weightKg: number, fit: Fit) {
  let i = rows.findIndex((r) => weightKg <= r.weight_kg[1]);
  if (i < 0) i = rows.length - 1;
  const byWeight = rows[i]!.size;
  const tall = heightCm > rows[i]!.height_cm[1];
  if (tall) i = Math.min(i + 1, rows.length - 1);
  if (fit === "relaxed") i = Math.min(i + 1, rows.length - 1);
  return { size: rows[i]!.size, byWeight, tall, atLargest: i === rows.length - 1 };
}
