import { fold, shade, stitchLine, volume, type Paint, type Texture } from "./art";

/*
 * One silhouette per kind of product, drawn front-on in the 1000 × 1250 viewBox.
 * `draw` returns SVG markup; `floor` is where the soft shadow goes.
 */

export type Motif = "cable" | "mountains" | "camel" | "snowflake" | "knot" | null;

export type Look = {
  base: string;
  accent: string;
  texture: Texture;
  gauge: number;
  motif: Motif;
};

export type ShapeKind =
  | "sweater"
  | "turtleneck"
  | "vneck"
  | "relaxed"
  | "shortsleeve"
  | "cardigan"
  | "vcardigan"
  | "longcardigan"
  | "croppedcardigan"
  | "beltedcardigan"
  | "pocketcardigan"
  | "coat"
  | "dbcoat"
  | "wrapcoat"
  | "shortcoat"
  | "dress"
  | "turtledress"
  | "shortdress"
  | "mensweater"
  | "quarterzip"
  | "polo"
  | "vest"
  | "buttonvest"
  | "kidsweater"
  | "kidscardigan"
  | "kidscoat"
  | "kidsdress"
  | "hatscarf"
  | "blanket"
  | "throw"
  | "cushion"
  | "rug"
  | "roundrug"
  | "shirdeg"
  | "scarf"
  | "wrap"
  | "shawl"
  | "beanie"
  | "pompomhat"
  | "gloves"
  | "mittens"
  | "socks"
  | "slippers"
  | "soleslippers"
  | "giftcard"
  | "testbox";

export type Drawn = { svg: string; floor: { cx: number; y: number; rx: number } };

const NECK = "M 415 290 C 450 335, 550 335, 585 290";
const SWEATER =
  "M 415 290 C 450 335, 550 335, 585 290 L 725 340 C 790 365, 820 430, 838 520 L 885 930 L 775 950 L 712 590 L 705 1030 L 295 1030 L 288 590 L 225 950 L 115 930 L 162 520 C 180 430, 210 365, 275 340 Z";
const CROPPED =
  "M 415 290 C 450 335, 550 335, 585 290 L 725 340 C 790 365, 820 430, 838 520 L 885 930 L 775 950 L 712 590 L 707 830 L 293 830 L 288 590 L 225 950 L 115 930 L 162 520 C 180 430, 210 365, 275 340 Z";
const LONG =
  "M 415 290 C 450 335, 550 335, 585 290 L 725 340 C 790 365, 820 430, 838 520 L 885 960 L 775 980 L 712 590 L 730 1160 L 270 1160 L 288 590 L 225 980 L 115 960 L 162 520 C 180 430, 210 365, 275 340 Z";
const SHORT_SLEEVE =
  "M 415 290 C 450 335, 550 335, 585 290 L 725 340 C 785 362, 815 420, 832 480 L 862 600 L 752 625 L 712 590 L 705 1030 L 295 1030 L 288 590 L 248 625 L 138 600 L 168 480 C 185 420, 215 362, 275 340 Z";
const COAT =
  "M 412 282 L 588 282 L 735 330 C 800 355, 830 425, 845 520 L 890 1000 L 780 1018 L 722 600 L 748 1165 L 252 1165 L 278 600 L 220 1018 L 110 1000 L 155 520 C 170 425, 200 355, 265 330 Z";
const SHORT_COAT =
  "M 412 282 L 588 282 L 735 330 C 800 355, 830 425, 845 520 L 890 980 L 780 998 L 722 600 L 730 990 L 270 990 L 278 600 L 220 998 L 110 980 L 155 520 C 170 425, 200 355, 265 330 Z";
const DRESS =
  "M 420 290 C 455 330, 545 330, 580 290 L 690 325 C 760 350, 790 420, 806 500 L 852 905 L 755 922 L 705 575 L 672 650 L 770 1165 L 230 1165 L 328 650 L 295 575 L 245 922 L 148 905 L 194 500 C 210 420, 240 350, 310 325 Z";
const SHORT_DRESS =
  "M 420 290 C 455 330, 545 330, 580 290 L 690 325 C 745 345, 775 395, 790 450 L 815 560 L 718 585 L 705 575 L 672 650 L 760 1090 L 240 1090 L 328 650 L 295 575 L 282 585 L 185 560 L 210 450 C 225 395, 255 345, 310 325 Z";
const VEST =
  "M 412 290 L 500 470 L 588 290 L 690 322 C 676 420, 688 500, 722 565 L 712 1025 L 288 1025 L 278 565 C 312 500, 324 420, 310 322 Z";

const SWEATER_FOLDS = [
  "M 340 700 C 380 760, 380 840, 350 905",
  "M 645 650 C 612 720, 622 800, 652 860",
  "M 200 600 C 214 650, 202 720, 190 780",
  "M 800 600 C 786 650, 798 720, 810 780",
];

