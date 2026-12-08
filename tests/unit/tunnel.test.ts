import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientAddressFrom } from "@/lib/http/rate-limit";
import { openedAt } from "@/lib/http/request";
import { addressLight } from "@/lib/lab/status";
import { absoluteUrl, siteAddress, siteUrl } from "@/lib/site";
import {
  checkQuickTunnel,
  parseQuickTunnel,
  quickTunnelOrigin,
  quickTunnelState,
  resetQuickTunnel,
  watchQuickTunnel,
} from "@/lib/tunnel";

/*
 * Running on a laptop behind a Cloudflare quick tunnel (D-065): the site learns its public
 * address from cloudflared's /quicktunnel, prefers it to SITE_URL, and /lab says which
 * address Voicollo is being given.
 */

const METRICS = "http://tunnel:20241";
const env = { SITE_URL: process.env.SITE_URL, PORT: process.env.PORT };

/** A stand-in for cloudflared's metrics server: answers in order, repeating the last. */
function cloudflared(...answers: Array<unknown>) {
  const asked: string[] = [];
  const impl = (async (input: RequestInfo | URL) => {
    asked.push(String(input));
    const next = answers.length > 1 ? answers.shift() : answers[0];
    if (next instanceof Error) throw next;
    if (typeof next === "number") return new Response("", { status: next });
    return Response.json(next);
  }) as typeof fetch;
  return { impl, asked };
}

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetQuickTunnel();
  vi.restoreAllMocks();
  vi.useRealTimers();
  process.env.SITE_URL = env.SITE_URL;
  if (env.PORT === undefined) delete process.env.PORT;
  else process.env.PORT = env.PORT;
});

describe("cloudflared's /quicktunnel answer", () => {
  it("becomes an https origin", () => {
    expect(parseQuickTunnel({ hostname: "warm-felt-river-sky.trycloudflare.com" })).toBe(
      "https://warm-felt-river-sky.trycloudflare.com",
    );
    expect(parseQuickTunnel({ hostname: "  Warm-Felt.TryCloudflare.com/ " })).toBe(
      "https://warm-felt.trycloudflare.com",
    );
    expect(parseQuickTunnel({ hostname: "https://warm-felt.trycloudflare.com" })).toBe(
      "https://warm-felt.trycloudflare.com",
    );
  });

  it("is ignored when empty (a named tunnel) or not a host name", () => {
    for (const body of [
      { hostname: "" },
      { hostname: "localhost" },
      { hostname: "203.0.113.7" },
      { hostname: "evil.example.com/path" },
      { hostname: "a b.trycloudflare.com" },
      { hostname: "javascript:alert(1)" },
      { hostname: 42 },
      {},
      null,
      "warm-felt.trycloudflare.com",
    ])
      expect(parseQuickTunnel(body), JSON.stringify(body)).toBeNull();
  });
});

describe("the site address", () => {
  it("is SITE_URL, as an origin, until a quick tunnel reports one", async () => {
    process.env.SITE_URL = "https://shop-test.example.mn/";
    expect(siteAddress()).toEqual({ url: "https://shop-test.example.mn", source: "env" });

    const fake = cloudflared({ hostname: "warm-felt.trycloudflare.com" });
    await checkQuickTunnel(METRICS, fake.impl);
    expect(fake.asked).toEqual(["http://tunnel:20241/quicktunnel"]);
    expect(siteAddress()).toEqual({ url: "https://warm-felt.trycloudflare.com", source: "tunnel" });
    expect(absoluteUrl("/sitemap.xml")).toBe("https://warm-felt.trycloudflare.com/sitemap.xml");
  });

  it("falls back to http://localhost:<PORT> when SITE_URL is unset or not an http(s) address", () => {
    process.env.PORT = "3100";
    for (const value of ["", "   ", "shop-test.example.mn", "ftp://shop-test.example.mn", "https://"]) {
      process.env.SITE_URL = value;
      expect(siteAddress(), value).toEqual({ url: "http://localhost:3100", source: "default" });
    }
  });

  it("follows a restarted tunnel, keeps the last address while cloudflared is silent, and yields to SITE_URL for a named tunnel", async () => {
    process.env.SITE_URL = "https://shop-test.example.mn";
    const fake = cloudflared(
      { hostname: "first-words.trycloudflare.com" },
      new Error("connect ECONNREFUSED"),
      500,
      { hostname: "second-words.trycloudflare.com" },
      { hostname: "" },
    );
    await checkQuickTunnel(METRICS, fake.impl);
    expect(siteUrl()).toBe("https://first-words.trycloudflare.com");

    await checkQuickTunnel(METRICS, fake.impl); // cloudflared restarting
    expect(siteUrl()).toBe("https://first-words.trycloudflare.com");
    expect(quickTunnelState()?.error).toBe("connect ECONNREFUSED");
    await checkQuickTunnel(METRICS, fake.impl);
    expect(quickTunnelState()?.error).toBe("HTTP 500");

    await checkQuickTunnel(METRICS, fake.impl); // back, with a new address
    expect(siteUrl()).toBe("https://second-words.trycloudflare.com");
    expect(quickTunnelState()?.error).toBeNull();

    await checkQuickTunnel(METRICS, fake.impl); // now a named tunnel: no quick address
    expect(quickTunnelOrigin()).toBeNull();
    expect(siteAddress()).toEqual({ url: "https://shop-test.example.mn", source: "env" });
  });

  it("is watched every 5 s until the tunnel has an address, then every 30 s, once per process", async () => {
    vi.useFakeTimers();
    const fake = cloudflared({ hostname: "" }, { hostname: "" }, { hostname: "warm-felt.trycloudflare.com" });
    vi.spyOn(globalThis, "fetch").mockImplementation(fake.impl);

    watchQuickTunnel(METRICS);
    watchQuickTunnel(METRICS); // a second registration does not start a second watch
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fake.asked).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fake.asked).toHaveLength(3);
    expect(quickTunnelOrigin()).toBe("https://warm-felt.trycloudflare.com");

    await vi.advanceTimersByTimeAsync(29_000);
    expect(fake.asked).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fake.asked).toHaveLength(4);
  });
});

