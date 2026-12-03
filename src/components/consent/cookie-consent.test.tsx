import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hasConsent, isGrantedIn } from "@/lib/consent/browser";
import { serializeConsent } from "@/lib/consent/cookies";
import { ConsentGate, CookieBanner } from "./cookie-consent";

afterEach(() => vi.unstubAllGlobals());

describe("ConsentGate and the banner on the server", () => {
  it("render nothing before the browser has decided", () => {
    expect(renderToStaticMarkup(<ConsentGate category="marketing"><script data-x="pixel" /></ConsentGate>)).toBe("");
    expect(renderToStaticMarkup(<CookieBanner />)).toBe("");
  });
});

describe("isGrantedIn", () => {
  it("is false for empty or rejected choices and true only for a granted category", () => {
    expect(isGrantedIn("", "marketing")).toBe(false);
    expect(isGrantedIn(serializeConsent({ analytics: false, marketing: false }), "marketing")).toBe(false);
    const v = serializeConsent({ analytics: false, marketing: true });
    expect(isGrantedIn(v, "marketing")).toBe(true);
    expect(isGrantedIn(v, "analytics")).toBe(false);
    expect(isGrantedIn("junk", "necessary")).toBe(true);
  });
});

describe("hasConsent", () => {
  it("is false without a document and for necessary is always true", () => {
    expect(hasConsent("marketing")).toBe(false);
    expect(hasConsent("necessary")).toBe(true);
  });
  it("reads the cookie in the browser", () => {
    const v = serializeConsent({ analytics: true, marketing: false });
    vi.stubGlobal("document", { cookie: `a=1; ps_cookie_consent=${v}` });
    expect(hasConsent("analytics")).toBe(true);
    expect(hasConsent("marketing")).toBe(false);
    vi.stubGlobal("document", { cookie: "ps_cookie_consent=garbage" });
    expect(hasConsent("analytics")).toBe(false);
  });
});
