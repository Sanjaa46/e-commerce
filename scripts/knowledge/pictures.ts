import { textPath, textWidth, type Face } from "./svg-text";

/*
 * The four knowledge pictures of docs/03 §6.2 and the widget logo of §1.1, as SVG in the
 * site's palette (docs/02 §3). Text is outlined (svg-text.ts), so the PNGs come out the
 * same on any machine. Voicollo sends these pictures in chat by their tags; their words
 * are the facts the pictures must carry.
 */

const C = {
  felt: "#F3EDE3",
  fleece: "#FBF8F2",
  ink: "#1B1A24",
  stone: "#6B655B",
  line: "#DCD3C4",
  camel: "#B8875A",
  camelDeep: "#8A5A2E",
  oyu: "#1D6F6C",
};

export type Faces = { regular: Face; bold: Face };

const xml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Text in the picture is outlined; <title> and <desc> keep its facts as text (and let tests read them). */
const svg = (w: number, h: number, title: string, desc: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${xml(title)}</title><desc>${xml(desc)}</desc>${body}</svg>`;

/** A stitched border, the site's "felt and stitch" motif. */
const stitch = (x: number, y: number, w: number, h: number) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${C.camel}" stroke-width="3" stroke-dasharray="14 10" rx="6"/>`;

// ── Size charts ──────────────────────────────────────────────────────────────

export type SizeChart = {
  title: { mn: string; en: string };
  columns: string[];
  rows: ({ size: string } & Record<string, unknown>)[];
};

export const MEASURE_LABELS: Record<string, { mn: string; en: string }> = {
  bust_cm: { mn: "Цээж, см", en: "Bust, cm" },
  chest_cm: { mn: "Цээж, см", en: "Chest, cm" },
  waist_cm: { mn: "Бэлхүүс, см", en: "Waist, cm" },
  hips_cm: { mn: "Ташаа, см", en: "Hips, cm" },
  height_cm: { mn: "Өндөр, см", en: "Height, cm" },
  weight_kg: { mn: "Жин, кг", en: "Weight, kg" },
};

const range = (value: unknown) => (Array.isArray(value) ? `${value[0]}–${value[1]}` : String(value ?? "—"));

export function sizeChartSvg(chart: SizeChart, faces: Faces, note: string): string {
  const W = 1600;
  const cols = ["size", ...chart.columns];
  const pad = 96;
  const colW = (W - pad * 2) / cols.length;
  const rowH = 96;
  const top = 300;
  const noteLines = wrap(faces.regular, note, W - pad * 2, 28);
  const noteY = top + rowH * (chart.rows.length + 1) + 80;
  const H = noteY + (noteLines.length - 1) * 40 + 96;
  const parts: string[] = [`<rect width="${W}" height="${H}" fill="${C.felt}"/>`, stitch(32, 32, W - 64, H - 64)];
  parts.push(textPath(faces.bold, "ТАЛ", pad, 150, 44, { fill: C.camelDeep, tracking: 6 }));
  parts.push(textPath(faces.bold, chart.title.mn, pad + 150, 150, 56, { fill: C.ink }));
  parts.push(textPath(faces.regular, chart.title.en, pad + 150, 205, 34, { fill: C.stone }));
  // header row
  parts.push(`<rect x="${pad}" y="${top}" width="${W - pad * 2}" height="${rowH}" fill="${C.ink}" rx="4"/>`);
  cols.forEach((c, i) => {
    const label = c === "size" ? { mn: "Хэмжээ", en: "Size" } : (MEASURE_LABELS[c] ?? { mn: c, en: c });
    const cx = pad + colW * i + colW / 2;
    parts.push(textPath(faces.bold, label.mn, cx, top + 44, 30, { anchor: "middle", fill: C.fleece }));
    parts.push(textPath(faces.regular, label.en, cx, top + 78, 22, { anchor: "middle", fill: C.line }));
  });
  chart.rows.forEach((row, r) => {
    const y = top + rowH * (r + 1);
    if (r % 2 === 0)
      parts.push(`<rect x="${pad}" y="${y}" width="${W - pad * 2}" height="${rowH}" fill="${C.fleece}"/>`);
    parts.push(
      `<line x1="${pad}" y1="${y + rowH}" x2="${W - pad}" y2="${y + rowH}" stroke="${C.line}" stroke-width="2"/>`,
    );
    cols.forEach((c, i) => {
      const cx = pad + colW * i + colW / 2;
      const text = c === "size" ? row.size : range(row[c]);
      parts.push(
        textPath(c === "size" ? faces.bold : faces.regular, text, cx, y + 60, c === "size" ? 40 : 36, {
          anchor: "middle",
          fill: c === "size" ? C.camelDeep : C.ink,
        }),
      );
    });
  });
  noteLines.forEach((line, i) => parts.push(textPath(faces.regular, line, pad, noteY + i * 40, 28, { fill: C.stone })));
  const desc = chart.rows
    .map(
      (row) =>
        `${row.size}: ${chart.columns.map((c) => `${(MEASURE_LABELS[c] ?? { mn: c }).mn} ${range(row[c])}`).join(", ")}`,
    )
    .join("; ");
  return svg(W, H, `${chart.title.mn} · ${chart.title.en}`, `${desc}. ${note}`, parts.join(""));
}

function wrap(face: Face, text: string, max: number, size: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(face, next, size) > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// ── Care symbols ─────────────────────────────────────────────────────────────

/** The care labels on ТАЛ's cashmere and felt, with what each means (ISO 3758 shapes). */
export const CARE_SYMBOLS = [
  { key: "hand-wash", mn: "Гараар угаана, 30°C хүртэл", en: "Hand wash, up to 30°C" },
  { key: "no-bleach", mn: "Цайруулагч хэрэглэхгүй", en: "Do not bleach" },
  { key: "dry-flat", mn: "Хэвтээ байдлаар хатаана", en: "Dry flat" },
  { key: "no-tumble", mn: "Машинд хатаахгүй", en: "Do not tumble dry" },
  { key: "iron-low", mn: "Бага халуунаар индүүднэ", en: "Iron on low heat" },
  { key: "dry-clean", mn: "Хими цэвэрлэгээ болно", en: "Dry clean" },
] as const;

function symbol(key: (typeof CARE_SYMBOLS)[number]["key"], cx: number, cy: number, faces: Faces): string {
  const s = `stroke="${C.ink}" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"`;
  const cross = `<path d="M ${cx - 70} ${cy - 62} L ${cx + 70} ${cy + 62} M ${cx + 70} ${cy - 62} L ${cx - 70} ${cy + 62}" ${s}/>`;
  switch (key) {
    case "hand-wash":
      return `<path d="M ${cx - 80} ${cy - 30} L ${cx - 62} ${cy + 55} L ${cx + 62} ${cy + 55} L ${cx + 80} ${cy - 30}" ${s}/><path d="M ${cx - 80} ${cy - 30} q 20 -16 40 0 t 40 0 t 40 0 t 40 0" ${s}/><path d="M ${cx - 10} ${cy - 50} l 18 -38 m 6 40 l 16 -42 m 8 46 l 14 -40 m -46 50 c -14 -6 -30 -20 -44 -10" ${s}/>${textPath(faces.bold, "30°", cx, cy + 34, 34, { anchor: "middle", fill: C.ink })}`;
    case "no-bleach":
      return `<path d="M ${cx} ${cy - 66} L ${cx + 76} ${cy + 56} L ${cx - 76} ${cy + 56} Z" ${s}/>${cross}`;
    case "dry-flat":
      return `<rect x="${cx - 66}" y="${cy - 62}" width="132" height="124" rx="6" ${s}/><path d="M ${cx - 40} ${cy} L ${cx + 40} ${cy}" ${s}/>`;
    case "no-tumble":
      return `<rect x="${cx - 66}" y="${cy - 62}" width="132" height="124" rx="6" ${s}/><circle cx="${cx}" cy="${cy}" r="46" ${s}/>${cross}`;
    case "iron-low":
      return `<path d="M ${cx - 80} ${cy + 46} L ${cx + 80} ${cy + 46} L ${cx + 80} ${cy - 6} C ${cx + 80} ${cy - 40} ${cx + 50} ${cy - 46} ${cx + 20} ${cy - 46} L ${cx - 30} ${cy - 46} C ${cx - 60} ${cy - 46} ${cx - 74} ${cy - 10} ${cx - 80} ${cy + 46} Z" ${s}/><path d="M ${cx + 20} ${cy - 46} L ${cx + 20} ${cy - 70} L ${cx - 40} ${cy - 70}" ${s}/><circle cx="${cx + 8}" cy="${cy + 14}" r="8" fill="${C.ink}"/>`;
    case "dry-clean":
      return `<circle cx="${cx}" cy="${cy}" r="66" ${s}/>${textPath(faces.bold, "P", cx, cy + 26, 76, { anchor: "middle", fill: C.ink })}`;
  }
}

export function careSymbolsSvg(faces: Faces): string {
  const W = 1600;
  const H = 1000;
  const parts: string[] = [`<rect width="${W}" height="${H}" fill="${C.felt}"/>`, stitch(32, 32, W - 64, H - 64)];
  parts.push(textPath(faces.bold, "ТАЛ", 96, 150, 44, { fill: C.camelDeep, tracking: 6 }));
  parts.push(textPath(faces.bold, "Арчилгааны тэмдэг", 246, 150, 56, { fill: C.ink }));
  parts.push(textPath(faces.regular, "Care symbols on ТАЛ cashmere and felt", 246, 205, 34, { fill: C.stone }));
  CARE_SYMBOLS.forEach((sym, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = 300 + col * 500;
    const cy = 370 + row * 330;
    parts.push(
      `<rect x="${cx - 220}" y="${cy - 110}" width="440" height="300" rx="10" fill="${C.fleece}" stroke="${C.line}" stroke-width="2"/>`,
    );
    parts.push(symbol(sym.key, cx, cy, faces));
    parts.push(textPath(faces.bold, sym.mn, cx, cy + 128, 28, { anchor: "middle", fill: C.ink }));
    parts.push(textPath(faces.regular, sym.en, cx, cy + 166, 24, { anchor: "middle", fill: C.stone }));
  });
  return svg(
    W,
    H,
    "Арчилгааны тэмдэг · Care symbols",
    CARE_SYMBOLS.map((sym) => `${sym.mn} (${sym.en})`).join("; "),
    parts.join(""),
  );
}

// ── Store map ────────────────────────────────────────────────────────────────

export type MapStore = { name: string; address: string; phone: string; hours: string };

/**
 * A schematic map of Ulaanbaatar — Peace Avenue, the Tuul river, Zaisan — with the two
 * city stores pinned, and Darkhan (about 220 km north) as an inset. Not to scale.
 */
export function storeMapSvg(stores: { tuv: MapStore; zaisan: MapStore; darkhan: MapStore }, faces: Faces): string {
  const W = 1600;
  const H = 1100;
  const parts: string[] = [`<rect width="${W}" height="${H}" fill="${C.felt}"/>`, stitch(32, 32, W - 64, H - 64)];
  parts.push(textPath(faces.bold, "ТАЛ", 96, 150, 44, { fill: C.camelDeep, tracking: 6 }));
  parts.push(textPath(faces.bold, "Дэлгүүрийн байршил", 246, 150, 56, { fill: C.ink }));
  parts.push(
    textPath(faces.regular, "Store map · Ulaanbaatar and Darkhan (schematic, not to scale)", 246, 205, 30, {
      fill: C.stone,
    }),
  );
  // the city: a map panel
  const mx = 96;
  const my = 260;
  const mw = 960;
  const mh = 720;
  parts.push(
    `<rect x="${mx}" y="${my}" width="${mw}" height="${mh}" rx="10" fill="${C.fleece}" stroke="${C.line}" stroke-width="2"/>`,
  );
  // Peace Avenue east–west, Sükhbaatar Square north of it, the Tuul river to the south
  // and Zaisan beyond it, reached by the road south from the centre.
  const road = my + 230;
  parts.push(
    `<path d="M ${mx + 30} ${road} L ${mx + mw - 30} ${road}" stroke="${C.line}" stroke-width="18" stroke-linecap="round"/>`,
  );
  parts.push(
    textPath(faces.regular, "Энхтайваны өргөн чөлөө · Peace Avenue", mx + 40, road + 40, 22, { fill: C.stone }),
  );
  parts.push(
    `<rect x="${mx + 440}" y="${road - 80}" width="70" height="44" fill="none" stroke="${C.line}" stroke-width="4"/>`,
  );
  parts.push(textPath(faces.regular, "Сүхбаатарын талбай", mx + 425, road - 50, 20, { anchor: "end", fill: C.stone }));
  parts.push(
    `<path d="M ${mx} ${my + 470} C ${mx + 220} ${my + 420} ${mx + 420} ${my + 530} ${mx + 640} ${my + 470} S ${mx + 880} ${my + 420} ${mx + mw} ${my + 450}" stroke="#9CC3C1" stroke-width="22" fill="none" stroke-linecap="round"/>`,
  );
  parts.push(textPath(faces.regular, "Туул гол · Tuul river", mx + 40, my + 420, 22, { fill: C.oyu }));
  parts.push(
    `<path d="M ${mx + 600} ${road} L ${mx + 620} ${my + 430} L ${mx + 640} ${my + 640}" stroke="${C.line}" stroke-width="12" stroke-linecap="round" fill="none"/>`,
  );
  parts.push(textPath(faces.regular, "Зайсан", mx + 690, my + 650, 22, { fill: C.stone }));
  const pin = (x: number, y: number, n: string) =>
    `<path d="M ${x} ${y} c -26 -34 -40 -52 -40 -74 a 40 40 0 0 1 80 0 c 0 22 -14 40 -40 74 z" fill="${C.camelDeep}"/>${textPath(faces.bold, n, x, y - 62, 34, { anchor: "middle", fill: C.fleece })}`;
  parts.push(pin(mx + 600, road, "1"));
  parts.push(pin(mx + 640, my + 640, "2"));
  // the legend, with the facts a customer asks for
  const lx = mx + mw + 48;
  const entry = (n: string, s: MapStore, y: number) => {
    const lines = [
      textPath(faces.bold, `${n}. ${s.name}`, lx, y, 30, { fill: C.ink }),
      ...wrap(faces.regular, s.address, W - lx - 96, 24).map((l, i) =>
        textPath(faces.regular, l, lx, y + 40 + i * 32, 24, { fill: C.ink }),
      ),
    ];
    const after = y + 40 + wrap(faces.regular, s.address, W - lx - 96, 24).length * 32;
    const hours = s.hours.split(" · ").flatMap((part) => wrap(faces.regular, part, W - lx - 96, 22));
    hours.forEach((l, i) => lines.push(textPath(faces.regular, l, lx, after + 4 + i * 30, 22, { fill: C.stone })));
    lines.push(textPath(faces.regular, s.phone, lx, after + 38 + (hours.length - 1) * 30, 22, { fill: C.stone }));
    return lines.join("");
  };
  parts.push(entry("1", stores.tuv, my + 40));
  parts.push(entry("2", stores.zaisan, my + 300));
  // Darkhan inset
  parts.push(
    `<rect x="${lx - 16}" y="${my + 540}" width="${W - lx - 80}" height="180" rx="10" fill="${C.fleece}" stroke="${C.line}" stroke-width="2"/>`,
  );
  parts.push(
    `<path d="M ${lx + 20} ${my + 600} l 0 -36 l -14 18 m 14 -18 l 14 18" stroke="${C.camelDeep}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  );
  parts.push(textPath(faces.bold, `3. ${stores.darkhan.name}`, lx + 50, my + 590, 28, { fill: C.ink }));
  parts.push(textPath(faces.regular, "Улаанбаатараас хойш ≈220 км", lx + 50, my + 626, 22, { fill: C.stone }));
  wrap(faces.regular, stores.darkhan.address, W - lx - 190, 22)
    .slice(0, 2)
    .forEach((l, i) => parts.push(textPath(faces.regular, l, lx + 50, my + 660 + i * 30, 22, { fill: C.ink })));
  const facts = (n: string, s: MapStore) => `${n}. ${s.name}: ${s.address}; ${s.hours}; ${s.phone}`;
  return svg(
    W,
    H,
    "Дэлгүүрийн байршил · Store map",
    [
      facts("1", stores.tuv),
      facts("2", stores.zaisan),
      `${facts("3", stores.darkhan)} (Улаанбаатараас хойш ≈220 км)`,
    ].join(" | "),
    parts.join(""),
  );
}

// ── The widget logo ──────────────────────────────────────────────────────────

/** docs/03 §1.1's logo: «ТАЛ» in camel on the widget's ink header colour, square. */
export function brandMarkSvg(faces: Faces): string {
  const S = 512;
  const size = 168;
  const tracking = 14;
  const w = textWidth(faces.bold, "ТАЛ", size, tracking);
  return svg(
    S,
    S,
    "ТАЛ",
    "ТАЛ — ноолуур, эсгий бүтээгдэхүүний дэлгүүр",
    `<rect width="${S}" height="${S}" fill="${C.ink}"/><rect x="28" y="28" width="${S - 56}" height="${S - 56}" fill="none" stroke="${C.camel}" stroke-width="4" stroke-dasharray="16 11"/>${textPath(faces.bold, "ТАЛ", S / 2 - w / 2, S / 2 + size * 0.36, size, { fill: C.camel, tracking })}`,
  );
}
