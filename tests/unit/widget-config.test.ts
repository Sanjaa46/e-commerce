import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

/*
 * Contract: docs/03 §1.1 and D-070 — where the storefront loads the widget from, and the
 * Public API's base. The widget's address is a setting of its own, never
 * `${VOICOLLO_API_URL}/widget.js`: with the Public API's address pasted as Voicollo shows
 * it, that gave https://app.voicollo.com/public-api/v1/widget.js, a 404.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-widget-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
const ENV = ["VOICOLLO_WIDGET_KEY", "VOICOLLO_WIDGET_URL", "VOICOLLO_API_URL", "VOICOLLO_USE_STUB"] as const;
for (const name of ENV) delete process.env[name];

const { closeDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { LAB_SETTING, writeLabSetting } = await import("@/lib/lab/settings");
const config = await import("@/lib/voicollo/config");

beforeAll(async () => {
  await migrateDatabase();
});

afterEach(async () => {
  for (const name of ENV) delete process.env[name];
  for (const key of [
    LAB_SETTING.widgetMode,
    LAB_SETTING.voicolloApiUrl,
    LAB_SETTING.voicolloWidgetUrl,
    LAB_SETTING.voicolloWidgetKey,
  ])
    await writeLabSetting(key, null);
});

afterAll(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

describe("the widget script", () => {
  it("comes from Voicollo's own address, whatever the Public API's address is", async () => {
    process.env.VOICOLLO_WIDGET_KEY = "pk_test_0123";
    process.env.VOICOLLO_API_URL = "https://app.voicollo.com/public-api/v1";
    expect(await config.widgetPlan()).toEqual({
      render: true,
      mode: "live",
      src: "https://api.voicollo.com/widget.js",
      key: "pk_test_0123",
      apiUrl: "https://app.voicollo.com",
    });
    expect(await config.voicolloWidgetUrl()).toEqual({ url: "https://api.voicollo.com/widget.js", source: "default" });
  });

  it("can be pointed elsewhere with VOICOLLO_WIDGET_URL, and /lab wins over .env", async () => {
    process.env.VOICOLLO_WIDGET_KEY = "pk_test_0123";
    process.env.VOICOLLO_WIDGET_URL = " https://cdn.voicollo.test/v2/widget.js ";
    expect(await config.widgetPlan()).toMatchObject({ render: true, src: "https://cdn.voicollo.test/v2/widget.js" });
    await writeLabSetting(LAB_SETTING.voicolloWidgetUrl, "http://localhost:4010/widget.js");
    expect(await config.voicolloWidgetUrl()).toEqual({ url: "http://localhost:4010/widget.js", source: "lab" });
    expect(await config.widgetPlan()).toMatchObject({ render: true, src: "http://localhost:4010/widget.js" });
  });

  it("is not put on the pages from an address that is not https", async () => {
    process.env.VOICOLLO_WIDGET_KEY = "pk_test_0123";
    for (const bad of ["http://api.voicollo.com/widget.js", "api.voicollo.com/widget.js", "javascript:alert(1)"]) {
      process.env.VOICOLLO_WIDGET_URL = bad;
      expect(await config.widgetPlan()).toMatchObject({ render: false, reason: "bad_widget_url", src: bad });
    }
  });

  it("still needs a key, and the stub and off modes are as before", async () => {
    expect(await config.widgetPlan()).toEqual({
      render: false,
      reason: "no_key",
      src: "https://api.voicollo.com/widget.js",
      apiUrl: null,
    });
    await writeLabSetting(LAB_SETTING.widgetMode, "stub");
    expect(await config.widgetPlan()).toMatchObject({ render: true, mode: "stub", src: "/voicollo-stub/widget.js" });
    await writeLabSetting(LAB_SETTING.widgetMode, "off");
    process.env.VOICOLLO_WIDGET_KEY = "pk_test_0123";
    expect(await config.widgetPlan()).toMatchObject({ render: false, reason: "off" });
  });
});

describe("the Public API's base", () => {
  it.each([
    ["https://api.voicollo.com", "https://api.voicollo.com"],
    ["https://api.voicollo.com/", "https://api.voicollo.com"],
    ["https://app.voicollo.com/public-api/v1", "https://app.voicollo.com"],
    ["https://app.voicollo.com/public-api/v1/", "https://app.voicollo.com"],
    ["https://app.voicollo.com/public-api", "https://app.voicollo.com"],
    ["  https://gateway.example/voicollo  ", "https://gateway.example/voicollo"],
    ["/public-api/v1", null],
    ["", null],
    [undefined, null],
  ])("%j gives %j", (raw, base) => {
    expect(config.apiBase(raw)).toBe(base);
  });

  it("is read from /lab first, then .env, without the /public-api/v1 the client adds", async () => {
    process.env.VOICOLLO_API_URL = "https://app.voicollo.com/public-api/v1";
    expect(await config.voicolloApiUrl()).toBe("https://app.voicollo.com");
    await writeLabSetting(LAB_SETTING.voicolloApiUrl, "https://api.voicollo.com/public-api/v1");
    expect(await config.voicolloApiUrl()).toBe("https://api.voicollo.com");
  });
});
