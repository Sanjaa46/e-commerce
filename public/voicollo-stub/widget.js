/*
 * ТАЛ — local stand-in for Voicollo's widget.js (development and tests only).
 *
 * It mimics the page API the site relies on (docs/03 §1.3): `window.Voicollo` with
 * setContext / open / close, announced by the `voicollo:ready` event. The launcher
 * sits inside the 96 × 96 px widget lane, in the corner the site's
 * <html data-widget-corner> names. The panel shows what the site has sent: the
 * cart_value context and the identity token's claims (decoded, NOT verified — the
 * real widget verifies with HS256 on Voicollo's side).
 */
(function () {
  "use strict";
  if (window.Voicollo && window.Voicollo.__stub) return;

  var script =
    document.currentScript ||
    document.querySelector('script[src*="voicollo-stub/widget.js"]') ||
    document.querySelector("script[data-key]");
  var key = (script && script.getAttribute("data-key")) || "";
  var token = (script && script.getAttribute("data-identity-token")) || "";
  var lang = (document.documentElement.getAttribute("lang") || "mn").slice(0, 2) === "en" ? "en" : "mn";

  var TEXT = {
    mn: {
      open: "Чат нээх",
      close: "Чат хаах",
      title: "Voicollo · туршилтын орлуулга",
      note: "Жинхэнэ виджет биш: сайт юу илгээж байгааг харуулна.",
      visitor: "Зочин",
      identity: "Танигдсан харилцагч",
      noToken: "Танигдаагүй (токенгүй)",
      badToken: "Токеныг уншиж чадсангүй",
      expired: "хугацаа дууссан",
      context: "Сүүлд ирсэн контекст",
      none: "Одоогоор ирээгүй",
      log: "Дуудлагууд",
      key: "Түлхүүр",
      launcher: "Асуух",
    },
    en: {
      open: "Open chat",
      close: "Close chat",
      title: "Voicollo · local stub",
      note: "Not the real widget: it shows what the site sends.",
      visitor: "Visitor",
      identity: "Identified customer",
      noToken: "Anonymous (no token)",
      badToken: "Could not read the token",
      expired: "expired",
      context: "Last context",
      none: "Nothing yet",
      log: "Calls",
      key: "Key",
      launcher: "Ask",
    },
  }[lang];

  function decodeToken(value) {
    if (!value) return null;
    try {
      var part = value.split(".")[1];
      var json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
      var bytes = Uint8Array.from(json, function (c) {
        return c.charCodeAt(0);
      });
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) {
      return { __error: true };
    }
  }

  var state = { open: false, context: null, calls: [], claims: decodeToken(token) };

  function record(name, detail) {
    var time = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Ulaanbaatar" });
    state.calls.unshift(time + "  " + name + (detail ? "  " + detail : ""));
    state.calls = state.calls.slice(0, 12);
    if (window.console && console.debug) console.debug("[voicollo-stub]", name, detail || "");
    render();
  }

  // ── DOM (shadow root, so site styles never leak in) ──
  var host = document.createElement("div");
  host.id = "voicollo-stub";
  host.setAttribute("data-voicollo-stub", "");
  var root = host.attachShadow({ mode: "open" });
  var corner = document.documentElement.getAttribute("data-widget-corner") === "left" ? "left" : "right";
  root.innerHTML =
    "<style>" +
    ":host{all:initial}" +
    ".launcher{position:fixed;bottom:20px;" + corner + ":20px;width:56px;height:56px;border-radius:999px;border:0;" +
    "background:#1B1A24;color:#F3EDE3;font:600 12px/1 system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;" +
    "box-shadow:0 12px 40px -12px rgba(27,26,36,.45);z-index:2147483000;display:grid;place-items:center}" +
    ".launcher:focus-visible{outline:2px solid #1D6F6C;outline-offset:3px}" +
    ".launcher i{display:block;width:10px;height:10px;border-radius:999px;background:#B8875A;margin:0 auto 4px}" +
    ".panel{position:fixed;bottom:92px;" + corner + ":20px;width:min(340px,calc(100vw - 40px));max-height:min(460px,calc(100vh - 120px));" +
    "overflow:auto;background:#FBF8F2;color:#1B1A24;border:1px solid #DCD3C4;border-radius:2px;" +
    "box-shadow:0 12px 40px -12px rgba(27,26,36,.35);font:400 13px/1.5 system-ui,sans-serif;z-index:2147483000}" +
    ".panel[hidden]{display:none}" +
    "header{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 14px;background:#1B1A24;color:#F3EDE3}" +
    "header b{font-weight:600;font-size:13px}" +
    "header button{all:unset;cursor:pointer;width:32px;height:32px;display:grid;place-items:center;border-radius:2px;font-size:18px}" +
    "header button:focus-visible{outline:2px solid #B8875A}" +
    "section{padding:10px 14px;border-bottom:1px solid #DCD3C4}" +
    "h3{margin:0 0 4px;font:600 11px/1.3 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#6B655B}" +
    "pre{margin:0;white-space:pre-wrap;word-break:break-word;font:400 12px/1.45 ui-monospace,monospace}" +
    "p{margin:0}" +
    ".muted{color:#6B655B}" +
    "@media (prefers-color-scheme:dark){.panel{background:#1F1E27;color:#F1EBDF;border-color:#33313D}section{border-color:#33313D}.muted,h3{color:#A8A296}}" +
    "</style>" +
    '<div class="panel" role="dialog" aria-modal="false" hidden tabindex="-1"></div>' +
    '<button class="launcher" type="button" aria-expanded="false"><span><i></i></span></button>';

  var panel = root.querySelector(".panel");
  var launcher = root.querySelector(".launcher");
  // The accessible name starts with the visible word (WCAG 2.5.3 Label in Name).
  launcher.setAttribute("aria-label", TEXT.launcher + " — " + TEXT.open + " (Voicollo stub)");
  launcher.querySelector("span").appendChild(document.createTextNode(TEXT.launcher));
  panel.setAttribute("aria-label", TEXT.title);

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function identityText() {
    var c = state.claims;
    if (!c) return TEXT.noToken;
    if (c.__error) return TEXT.badToken;
    var lines = [TEXT.identity + ": " + (c.name || "—")];
    lines.push("sub: " + (c.sub || "—"));
    lines.push("email: " + (c.email || "—") + " · phone: " + (c.phone || "—"));
    if (c.exp) {
      var expired = c.exp * 1000 < Date.now();
      lines.push("exp: " + new Date(c.exp * 1000).toISOString() + (expired ? " (" + TEXT.expired + ")" : ""));
    }
    return lines.join("\n");
  }

  function render() {
    if (!panel) return;
    panel.innerHTML =
      "<header><b>" + escapeHtml(TEXT.title) + '</b><button type="button" aria-label="' + escapeHtml(TEXT.close) + '">×</button></header>' +
      '<section><p class="muted">' + escapeHtml(TEXT.note) + "</p></section>" +
      "<section><h3>" + escapeHtml(TEXT.identity) + "</h3><pre data-stub-identity>" + escapeHtml(identityText()) + "</pre></section>" +
      "<section><h3>" + escapeHtml(TEXT.context) + "</h3><pre data-stub-context>" +
      escapeHtml(state.context ? JSON.stringify(state.context) : TEXT.none) + "</pre></section>" +
      "<section><h3>" + escapeHtml(TEXT.log) + "</h3><pre>" + escapeHtml(state.calls.join("\n") || TEXT.none) + "</pre></section>" +
      "<section><h3>" + escapeHtml(TEXT.key) + '</h3><pre class="muted">' + escapeHtml(key || "—") + "</pre></section>";
    panel.querySelector("header button").addEventListener("click", function () {
      api.close();
      launcher.focus();
    });
  }

  function setOpen(open) {
    state.open = open;
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    launcher.setAttribute("aria-label", TEXT.launcher + " — " + (open ? TEXT.close : TEXT.open) + " (Voicollo stub)");
    if (open) panel.focus();
  }

  var api = {
    __stub: true,
    version: "stub-1",
    setContext: function (context) {
      if (!context || typeof context !== "object") return;
      state.context = Object.assign({}, state.context || {}, context);
      record("setContext", JSON.stringify(context));
    },
    open: function () {
      setOpen(true);
      record("open");
    },
    close: function () {
      setOpen(false);
      record("close");
    },
    toggle: function () {
      state.open ? api.close() : api.open();
    },
    /** Test hook: what the stub has received so far. */
    getState: function () {
      return JSON.parse(JSON.stringify({ open: state.open, context: state.context, claims: state.claims, key: key, calls: state.calls }));
    },
  };

  launcher.addEventListener("click", api.toggle);
  root.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && state.open) {
      api.close();
      launcher.focus();
    }
  });

  function mount() {
    document.body.appendChild(host);
    render();
    window.Voicollo = api;
    window.dispatchEvent(new Event("voicollo:ready"));
  }

  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount, { once: true });
})();
