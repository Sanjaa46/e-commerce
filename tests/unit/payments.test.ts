import { describe, expect, it } from "vitest";
import {
  cardDigits,
  cardOutcome,
  expiryValid,
  failureReason,
  groupDigits,
  luhnValid,
  paymentStage,
  payState,
  TEST_CARDS,
} from "@/lib/payments/cards";
import { cappedFormData } from "@/lib/http/form";
import { displayName, sniffReceipt } from "@/lib/payments/receipts";

describe("mock card rules", () => {
  it("the four test cards pass Luhn and map to their outcomes (build prompt M2)", () => {
    for (const digits of Object.keys(TEST_CARDS)) expect(luhnValid(digits), digits).toBe(true);
    expect(cardOutcome(cardDigits("4242 4242 4242 4242"))).toBe("succeeds");
    expect(cardOutcome(cardDigits("4000-0000-0000-0002"))).toBe("declined");
    expect(cardOutcome("4000000000003220")).toBe("three_d_secure");
    expect(cardOutcome("4000000000009995")).toBe("pending");
    expect(cardOutcome("5555555555554444")).toBe("unknown");
  });

  it("Luhn refuses typos and non-numbers", () => {
    expect(luhnValid("4242424242424241")).toBe(false);
    expect(luhnValid("4242")).toBe(false);
    expect(luhnValid("4242a24242424242")).toBe(false);
    expect(luhnValid("")).toBe(false);
  });

  it("a card is valid through the end of its expiry month", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    expect(expiryValid("12/26", now)).toBe(true);
    expect(expiryValid("11/26", now)).toBe(false);
    expect(expiryValid("01/27", now)).toBe(true);
    expect(expiryValid("1/2030", now)).toBe(true);
    expect(expiryValid("13/27", now)).toBe(false);
    expect(expiryValid("00/27", now)).toBe(false);
    expect(expiryValid("1227", now)).toBe(false);
  });

  it("groups digits in fours for display", () => {
    expect(groupDigits("4000000000003220")).toBe("4000 0000 0000 3220");
  });
});

describe("payment state", () => {
  const waiting = { status: "awaiting_payment", paymentMethod: "card" };
  const pending = (stage?: string) => ({ status: "pending", meta: stage ? { stage } : { provider: "mock" } });

  it("follows the latest attempt while the order waits", () => {
    expect(payState(waiting, pending())).toBe("pending");
    expect(payState(waiting, pending("otp"))).toBe("otp");
    expect(payState(waiting, pending("bank"))).toBe("bank");
    expect(payState({ ...waiting, paymentMethod: "transfer" }, pending("receipt"))).toBe("receipt");
    expect(payState(waiting, { status: "failed", meta: null })).toBe("failed");
    expect(payState(waiting, { status: "paid", meta: null })).toBe("paid");
  });

  it("cash, settled and cancelled orders have nothing to pay", () => {
    expect(payState({ status: "packing", paymentMethod: "cod" }, pending())).toBe("cod");
    expect(payState({ status: "shipped", paymentMethod: "qpay" }, { status: "paid", meta: null })).toBe("paid");
    expect(payState({ status: "cancelled", paymentMethod: "qpay" }, pending())).toBe("closed");
  });

  it("unknown stages and reasons fall back safely", () => {
    expect(paymentStage({ meta: { stage: "weird" } })).toBe("fresh");
    expect(paymentStage(null)).toBe("fresh");
    expect(failureReason("declined")).toBe("declined");
    expect(failureReason("replaced")).toBe("other");
    expect(failureReason(null)).toBe("other");
  });
});

describe("transfer receipts", () => {
  it("are recognised by their first bytes, not their names", () => {
    expect(sniffReceipt(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe("jpg");
    expect(sniffReceipt(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext).toBe("png");
    expect(sniffReceipt(new TextEncoder().encode("%PDF-1.7"))?.ext).toBe("pdf");
    expect(sniffReceipt(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffReceipt(new Uint8Array())).toBeNull();
  });

  it("keep a display name without paths or markup", () => {
    expect(displayName("C:\\Users\\me\\Хаан банк баримт.png")).toBe("Хаан банк баримт.png");
    expect(displayName("../../etc/passwd")).toBe("passwd");
    expect(displayName("<img src=x>.png")).toBe("img srcx.png");
    expect(displayName("")).toBe("receipt");
  });
});

describe("upload size cap", () => {
  const form = (bytes: number) => {
    const data = new FormData();
    data.set("receipt", new File([new Uint8Array(bytes)], "r.png", { type: "image/png" }));
    return data;
  };
  /** The same multipart body sent as a stream with no Content-Length (chunked). */
  async function chunked(data: FormData) {
    const encoded = new Response(data);
    const type = encoded.headers.get("content-type")!;
    return new Request("http://local/upload", {
      method: "POST",
      body: encoded.body,
      headers: { "content-type": type },
      duplex: "half",
    } as RequestInit);
  }

  it("reads a form under the limit", async () => {
    const result = await cappedFormData(await chunked(form(1000)), 10_000);
    expect(result).toBeInstanceOf(FormData);
    expect(((result as FormData).get("receipt") as File).size).toBe(1000);
  });

  it("refuses a body over the limit, declared or chunked", async () => {
    expect(await cappedFormData(await chunked(form(50_000)), 10_000)).toBe("too_large");
    const declared = new Request("http://local/upload", {
      method: "POST",
      body: "x",
      headers: { "content-length": "50000" },
    });
    expect(await cappedFormData(declared, 10_000)).toBe("too_large");
  });

  it("answers null for a body that is not a form", async () => {
    const plain = new Request("http://local/upload", { method: "POST", body: "hello" });
    expect(await cappedFormData(plain, 10_000)).toBeNull();
  });
});