describe("/lab's address light", () => {
  const tunnel = { url: "https://warm-felt.trycloudflare.com", source: "tunnel" as const };
  const configured = { url: "https://shop.tal-test.mn", source: "env" as const };

  it("is green for a public https address that matches where the page was opened", () => {
    expect(addressLight(tunnel, "https://warm-felt.trycloudflare.com")).toMatchObject({ tone: "ok", state: "tunnel" });
    expect(addressLight(configured, "https://shop.tal-test.mn")).toMatchObject({ tone: "ok", state: "env" });
    // on the computer itself, through the local port, is not a mismatch
    expect(addressLight(tunnel, "http://localhost:3000")).toMatchObject({ tone: "ok", state: "tunnel" });
    expect(addressLight(configured, "http://127.0.0.1:3000")).toMatchObject({ tone: "ok", state: "env" });
    expect(addressLight(configured, null)).toMatchObject({ tone: "ok", state: "env" });
  });

  it("is red when the page was opened at another public address, and says where the address comes from", () => {
    expect(addressLight(tunnel, "https://shop.tal-test.mn")).toMatchObject({
      tone: "bad",
      state: "mismatch",
      source: "tunnel",
    });
  });

  it("is red when the page was opened at another public address (a stale SITE_URL)", () => {
    expect(addressLight(configured, "https://warm-felt.trycloudflare.com")).toMatchObject({
      tone: "bad",
      state: "mismatch",
      source: "env",
      site: "https://shop.tal-test.mn",
      opened: "https://warm-felt.trycloudflare.com",
    });
  });

  it("warns while SITE_URL is still .env.example's example, which would send Voicollo nowhere", () => {
    for (const url of ["https://shop-test.example.mn", "https://shop.example.com", "https://shop.test"])
      expect(addressLight({ url, source: "env" }, "http://localhost:3000"), url).toMatchObject({
        tone: "warn",
        state: "example",
      });
  });

  it("warns about the localhost default and plain http, which Voicollo cannot use", () => {
    expect(addressLight({ url: "http://localhost:3000", source: "default" }, "http://localhost:3000")).toMatchObject({
      tone: "warn",
      state: "default",
    });
    expect(addressLight({ url: "http://localhost:3200", source: "env" }, "http://localhost:3200")).toMatchObject({
      tone: "warn",
      state: "http",
    });
  });
});

describe("what a page knows about its request", () => {
  it("takes the visitor's address from the last X-Forwarded-For entry, as Caddy and Cloudflare append it", () => {
    const h = (value?: string) => new Headers(value === undefined ? {} : { "x-forwarded-for": value });
    expect(clientAddressFrom(h("198.51.100.1, 203.0.113.7"))).toBe("203.0.113.7");
    expect(clientAddressFrom(h("2001:db8::7"))).toBe("2001:db8::7");
    expect(clientAddressFrom(h())).toBe("unknown");
    expect(clientAddressFrom(h("<script>"))).toBe("unknown");
  });

  it("knows the origin the browser used", () => {
    expect(openedAt(new Headers({ host: "warm-felt.trycloudflare.com", "x-forwarded-proto": "https" }))).toBe(
      "https://warm-felt.trycloudflare.com",
    );
    expect(
      openedAt(
        new Headers({ host: "app:3000", "x-forwarded-host": "shop-test.example.mn", "x-forwarded-proto": "https" }),
      ),
    ).toBe("https://shop-test.example.mn");
    expect(openedAt(new Headers({ host: "localhost:3000" }))).toBe("http://localhost:3000");
    expect(openedAt(new Headers({ host: "bad host/<x>" }))).toBeNull();
    expect(openedAt(new Headers())).toBeNull();
  });
});
