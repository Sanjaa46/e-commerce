import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadFixtures } from "@/lib/fixtures/load";
import { formatMnt, formatPhone } from "@/lib/i18n/format";
import { ORDER_SETUP } from "@/lib/voicollo/setup-sheet";

/*
 * The help centre states the facts the bot is tested on (docs/04 §8) — the same numbers
 * as the fixtures, the tools API and Voicollo's setup (docs/03 §11). Copy that drifts from
 * the data would teach Voicollo one answer and the tools another.
 */
const f = loadFixtures();
const page = (name: string, locale: "mn" | "en") =>
  readFileSync(path.join(process.cwd(), "data", "pages", `${name}.${locale}.md`), "utf8");
const help = (topic: string, locale: "mn" | "en") => page(`help/${topic}`, locale);
const rowWith = (markdown: string, name: string) =>
  markdown.split("\n").find((l) => l.startsWith("|") && l.includes(name));

describe("delivery", () => {
  it("every area's fee and free-delivery threshold, in both languages, as data/delivery-areas.json has them", () => {
    for (const area of f.delivery.areas.filter((a) => a.type !== "pickup")) {
      for (const [locale, name] of [
        ["mn", area.name],
        ["en", area.name_en],
      ] as const) {
        const row = rowWith(help("khurgelt", locale), name);
        expect(row, `${locale} ${name}`).toBeDefined();
        expect(row).toContain(formatMnt(area.fee_mnt));
        expect(row).toContain(area.free_from_mnt ? formatMnt(area.free_from_mnt) : "—");
      }
    }
  });

  it("the FAQ's fee answer gives every free-delivery threshold, Nalaikh's 300,000₮ included", () => {
    const faq = JSON.parse(readFileSync(path.join(process.cwd(), "data", "faq.json"), "utf8")) as {
      a: { mn: string; en: string };
    }[];
    const fees = faq.find((q) => q.a.mn.includes("Налайх 12,000₮"))!;
    const thresholds = new Set(f.delivery.areas.map((a) => a.free_from_mnt).filter((n): n is number => n !== null));
    for (const t of thresholds) {
      expect(fees.a.mn).toContain(formatMnt(t));
      expect(fees.a.en).toContain(formatMnt(t));
    }
    expect(fees.a.mn).toContain("Налайхад 300,000₮");
    expect(fees.a.en).toContain("300,000₮ to Nalaikh");
  });

  it("the same-day cut-off and the delivery days", () => {
    expect(help("khurgelt", "mn")).toContain(f.delivery.rules.same_day_cutoff);
    expect(help("khurgelt", "en")).toContain(f.delivery.rules.same_day_cutoff);
    expect(help("khurgelt", "mn")).toContain("Даваа–Бямба");
  });
});

describe("payment", () => {
  it("the bank details of the setup sheet, and cash on delivery in Ulaanbaatar only", () => {
    for (const locale of ["mn", "en"] as const) {
      const md = help("tulbur", locale);
      expect(md).toContain(ORDER_SETUP.bank.account);
      expect(md).toContain(ORDER_SETUP.bank.holder);
      expect(md).toContain(String(ORDER_SETUP.bank.hours));
    }
    const codAreas = f.delivery.areas.filter((a) => a.cod);
    expect(codAreas.every((a) => a.type === "district")).toBe(true);
    expect(help("tulbur", "mn")).toContain("Улаанбаатарын дүүргүүдэд");
  });
});

describe("the bank account's name", () => {
  it("is given exactly as the account holds it wherever a customer pays, in both languages", () => {
    const en = JSON.parse(readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"));
    const mn = JSON.parse(readFileSync(path.join(process.cwd(), "messages", "mn.json"), "utf8"));
    const faq = JSON.parse(readFileSync(path.join(process.cwd(), "data", "faq.json"), "utf8")) as {
      a: { mn: string; en: string };
    }[];
    const transferAnswer = faq.find((q) => q.a.mn.includes(ORDER_SETUP.bank.account))!;
    expect(transferAnswer.a.en).toContain(ORDER_SETUP.bank.holder);
    expect(JSON.stringify(en)).not.toContain("TAL LLC");
    const holders = [en, mn].map((m) => JSON.stringify(m).match(/"holderName":"([^"]+)"/)?.[1]);
    expect(holders).toEqual([ORDER_SETUP.bank.holder, ORDER_SETUP.bank.holder]);
  });
});

describe("returns", () => {
  it("14 days, refunds in 3 working days, courier pick-up 5,000₮", () => {
    expect(help("butsaalt", "mn")).toContain("14 хоногийн дотор");
    expect(help("butsaalt", "mn")).toContain("3 ажлын өдөрт");
    expect(help("butsaalt", "en")).toContain("within 14 days");
    expect(help("butsaalt", "en")).toContain("3 working days");
    for (const locale of ["mn", "en"] as const) expect(help("butsaalt", locale)).toContain("5,000₮");
  });
});

describe("gift cards and membership", () => {
  it("the gift card's amounts are the catalog's, valid one year", () => {
    const card = f.products.find((p) => p.sku === "TAL-G-GC-001")!;
    const amounts = (card.options as { amounts: number[] }).amounts;
    for (const locale of ["mn", "en"] as const) {
      const md = help("belgiin-kart", locale);
      for (const a of amounts) expect(md).toContain(formatMnt(a));
    }
    expect(help("belgiin-kart", "mn")).toContain("1 жил");
    expect(help("belgiin-kart", "en")).toMatch(/1 year|one year/);
  });

  it("points: 1 per 1,000₮, worth 10₮ each, as get_loyalty_points answers", () => {
    const tools = readFileSync(path.join(process.cwd(), "lib", "tools", "answers.ts"), "utf8");
    expect(tools).toContain("value_mnt: customer.points * 10");
    expect(help("gishuunchlel", "mn")).toContain("1,000₮ тутамд 1 оноо");
    expect(help("gishuunchlel", "mn")).toContain("1 оноо = 10₮");
    expect(help("gishuunchlel", "en")).toMatch(/1,000₮/);
    expect(help("gishuunchlel", "en")).toMatch(/10₮/);
  });
});

describe("company pages", () => {
  it("the contact page's phone and address are the flagship store's", () => {
    const flagship = f.stores.find((s) => s.slug === "tuv-delguur")!;
    for (const locale of ["mn", "en"] as const) expect(page("contact", locale)).toContain(formatPhone(flagship.phone));
    expect(page("contact", "mn")).toContain(flagship.address.mn);
    expect(page("contact", "mn")).toContain("Даваа–Бямба 10:00–19:00");
  });
});

describe("formal Mongolian", () => {
  it("never addresses the customer as «чи»", () => {
    const informal = /(^|[^а-яөүё])(чи|чамд|чамайг|чиний|чинь|чамтай)(?=[^а-яөүё]|$)/im;
    const files = [
      ...["khurgelt", "butsaalt", "tulbur", "khemjee", "archilgaa", "belgiin-kart", "gishuunchlel"].map(
        (t) => `help/${t}`,
      ),
      "about",
      "contact",
      "terms",
      "privacy",
    ];
    for (const name of files) expect(informal.test(page(name, "mn")), name).toBe(false);
    expect(informal.test(readFileSync(path.join(process.cwd(), "data", "faq.json"), "utf8"))).toBe(false);
  });
});
