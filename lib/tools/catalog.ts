/*
 * The tools as they are entered in Voicollo (docs/03 §4): name, method and address,
 * parameters, and «Бот үүнийг хэзээ ашиглах вэ?». /lab/tool-calls shows these to copy.
 */
export const TOOLS = [
  {
    name: "get_site_order_status",
    method: "GET",
    path: "/orders/{order_number}",
    params: "order_number (text, заавал)",
    when: "Вэб сайтаар өгсөн захиалгын (TAL-…) төлөв, хүргэлтийн мэдээллийг захиалгын дугаараар шалгана.",
  },
  {
    name: "get_store_stock",
    method: "GET",
    path: "/stock/{sku}",
    params: "sku (text, заавал)",
    when: "Тодорхой барааны (кодоор) дэлгүүр тус бүрийн үлдэгдлийг шалгана.",
  },
  {
    name: "get_delivery_quote",
    method: "GET",
    path: "/delivery-quote",
    params: "area (text, заавал), total_mnt (integer)",
    when: "Хаяг/дүүрэгт хүргэх төлбөр, хугацааг тооцоолно.",
  },
  {
    name: "get_size_advice",
    method: "GET",
    path: "/size-advice",
    params: "height_cm, weight_kg (integer, заавал), fit (text)",
    when: "Өндөр, жингээр тохирох хэмжээг зөвлөнө.",
  },
  {
    name: "get_stores",
    method: "GET",
    path: "/stores",
    params: "—",
    when: "Дэлгүүрүүдийн хаяг, цагийн хуваарь, утсыг өгнө.",
  },
  {
    name: "check_promo_code",
    method: "POST",
    path: "/promo/validate",
    params: "code (text, заавал), total_mnt (integer)",
    when: "Хөнгөлөлтийн кодыг шалгаж, хөнгөлөлтийн дүнг хэлнэ.",
  },
  {
    name: "request_callback",
    method: "POST",
    path: "/callback-requests",
    params: "name, phone (text, заавал), topic (text)",
    when: "Харилцагч утсаар холбогдохыг хүсвэл хүсэлт үүсгэнэ.",
  },
  {
    name: "get_loyalty_points",
    method: "GET",
    path: "/loyalty/{phone}",
    params: "phone (text, заавал)",
    when: "Гишүүнчлэлийн онооны үлдэгдлийг утасны дугаараар шалгана.",
  },
] as const;

/** Order numbers that misbehave on purpose (docs/03 §4). */
export const TOOL_SWITCHES = ["TAL-0000", "TAL-SLOW", "TAL-HUGE", "TAL-ERROR", "TAL-MOVED"] as const;
