/** Every feed of docs/03 §2.2, as /lab/feeds lists it. */
export const FEEDS = [
  { path: "/feeds/products.json", format: "JSON", key: "json" },
  { path: "/feeds/merchant.xml", format: "RSS 2.0 · g:", key: "merchant" },
  { path: "/feeds/products.atom", format: "Atom · g:", key: "atom" },
  { path: "/feeds/products.csv", format: "CSV", key: "csv" },
  { path: "/feeds/products.xlsx", format: "Excel", key: "xlsx" },
  { path: "/feeds/stock.json", format: "JSON", key: "stock" },
  { path: "/feeds/private/products.json", format: "JSON · X-Feed-Token", key: "private" },
  { path: "/feeds/broken/html", format: "HTML", key: "brokenHtml" },
  { path: "/feeds/broken/empty", format: "JSON", key: "brokenEmpty" },
  { path: "/feeds/broken/half", format: "JSON", key: "brokenHalf" },
  { path: "/feeds/broken/slow", format: "JSON · 60 s", key: "brokenSlow" },
] as const;
