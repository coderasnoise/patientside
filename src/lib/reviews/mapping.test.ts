import { describe, expect, it } from "vitest";
import { mapPublicReviews } from "./mapping";

describe("mapPublicReviews", () => {
  it("maps rows and keeps only the fields the site shows", () => {
    expect(
      mapPublicReviews([
        { id: "a", rating: 5, body: " Great ", display_name: "Ayşe K.", approved_at: "2026-12-01T00:00:00Z", phone: "+90" },
        { id: "b", rating: 4, body: "Fine", display_name: null, approved_at: null },
      ]),
    ).toEqual([
      { id: "a", rating: 5, body: "Great", displayName: "Ayşe K.", approvedAt: "2026-12-01T00:00:00Z" },
      { id: "b", rating: 4, body: "Fine", displayName: null, approvedAt: null },
    ]);
  });

  it("drops malformed rows and non-arrays", () => {
    expect(mapPublicReviews([{ id: "a", rating: 0, body: "x" }, { id: "b", rating: 5, body: "  " }, { rating: 5, body: "x" }])).toEqual([]);
    expect(mapPublicReviews(null)).toEqual([]);
  });
});