function body(p: Paint, d: string, look: Look): string {
  return `<path d="${d}" fill="${p.texture(look.texture, look.base, look.gauge)}"/>`;
}

function hemRib(p: Paint, look: Look, y0: number, y1: number, x0 = 295, x1 = 705): string {
  return `<path d="M ${x0 + 1} ${y0} L ${x1 - 1} ${y0} L ${x1} ${y1} L ${x0} ${y1} Z" fill="${p.rib(look.base)}"/>`;
}

function cuffs(p: Paint, look: Look, long = false): string {
  const dy = long ? 30 : 0;
  return `<path d="M 121 ${886 + dy} L 219 ${905 + dy} L 225 ${950 + dy} L 115 ${930 + dy} Z" fill="${p.rib(look.base)}"/>
<path d="M 781 ${905 + dy} L 879 ${886 + dy} L 885 ${930 + dy} L 775 ${950 + dy} Z" fill="${p.rib(look.base)}"/>`;
}

function crewNeck(look: Look): string {
  const inside = shade(look.base, -0.42);
  return `<path d="M 415 290 C 450 268, 550 268, 585 290 C 550 335, 450 335, 415 290 Z" fill="${inside}"/>
<path d="${NECK}" fill="none" stroke="${shade(look.base, -0.08)}" stroke-width="24" stroke-linecap="round"/>
<path d="${NECK}" fill="none" stroke="${shade(look.base, 0.12)}" stroke-width="6" stroke-linecap="round" stroke-dasharray="3 7" opacity=".7"/>`;
}

function vNeck(look: Look, bottom = 440): string {
  const inside = shade(look.base, -0.42);
  return `<path d="M 415 290 L 500 ${bottom} L 585 290 C 550 300, 450 300, 415 290 Z" fill="${inside}"/>
<path d="M 415 290 L 500 ${bottom} L 585 290" fill="none" stroke="${shade(look.base, -0.08)}" stroke-width="20" stroke-linejoin="round" stroke-linecap="round"/>`;
}

function collar(p: Paint, look: Look, top = 205): string {
  // The lower edge dips below the body's neckline (y ≈ 324) so no backdrop shows between them.
  return `<path d="M 425 ${top} L 575 ${top} L 588 302 C 548 342, 452 342, 412 302 Z" fill="${p.rib(look.base, 10)}"/>
<path d="M 425 ${top} L 575 ${top}" stroke="${shade(look.base, -0.25)}" stroke-width="5"/>
<path d="M 418 ${(top + 302) / 2 + 8} C 460 ${(top + 302) / 2 + 22}, 540 ${(top + 302) / 2 + 22}, 582 ${(top + 302) / 2 + 8}" fill="none" stroke="${shade(look.base, -0.3)}" stroke-width="4" opacity=".5"/>`;
}

function buttons(xs: number[], ys: number[], color = "#5B4636", r = 11): string {
  return xs
    .flatMap((x) =>
      ys.map(
        (y) =>
          `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.35}" fill="#fff" opacity=".25"/>`,
      ),
    )
    .join("");
}

function seams(look: Look): string {
  const c = shade(look.base, -0.3);
  return `<path d="M 275 340 C 288 430, 292 510, 288 590" fill="none" stroke="${c}" stroke-width="3" opacity=".6"/>
<path d="M 725 340 C 712 430, 708 510, 712 590" fill="none" stroke="${c}" stroke-width="3" opacity=".6"/>`;
}

function folds(look: Look, list = SWEATER_FOLDS): string {
  return list.map((d) => fold(d, shade(look.base, -0.45))).join("");
}

/** Cable panels clipped to the garment. */
function cables(p: Paint, look: Look, clip: string, xs: number[]): string {
  const dark = shade(look.base, -0.32);
  const light = shade(look.base, 0.18);
  const twists = xs
    .map((x) => {
      const segs: string[] = [];
      for (let y = 300; y < 1180; y += 120) {
        segs.push(`M ${x - 26} ${y} C ${x - 26} ${y + 40}, ${x + 26} ${y + 60}, ${x + 26} ${y + 120}`);
        segs.push(`M ${x + 26} ${y} C ${x + 26} ${y + 40}, ${x - 26} ${y + 60}, ${x - 26} ${y + 120}`);
      }
      const d = segs.join(" ");
      return `<path d="${d}" fill="none" stroke="${dark}" stroke-width="22" opacity=".5"/><path d="${d}" fill="none" stroke="${light}" stroke-width="10" opacity=".55"/><path d="M ${x - 52} 280 V 1180 M ${x + 52} 280 V 1180" stroke="${dark}" stroke-width="5" opacity=".4"/>`;
    })
    .join("");
  return `<g clip-path="${p.clip(clip)}">${twists}</g>`;
}

