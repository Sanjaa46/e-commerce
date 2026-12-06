import { describe, expect, it } from "vitest";
import { passcodeMatches } from "@/lib/auth/lab-access";
import { issueLabToken, verifyLabToken } from "@/lib/auth/lab-token";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { isSameOrigin, safeNext } from "@/lib/http/request";

describe("passwords (scrypt)", () => {
  it("verifies the right password and rejects others", async () => {
    const hash = await hashPassword("Tal-test-2026");
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(await verifyPassword("Tal-test-2026", hash)).toBe(true);
    expect(await verifyPassword("tal-test-2026", hash)).toBe(false);
    // Change one character well inside the key. (The last base64url character carries padding
    // bits, so swapping it can leave the decoded key unchanged: that made this test flaky.)
    const at = hash.length - 10;
    const tampered = `${hash.slice(0, at)}${hash[at] === "A" ? "B" : "A"}${hash.slice(at + 1)}`;
    expect(tampered).not.toBe(hash);
    expect(await verifyPassword("Tal-test-2026", tampered)).toBe(false);
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
  });

  it("enforces a minimal policy", () => {
    expect(passwordProblem("short1")).toBe("too_short");
    expect(passwordProblem("onlyletters")).toBe("needs_letter_and_digit");
    expect(passwordProblem("Тал-2026-нууц")).toBeNull();
  });
});

describe("the /lab passcode gate", () => {
  it("issues tokens that verify, and only for the current passcode", async () => {
    const token = await issueLabToken();
    expect(await verifyLabToken(token)).toBe(true);
    expect(await verifyLabToken(undefined)).toBe(false);
    expect(await verifyLabToken(token.slice(0, -2) + "xx")).toBe(false);
    const original = process.env.LAB_PASSCODE;
    process.env.LAB_PASSCODE = "a-new-passcode";
    expect(await verifyLabToken(token)).toBe(false);
    process.env.LAB_PASSCODE = original;
  });

  it("compares passcodes without leaking length", () => {
    expect(passcodeMatches(process.env.LAB_PASSCODE!)).toBe(true);
    expect(passcodeMatches("wrong")).toBe(false);
  });
});

describe("request helpers", () => {
  const post = (headers: Record<string, string>) =>
    new Request("http://localhost:3000/api/x", { method: "POST", headers });

  it("accepts same-origin posts only", () => {
    expect(isSameOrigin(post({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
    expect(isSameOrigin(post({ origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
    expect(isSameOrigin(post({ "sec-fetch-site": "cross-site", host: "localhost:3000" }))).toBe(false);
    expect(isSameOrigin(post({ "sec-fetch-site": "same-origin", host: "localhost:3000" }))).toBe(true);
  });

  it("only follows safe next targets", () => {
    expect(safeNext("/lab/webhooks", ["/lab"], "/lab")).toBe("/lab/webhooks");
    expect(safeNext("//evil.example", ["/lab"], "/lab")).toBe("/lab");
    expect(safeNext("https://evil.example/lab", ["/lab"], "/lab")).toBe("/lab");
    expect(safeNext("/labx", ["/lab"], "/lab")).toBe("/lab");
    expect(safeNext("/admin?x=1", ["/lab", "/admin"], "/lab")).toBe("/admin?x=1");
  });
});
