import { describe, expect, it } from "vitest";
import type { PackageInfo } from "@/lib/packages/mapping";
import { buildPackageTeaser } from "./teaser";

const pkg = (id: string, prices: PackageInfo["prices"]): PackageInfo => ({
  id,
  name: `Package ${id}`,
  description: null,
  durationDays: 14,
  prices,
});

describe("buildPackageTeaser", () => {
  it("formats the price in the requested currency and keeps order", () => {
    const items = buildPackageTeaser([pkg("a", { GBP: 1111, EUR: 1222 }), pkg("b", { GBP: 250000 })], "GBP");
    expect(items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(items[0].fromPrice).toBe("£11.11");
    expect(items[1].fromPrice).toBe("£2,500.00");
  });
  it("uses null when the currency has no price", () => {
    expect(buildPackageTeaser([pkg("a", { GBP: 1111 })], "EUR")[0].fromPrice).toBeNull();
  });
  it("returns an empty list for no packages", () => {
    expect(buildPackageTeaser([], "GBP")).toEqual([]);
  });
});