/** A jacquard band: mountains (Алтай), snowflakes, or a Bactrian camel (Тэмээ). */
function jacquard(p: Paint, look: Look, clip: string, kind: Motif, y = 520): string {
  const c = look.accent;
  let art = "";
  if (kind === "mountains") {
    const peaks: string[] = [];
    for (let x = 100; x < 920; x += 80) peaks.push(`L ${x + 40} ${y - 70} L ${x + 80} ${y}`);
    art = `<path d="M 100 ${y} ${peaks.join(" ")} L 920 ${y + 30} L 100 ${y + 30} Z" fill="${c}"/><path d="M 100 ${y - 92} H 920 M 100 ${y + 52} H 920" stroke="${c}" stroke-width="10" stroke-dasharray="14 10"/>`;
  } else if (kind === "snowflake") {
    const flakes: string[] = [];
    for (let x = 140; x < 900; x += 110) {
      flakes.push(
        `<g transform="translate(${x} ${y})" stroke="${c}" stroke-width="7" stroke-linecap="round"><path d="M0 -34 V34 M-29 -17 L29 17 M-29 17 L29 -17"/></g>`,
      );
    }
    art =
      flakes.join("") +
      `<path d="M 100 ${y - 60} H 920 M 100 ${y + 60} H 920" stroke="${c}" stroke-width="8" stroke-dasharray="12 8"/>`;
  } else if (kind === "camel") {
    art = `<g transform="translate(500 ${y}) scale(1.15)" fill="${c}"><path d="M -120 40 C -110 -10, -80 -40, -55 -40 C -40 -40, -35 -70, -15 -70 C 5 -70, 10 -40, 22 -40 C 34 -40, 40 -70, 60 -70 C 80 -70, 85 -30, 95 -10 L 118 -40 C 125 -52, 140 -52, 146 -42 L 150 -30 L 132 -24 L 115 20 L 112 70 L 98 70 L 96 30 L 60 32 L 56 70 L 42 70 L 40 34 L -40 34 L -44 70 L -58 70 L -62 34 L -88 30 L -92 70 L -106 70 L -110 30 Z"/></g>`;
  } else if (kind === "knot") {
    art = knot(c, 500, y, 1.6, 8);
  }
  return `<g clip-path="${p.clip(clip)}">${art}</g>`;
}

/** Өлзий хээ, drawn as in the site's mark (components/ornaments/Olzii). */
export function knot(color: string, cx: number, cy: number, scale: number, width: number): string {
  return `<g transform="translate(${cx} ${cy}) scale(${scale}) rotate(45) translate(-50 -50)" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><rect x="30" y="30" width="40" height="40"/><path d="M30 43.3h40M30 56.7h40M43.3 30v40M56.7 30v40"/><path d="M30 37 A 9 9 0 1 1 37 30 M63 30 A 9 9 0 1 1 70 37 M70 63 A 9 9 0 1 1 63 70 M37 70 A 9 9 0 1 1 30 63"/></g>`;
}

function belt(look: Look, y: number, x0: number, x1: number, tie = true): string {
  const c = shade(look.base, -0.12);
  const edge = shade(look.base, -0.35);
  return `<path d="M ${x0} ${y} L ${x1} ${y} L ${x1} ${y + 46} L ${x0} ${y + 46} Z" fill="${c}"/><path d="M ${x0} ${y} H ${x1} M ${x0} ${y + 46} H ${x1}" stroke="${edge}" stroke-width="3" opacity=".6"/>${
    tie
      ? `<path d="M 470 ${y + 10} C 430 ${y - 30}, 420 ${y + 60}, 470 ${y + 36} Z M 530 ${y + 10} C 570 ${y - 30}, 580 ${y + 60}, 530 ${y + 36} Z" fill="${c}" stroke="${edge}" stroke-width="3"/><path d="M 490 ${y + 40} L 470 ${y + 250} L 505 ${y + 252} Z M 510 ${y + 40} L 540 ${y + 230} L 512 ${y + 236} Z" fill="${c}" stroke="${edge}" stroke-width="2"/>`
      : ""
  }`;
}

function lapels(look: Look, depth = 560): string {
  const face = shade(look.base, 0.08);
  const edge = shade(look.base, -0.35);
  const inside = shade(look.base, -0.45);
  return `<path d="M 412 282 L 500 ${depth} L 588 282 Z" fill="${inside}"/>
<path d="M 412 282 L 470 302 L 498 ${depth} L 440 ${depth - 90} L 395 360 Z" fill="${face}" stroke="${edge}" stroke-width="3"/>
<path d="M 588 282 L 530 302 L 502 ${depth} L 560 ${depth - 90} L 605 360 Z" fill="${face}" stroke="${edge}" stroke-width="3"/>`;
}

