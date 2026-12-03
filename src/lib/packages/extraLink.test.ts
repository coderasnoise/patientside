import { describe, expect, it } from "vitest";
import { buildExtraPackageLink, extraPackageMessage } from "./extraLink";

const ID = "123e4567-e89b-42d3-a456-426614174000";

describe("buildExtraPackageLink", () => {
  it("builds the checkout deep link on the fixed site URL", () => {
    expect(buildExtraPackageLink(ID, "GBP", "https://example.com")).toBe(
      `https://example.com/checkout?package=${ID}&currency=GBP`,
    );
  });
  it("strips trailing slashes and lowercases the uuid", () => {
    expect(buildExtraPackageLink(ID.toUpperCase(), "EUR", "https://example.com//")).toBe(
      `https://example.com/checkout?package=${ID}&currency=EUR`,
    );
  });
  it("rejects invalid uuid or currency", () => {
    expect(buildExtraPackageLink("nope", "GBP", "https://example.com")).toBeNull();
    expect(buildExtraPackageLink(`${ID}&x=1`, "GBP", "https://example.com")).toBeNull();
    expect(buildExtraPackageLink(ID, "USD", "https://example.com")).toBeNull();
    expect(buildExtraPackageLink(ID, undefined, "https://example.com")).toBeNull();
    expect(buildExtraPackageLink(ID, "gbp", "https://example.com")).toBeNull();
  });
  it("rejects an empty site URL", () => {
    expect(buildExtraPackageLink(ID, "GBP", "  ")).toBeNull();
  });
});

describe("extraPackageMessage", () => {
  it("wraps the link in the English message", () => {
    expect(extraPackageMessage("https://x/y")).toBe("Hello, here is the link for your additional package: https://x/y");
  });
});
