import { describe, expect, it } from "vitest";

import { homePage, logoCandidates } from "./site-logo";

describe("logoCandidates", () => {
  it("takes the phone icon first, then big icons, then the declared logo", () => {
    const html = `
      <link rel="icon" href="/favicon-16.png" sizes="16x16">
      <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">
      <link rel="apple-touch-icon" href="https://cdn.site.com/touch.png">
      <meta property="og:image" content="/banner.png">
      <script type="application/ld+json">{"@type":"Organization","logo":{"url":"/brand/logo.png"}}</script>`;
    expect(logoCandidates(html, "https://site.com/")).toEqual([
      "https://cdn.site.com/touch.png",
      "https://site.com/icon-192.png",
      "https://site.com/brand/logo.png",
      "https://site.com/favicon-16.png",
      "https://site.com/apple-touch-icon.png",
      "https://site.com/favicon.png",
      "https://site.com/favicon.svg",
    ]);
  });

  it("still looks in the usual places on a page that names no icon", () => {
    expect(logoCandidates("<html></html>", "https://site.com/")[0]).toBe("https://site.com/apple-touch-icon.png");
  });

  it("reads single quotes and unquoted values, and skips inline data", () => {
    const html = `<link rel='icon' href=/a.svg><link rel="icon" href="data:image/png;base64,AAAA">`;
    expect(logoCandidates(html, "https://site.com/")[0]).toBe("https://site.com/a.svg");
  });
});

describe("homePage", () => {
  it("makes a bare domain an https home page", () => {
    expect(homePage("Inkbound.ai")).toBe("https://inkbound.ai/");
    expect(homePage("http://www.inkbound.ai/pricing?x=1")).toBe("https://www.inkbound.ai/");
  });

  it("refuses anything that is not a public site", () => {
    for (const bad of ["", "localhost", "127.0.0.1", "http://10.0.0.5/", "intranet.local", "not a site"]) {
      expect(homePage(bad)).toBeNull();
    }
  });
});