function garment(p: Paint, kind: ShapeKind, look: Look): string {
  const edge = shade(look.base, -0.3);
  switch (kind) {
    case "sweater":
    case "mensweater":
    case "relaxed": {
      const sx = kind === "relaxed" ? 1.12 : kind === "mensweater" ? 1.06 : 1;
      const motif =
        look.motif === "cable"
          ? cables(p, look, SWEATER, [340, 500, 660])
          : look.motif
            ? jacquard(p, look, SWEATER, look.motif)
            : "";
      return `<g transform="translate(${500 - 500 * sx} 0) scale(${sx} 1)">${body(p, SWEATER, look)}${motif}${volume(p, SWEATER)}${seams(look)}${folds(look)}${hemRib(p, look, 978, 1030)}${cuffs(p, look)}${crewNeck(look)}</g>`;
    }
    case "turtleneck":
      return `${body(p, SWEATER, look)}${volume(p, SWEATER)}${seams(look)}${folds(look)}${hemRib(p, look, 978, 1030)}${cuffs(p, look)}${collar(p, look)}`;
    case "vneck":
      return `${body(p, SWEATER, look)}${volume(p, SWEATER)}${seams(look)}${folds(look)}${hemRib(p, look, 978, 1030)}${cuffs(p, look)}${vNeck(look)}`;
    case "shortsleeve":
      return `${body(p, SHORT_SLEEVE, look)}${volume(p, SHORT_SLEEVE)}${seams(look)}${folds(look, SWEATER_FOLDS.slice(0, 2))}${hemRib(p, look, 978, 1030)}${crewNeck(look)}`;
    case "quarterzip":
      return `<g transform="translate(-30 0) scale(1.06 1)">${body(p, SWEATER, look)}${volume(p, SWEATER)}${seams(look)}${folds(look)}${hemRib(p, look, 978, 1030)}${cuffs(p, look)}${collar(p, look, 240)}<path d="M 500 240 V 470" stroke="#C9C3B8" stroke-width="7"/><path d="M 500 240 V 470" stroke="#8E877B" stroke-width="2" stroke-dasharray="3 4"/><rect x="492" y="300" width="16" height="34" rx="4" fill="#B5AEA2"/></g>`;
    case "polo":
      return `${body(p, SHORT_SLEEVE, look)}${volume(p, SHORT_SLEEVE)}${seams(look)}${hemRib(p, look, 978, 1030)}<path d="M 415 290 L 470 380 L 500 330 Z M 585 290 L 530 380 L 500 330 Z" fill="${shade(look.base, 0.06)}" stroke="${edge}" stroke-width="3"/><path d="M 485 330 H 515 V 480 H 485 Z" fill="${shade(look.base, -0.06)}" stroke="${edge}" stroke-width="2"/>${buttons([500], [360, 410, 455], "#E8E2D6", 8)}`;
    case "cardigan":
    case "vcardigan":
    case "pocketcardigan": {
      const v = kind !== "cardigan";
      const top = v ? 440 : 318;
      const motif = look.motif === "cable" ? cables(p, look, SWEATER, [380, 620]) : "";
      return `${body(p, SWEATER, look)}${motif}${volume(p, SWEATER)}${seams(look)}${folds(look)}${hemRib(p, look, 978, 1030)}${cuffs(p, look)}${v ? vNeck(look) : crewNeck(look)}<path d="M 500 ${top} V 1030" stroke="${shade(look.base, -0.45)}" stroke-width="4"/><path d="M 486 ${top} V 1030 M 514 ${top} V 1030" stroke="${edge}" stroke-width="2" opacity=".6"/>${buttons([500], v ? [490, 600, 710, 820, 930] : [370, 500, 630, 760, 890])}${
        kind === "pocketcardigan"
          ? `<path d="M 320 800 H 440 V 920 H 320 Z M 560 800 H 680 V 920 H 560 Z" fill="${shade(look.base, -0.04)}" stroke="${edge}" stroke-width="3"/>`
          : ""
      }`;
    }
    case "croppedcardigan":
      return `${body(p, CROPPED, look)}${volume(p, CROPPED)}${seams(look)}${hemRib(p, look, 785, 830, 293, 707)}${cuffs(p, look)}${crewNeck(look)}<path d="M 500 318 V 830" stroke="${shade(look.base, -0.45)}" stroke-width="4"/>${buttons([500], [370, 470, 570, 670, 770], "#F1ECE2", 10)}`;
    case "longcardigan":
      return `${body(p, LONG, look)}${volume(p, LONG)}${seams(look)}${folds(look)}<path d="M 470 300 L 500 1160 L 530 300 Z" fill="${shade(look.base, -0.42)}"/><path d="M 452 300 L 488 1160 M 548 300 L 512 1160" stroke="${shade(look.base, -0.1)}" stroke-width="30"/><path d="M 120 ${930} L 230 ${950}" stroke="${edge}" stroke-width="3"/>${belt(look, 640, 290, 710)}<path d="M 330 820 H 440 V 940 H 330 Z M 560 820 H 670 V 940 H 560 Z" fill="${shade(look.base, -0.04)}" stroke="${edge}" stroke-width="3"/>`;
    case "beltedcardigan":
      return `${body(p, SWEATER, look)}${volume(p, SWEATER)}${seams(look)}${folds(look)}${hemRib(p, look, 978, 1030)}${cuffs(p, look)}${lapels(look, 600)}<path d="M 500 600 V 1030" stroke="${edge}" stroke-width="4"/>${belt(look, 660, 292, 708)}`;
    case "coat":
    case "dbcoat":
    case "wrapcoat": {
      const extras =
        kind === "dbcoat"
          ? buttons([455, 545], [640, 760, 880])
          : kind === "wrapcoat"
            ? `<path d="M 500 560 L 600 1165" stroke="${edge}" stroke-width="5"/>${belt(look, 650, 280, 720)}`
            : `<path d="M 500 560 V 1165" stroke="${edge}" stroke-width="4"/>`;
      return `${body(p, COAT, look)}${volume(p, COAT)}${seams(look)}${folds(look, ["M 330 700 C 360 820, 350 960, 320 1100", "M 670 700 C 640 820, 650 960, 680 1100", "M 190 620 C 200 700, 190 800, 180 900", "M 810 620 C 800 700, 810 800, 820 900"])}${lapels(look)}${extras}<path d="M 320 860 L 430 852 M 570 852 L 680 860" stroke="${edge}" stroke-width="5" stroke-linecap="round"/>`;
    }
    case "shortcoat":
      return `${body(p, SHORT_COAT, look)}${volume(p, SHORT_COAT)}${seams(look)}${folds(look, SWEATER_FOLDS.slice(2))}<path d="M 425 250 L 575 250 L 590 300 L 410 300 Z" fill="${shade(look.base, 0.05)}" stroke="${edge}" stroke-width="3"/><path d="M 500 300 V 990" stroke="${edge}" stroke-width="4"/>${buttons([520], [380, 500, 620, 740, 860], "#3E3229", 10)}<path d="M 330 800 L 430 792 M 570 792 L 670 800" stroke="${edge}" stroke-width="5" stroke-linecap="round"/>`;
    case "dress":
    case "turtledress":
    case "shortdress": {
      const d = kind === "shortdress" ? SHORT_DRESS : DRESS;
      return `${body(p, d, look)}${volume(p, d)}${folds(look, ["M 420 700 C 400 850, 380 1000, 350 1140", "M 580 700 C 600 850, 620 1000, 650 1140", "M 500 760 C 505 900, 500 1020, 505 1150"])}${kind === "turtledress" ? collar(p, look) : crewNeck(look)}${kind === "dress" ? belt(look, 640, 324, 676, false) : ""}`;
    }
    case "vest":
    case "buttonvest":
      return `${body(p, VEST, look)}${volume(p, VEST)}${folds(look, SWEATER_FOLDS.slice(0, 2))}${hemRib(p, look, 975, 1025, 288, 712)}<path d="M 690 322 C 676 420, 688 500, 722 565 M 310 322 C 324 420, 312 500, 278 565" fill="none" stroke="${shade(look.base, -0.1)}" stroke-width="18"/><path d="M 412 290 L 500 470 L 588 290" fill="none" stroke="${shade(look.base, -0.1)}" stroke-width="18" stroke-linejoin="round"/>${
        kind === "buttonvest"
          ? `<path d="M 500 470 V 1025" stroke="${edge}" stroke-width="4"/>${buttons([500], [530, 640, 750, 860, 960], "#6B4F3A", 10)}<path d="M 330 780 H 430 M 570 780 H 670" stroke="${edge}" stroke-width="6" stroke-linecap="round"/>`
          : ""
      }`;
    default:
      return "";
  }
}

