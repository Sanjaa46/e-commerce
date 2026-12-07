/*
 * /media/docs/tal-faq.md (docs/03 §6.2, docs/04 §8): the help centre's 40 answers as one
 * Markdown document for Voicollo's Documents — Mongolian first, the English after, grouped
 * by topic in the help centre's order. Generated from data/faq.json, so it never drifts.
 */

export type FaqItem = {
  id: string;
  topic: string;
  q: { mn: string; en: string };
  a: { mn: string; en: string };
};

/** Topic headings, in the order the help centre shows them. */
export const FAQ_TOPICS: Record<string, { mn: string; en: string }> = {
  khurgelt: { mn: "Хүргэлт", en: "Delivery" },
  butsaalt: { mn: "Буцаалт, солилт", en: "Returns and exchanges" },
  tulbur: { mn: "Төлбөр", en: "Payment" },
  khemjee: { mn: "Хэмжээ", en: "Sizing" },
  archilgaa: { mn: "Арчилгаа", en: "Care" },
  "belgiin-kart": { mn: "Бэлгийн карт", en: "Gift cards" },
  delguur: { mn: "Дэлгүүр", en: "Stores" },
  gishuunchlel: { mn: "Гишүүнчлэл", en: "Membership" },
};

/**
 * No web address: the file is built before the server knows its SITE_URL, and a wrong
 * domain in Voicollo's Documents would be worse than none.
 */
export function faqMarkdown(items: FaqItem[], phone: string): string {
  const topics = [
    ...Object.keys(FAQ_TOPICS).filter((t) => items.some((i) => i.topic === t)),
    ...new Set(items.map((i) => i.topic).filter((t) => !(t in FAQ_TOPICS))),
  ];
  const section = (locale: "mn" | "en") =>
    topics
      .map((topic) => {
        const name = FAQ_TOPICS[topic]?.[locale] ?? topic;
        const entries = items
          .filter((i) => i.topic === topic)
          .map((i) => `### ${i.q[locale]}\n\n${i.a[locale]}\n`)
          .join("\n");
        return `## ${name}\n\n${entries}`;
      })
      .join("\n");
  return `# ТАЛ — Түгээмэл асуулт, хариулт

Ноолуур, эсгий бүтээгдэхүүний ТАЛ дэлгүүрийн ${items.length} асуулт, хариулт. Дэлгэрэнгүйг вэб сайтын «Тусламж» хэсгээс эсвэл ${phone} утсаар лавлана уу.

${section("mn")}
---

# ТАЛ — Frequently asked questions (English)

The ${items.length} answers of ТАЛ's help centre, in English. More in the website's Help section, or call ${phone}.

${section("en")}`;
}