function kids(p: Paint, kind: ShapeKind, look: Look): string {
  const inner: ShapeKind =
    kind === "kidscardigan"
      ? "cardigan"
      : kind === "kidscoat"
        ? "shortcoat"
        : kind === "kidsdress"
          ? "dress"
          : "sweater";
  const hood =
    kind === "kidscoat"
      ? `<path d="M 405 300 C 380 150, 620 150, 595 300 Z" fill="${p.texture(look.texture, shade(look.base, -0.08), look.gauge)}"/>`
      : "";
  return `<g transform="translate(110 226.6) scale(0.78)">${hood}${garment(p, inner, look)}</g>`;
}

function rod(y: number, x0 = 150, x1 = 850): string {
  return `<path d="M ${x0} ${y} H ${x1}" stroke="#7A5A3E" stroke-width="16" stroke-linecap="round"/><path d="M ${x0} ${y - 4} H ${x1}" stroke="#A07C58" stroke-width="4" stroke-linecap="round" opacity=".7"/><circle cx="${x0}" cy="${y}" r="16" fill="#5E432D"/><circle cx="${x1}" cy="${y}" r="16" fill="#5E432D"/>`;
}

function fringe(x0: number, x1: number, y: number, color: string, length = 60, step = 14): string {
  const lines: string[] = [];
  for (let x = x0 + 6; x < x1 - 4; x += step) lines.push(`M ${x} ${y} l ${(x % 3) - 1} ${length}`);
  return `<path d="${lines.join(" ")}" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;
}

function hanging(
  p: Paint,
  look: Look,
  x0: number,
  x1: number,
  bottom: number,
  opts: { fringe?: boolean; band?: boolean } = {},
): string {
  const back = `M ${x0 + 40} 236 L ${x1 + 40} 236 L ${x1 + 36} ${bottom - 70} L ${x0 + 44} ${bottom - 70} Z`;
  const front = `M ${x0} 236 L ${x1} 236 L ${x1 - 6} ${bottom} L ${x0 + 6} ${bottom} Z`;
  const tex = p.texture(look.texture, look.base, look.gauge);
  const backTex = p.texture(look.texture, shade(look.base, -0.18), look.gauge);
  const bands = opts.band
    ? `<path d="M ${x0 + 6} ${bottom - 120} H ${x1 - 6} M ${x0 + 6} ${bottom - 150} H ${x1 - 6}" stroke="${look.accent}" stroke-width="14"/>`
    : "";
  return `${rod(236)}<path d="${back}" fill="${backTex}"/>${opts.fringe ? fringe(x0 + 44, x1 + 36, bottom - 70, shade(look.base, -0.3), 50) : ""}<path d="${front}" fill="${tex}"/>${bands}${volume(p, front)}${fold(`M ${(x0 + x1) / 2 - 40} 300 C ${(x0 + x1) / 2 - 20} 500, ${(x0 + x1) / 2 - 50} 700, ${(x0 + x1) / 2 - 30} ${bottom - 40}`, shade(look.base, -0.45), 9)}${opts.fringe ? fringe(x0 + 6, x1 - 6, bottom, shade(look.base, -0.15), 60) : ""}${rod(236).split("</path>")[0]}`;
}

function cushion(p: Paint, look: Look, motif: boolean): string {
  const d = "M 240 420 Q 500 455 760 420 Q 725 650 760 880 Q 500 845 240 880 Q 275 650 240 420 Z";
  const glow = p.radial([
    [0, "#fff", 0.18],
    [1, "#fff", 0],
  ]);
  return `<path d="${d}" fill="${p.texture(look.texture, look.base, look.gauge)}"/>${motif ? knot(look.accent, 500, 650, 2.6, 7) : ""}<ellipse cx="500" cy="640" rx="210" ry="170" fill="${glow}"/>${volume(p, d)}<path d="${d}" fill="none" stroke="${shade(look.base, -0.35)}" stroke-width="7"/>${stitchLine("M 300 470 Q 500 500 700 470", shade(look.base, 0.25), 3)}`;
}

function rug(p: Paint, look: Look, kind: ShapeKind): string {
  const tex = p.texture("felt", look.base, 12);
  const thread = shade(look.base, 0.35);
  if (kind === "roundrug") {
    return `<circle cx="500" cy="660" r="330" fill="${tex}"/><circle cx="500" cy="660" r="330" fill="none" stroke="${shade(look.base, -0.3)}" stroke-width="6"/><circle cx="500" cy="660" r="292" fill="none" stroke="${look.accent}" stroke-width="18"/>${stitchLine("M 500 410 A 250 250 0 1 1 499.9 410", thread, 4)}${knot(look.accent, 500, 660, 3.2, 6)}`;
  }
  const x0 = 230,
    y0 = 220,
    x1 = 770,
    y1 = 1030;
  const frame = `M ${x0} ${y0} H ${x1} V ${y1} H ${x0} Z`;
  const inner = `M ${x0 + 48} ${y0 + 48} H ${x1 - 48} V ${y1 - 48} H ${x0 + 48} Z`;
  const scrolls =
    kind === "shirdeg"
      ? Array.from({ length: 6 }, (_, i) => {
          const y = y0 + 130 + i * 120;
          return `<path d="M ${x0 + 110} ${y} c 40 -60 120 -60 140 0 s 100 60 140 0 s 100 -60 140 0" fill="none" stroke="${look.accent}" stroke-width="16" stroke-linecap="round"/>`;
        }).join("")
      : knot(look.accent, 500, 625, 3.4, 7) +
        knot(look.accent, x0 + 110, y0 + 110, 1, 6) +
        knot(look.accent, x1 - 110, y1 - 110, 1, 6);
  return `<path d="${frame}" fill="${tex}"/><path d="${inner}" fill="none" stroke="${look.accent}" stroke-width="22"/>${stitchLine(`M ${x0 + 24} ${y0 + 24} H ${x1 - 24} V ${y1 - 24} H ${x0 + 24} Z`, thread, 4)}${scrolls}<path d="${frame}" fill="none" stroke="${shade(look.base, -0.3)}" stroke-width="6"/>`;
}

function beanie(p: Paint, look: Look, pompom: boolean): string {
  const dome = "M 300 760 C 300 520, 400 430, 500 430 C 600 430, 700 520, 700 760 Z";
  const motif = look.motif === "snowflake" ? jacquard(p, look, dome, "snowflake", 660) : "";
  const ball = pompom
    ? `<circle cx="500" cy="420" r="80" fill="${p.texture("felt", shade(look.base, 0.08), 12, 0.6)}"/><circle cx="480" cy="400" r="30" fill="#fff" opacity=".12"/>`
    : "";
  return `${ball}<path d="${dome}" fill="${p.texture(look.texture, look.base, look.gauge)}"/>${motif}${volume(p, dome)}<path d="M 285 740 H 715 V 880 C 600 900, 400 900, 285 880 Z" fill="${p.rib(look.base, 14)}"/><path d="M 285 740 H 715" stroke="${shade(look.base, -0.3)}" stroke-width="4"/>`;
}

function glove(p: Paint, look: Look, mitten: boolean): string {
  const tex = p.texture(look.texture, look.base, look.gauge);
  const edge = shade(look.base, -0.35);
  const fingers = mitten
    ? `<path d="M 330 520 C 330 430, 520 430, 520 520 L 520 600 L 330 600 Z" fill="${tex}"/><path d="M 340 600 C 380 580, 470 580, 510 600" stroke="${edge}" stroke-width="5" fill="none"/>`
    : [340, 388, 436, 484]
        .map(
          (x, i) =>
            `<path d="M ${x} 620 L ${x} ${470 - (i === 1 || i === 2 ? 30 : 0)} C ${x} ${430 - (i === 1 || i === 2 ? 30 : 0)}, ${x + 40} ${430 - (i === 1 || i === 2 ? 30 : 0)}, ${x + 40} ${470 - (i === 1 || i === 2 ? 30 : 0)} L ${x + 40} 620 Z" fill="${tex}" stroke="${edge}" stroke-width="2"/>`,
        )
        .join("");
  const palm =
    "M 330 600 L 524 600 L 524 680 C 560 640, 610 650, 610 700 C 610 740, 560 780, 524 820 L 524 930 L 330 930 Z";
  return `${fingers}<path d="${palm}" fill="${tex}"/>${volume(p, palm)}<path d="M 330 900 H 524 V 1000 H 330 Z" fill="${p.rib(look.base, 12)}"/>`;
}

function sock(p: Paint, look: Look): string {
  const d =
    "M 380 300 L 520 300 L 520 760 C 520 820, 560 860, 620 860 L 700 860 C 760 860, 790 900, 790 950 C 790 1000, 750 1030, 700 1030 L 560 1030 C 440 1030, 380 960, 380 860 Z";
  const tone = shade(look.base, -0.2);
  return `<path d="${d}" fill="${p.texture(look.texture, look.base, look.gauge)}"/><path d="M 700 860 C 760 860, 790 900, 790 950 C 790 1000, 750 1030, 700 1030 Z" fill="${tone}" opacity=".7"/><path d="M 380 900 C 380 960, 430 1030, 520 1030 L 520 940 C 470 940, 430 920, 380 880 Z" fill="${tone}" opacity=".6"/>${volume(p, d)}<path d="M 380 300 H 520 V 420 H 380 Z" fill="${p.rib(look.base, 12)}"/>`;
}

function slipper(p: Paint, look: Look, sole: boolean): string {
  const d =
    "M 400 360 C 470 360, 500 430, 500 520 C 500 640, 470 720, 470 840 C 470 930, 440 1000, 380 1000 C 320 1000, 290 930, 290 840 C 290 720, 260 640, 260 520 C 260 430, 330 360, 400 360 Z";
  const soleRing = sole ? `<path d="${d}" fill="none" stroke="#6B4A2F" stroke-width="22"/>` : "";
  return `${soleRing}<path d="${d}" fill="${p.texture("felt", look.base, 12)}"/>${volume(p, d)}<ellipse cx="382" cy="810" rx="72" ry="130" fill="${shade(look.base, -0.45)}"/><ellipse cx="382" cy="810" rx="72" ry="130" fill="none" stroke="${shade(look.base, -0.15)}" stroke-width="10"/>${stitchLine("M 300 600 C 330 520, 440 520, 470 600", shade(look.base, 0.35), 3)}`;
}

function giftCard(p: Paint, _look: Look): string {
  const felt = "#F3EDE3";
  const envelope = `<g transform="rotate(-7 520 640)"><rect x="250" y="470" width="520" height="360" rx="6" fill="${p.texture("felt", "#B8875A", 12)}"/><path d="M 250 470 L 510 640 L 770 470" fill="none" stroke="#8A5A2E" stroke-width="5"/></g>`;
  const letters = `<g stroke="${felt}" stroke-width="11" stroke-linecap="square" fill="none"><path d="M 330 520 H 400 M 365 520 V 600"/><path d="M 425 600 L 457 520 L 489 600 M 438 572 H 476"/><path d="M 512 600 C 528 590, 532 560, 540 520 L 572 520 L 572 600"/></g>`;
  return `${envelope}<rect x="250" y="430" width="500" height="300" rx="14" fill="#1B1A24"/>${letters}${stitchLine("M 290 670 C 400 660, 560 680, 710 666", "#B8875A", 3)}<rect x="250" y="430" width="500" height="300" rx="14" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="2"/>`;
}

function testBox(): string {
  return `<path d="M 300 520 L 500 440 L 720 520 L 520 600 Z" fill="#D9BC8C"/><path d="M 300 520 L 520 600 L 520 960 L 300 880 Z" fill="#C9A87A"/><path d="M 520 600 L 720 520 L 720 880 L 520 960 Z" fill="#B39064"/><g clip-path="none"><path d="M 300 690 L 520 770 L 520 830 L 300 750 Z" fill="#D08B2C"/><path d="M 330 702 l 30 11 l -20 42 l -30 -11 Z M 400 727 l 30 11 l -20 42 l -30 -11 Z M 470 753 l 30 11 l -20 42 l -30 -11 Z" fill="#1B1A24"/></g><path d="M 500 440 L 500 470 M 410 476 L 610 556" stroke="#8C6B45" stroke-width="4"/>`;
}

/** Draw a product's silhouette; `floor` positions its shadow. */
export function drawShape(p: Paint, kind: ShapeKind, look: Look): Drawn {
  switch (kind) {
    case "kidsweater":
    case "kidscardigan":
    case "kidscoat":
    case "kidsdress":
      return { svg: kids(p, kind, look), floor: { cx: 500, y: 1050, rx: 300 } };
    case "hatscarf":
      return {
        svg: `<g transform="translate(0 80)">${hanging(p, look, 520, 680, 1000, { fringe: true })}</g><g transform="translate(-120 40) scale(0.8)">${beanie(p, look, false)}</g>`,
        floor: { cx: 470, y: 1080, rx: 320 },
      };
    case "blanket":
      return { svg: hanging(p, look, 190, 810, 1060, { band: true }), floor: { cx: 500, y: 1100, rx: 380 } };
    case "throw":
      return { svg: hanging(p, look, 210, 790, 990, { fringe: true }), floor: { cx: 500, y: 1100, rx: 360 } };
    case "scarf":
      return { svg: hanging(p, look, 405, 595, 1000, { fringe: true }), floor: { cx: 520, y: 1080, rx: 220 } };
    case "wrap":
      return { svg: hanging(p, look, 330, 670, 1000, { fringe: true }), floor: { cx: 520, y: 1080, rx: 300 } };
    case "shawl":
      return {
        svg: hanging(p, look, 300, 700, 1010, { fringe: true, band: true }),
        floor: { cx: 520, y: 1080, rx: 320 },
      };
    case "cushion":
      return { svg: cushion(p, look, look.motif === "knot"), floor: { cx: 500, y: 905, rx: 300 } };
    case "rug":
    case "roundrug":
    case "shirdeg":
      return { svg: rug(p, look, kind), floor: { cx: 500, y: 1050, rx: 320 } };
    case "beanie":
    case "pompomhat":
      return { svg: beanie(p, look, kind === "pompomhat"), floor: { cx: 500, y: 905, rx: 260 } };
    case "gloves":
    case "mittens":
      return {
        svg: `<g transform="translate(-60 40)">${glove(p, look, kind === "mittens")}</g><g transform="translate(1060 80) scale(-1 1)">${glove(p, { ...look, base: shade(look.base, -0.06) }, kind === "mittens")}</g>`,
        floor: { cx: 500, y: 1060, rx: 330 },
      };
    case "socks":
      return {
        svg: `<g transform="translate(-150 -30) scale(0.95)">${sock(p, { ...look, base: shade(look.base, -0.08) })}</g><g transform="translate(40 20)">${sock(p, look)}</g>`,
        floor: { cx: 560, y: 1070, rx: 330 },
      };
    case "slippers":
    case "soleslippers":
      return {
        svg: `${slipper(p, look, kind === "soleslippers")}<g transform="translate(1000 0) scale(-1 1)">${slipper(p, look, kind === "soleslippers")}</g>`,
        floor: { cx: 500, y: 1010, rx: 330 },
      };
    case "giftcard":
      return { svg: giftCard(p, look), floor: { cx: 510, y: 850, rx: 320 } };
    case "testbox":
      return { svg: testBox(), floor: { cx: 510, y: 950, rx: 280 } };
    default:
      return {
        svg: garment(p, kind, look),
        floor: {
          cx: 500,
          y: kind.includes("coat") || kind.includes("dress") || kind === "longcardigan" ? 1185 : 1050,
          rx: 360,
        },
      };
  }
}
