import { describe, expect, it } from "vitest";
import { hasEnded, ownReviewStatusText, pickPeriodToReview, sortReviewsNewestFirst, type OwnReview, type ReviewablePeriod } from "./eligibility";

const NOW = Date.parse("2026-12-06T10:00:00Z");
const period = (id: string, endsAt: string, status = "active"): ReviewablePeriod => ({ id, packageName: id, endsAt, status });
const review = (servicePeriodId: string, createdAt = "2026-12-01T00:00:00Z"): OwnReview => ({
  id: `r-${servicePeriodId}`,
  servicePeriodId,
  rating: 5,
  body: "x",
  status: "pending",
  createdAt,
});

describe("hasEnded", () => {
  it("is true for completed periods and for past end dates the daily job has not marked yet", () => {
    expect(hasEnded(period("a", "2027-01-01T00:00:00Z", "completed"), NOW)).toBe(true);
    expect(hasEnded(period("b", "2026-12-06T09:59:59Z"), NOW)).toBe(true);
    expect(hasEnded(period("c", "2026-12-06T10:00:01Z"), NOW)).toBe(false);
    expect(hasEnded(period("d", "not a date"), NOW)).toBe(false);
  });
});

describe("pickPeriodToReview", () => {
  it("offers the most recently ended period without a review", () => {
    const periods = [
      period("old", "2026-01-01T00:00:00Z", "completed"),
      period("recent", "2026-11-01T00:00:00Z"),
      period("running", "2027-01-01T00:00:00Z"),
    ];
    expect(pickPeriodToReview(periods, [], NOW)?.id).toBe("recent");
    expect(pickPeriodToReview(periods, [review("recent")], NOW)?.id).toBe("old");
    expect(pickPeriodToReview(periods, [review("recent"), review("old")], NOW)).toBeNull();
  });

  it("offers nothing while the only package is still running", () => {
    expect(pickPeriodToReview([period("running", "2027-01-01T00:00:00Z")], [], NOW)).toBeNull();
    expect(pickPeriodToReview([], [], NOW)).toBeNull();
  });
});

describe("own reviews", () => {
  it("describes each status in plain words", () => {
    expect(ownReviewStatusText("pending")).toMatch(/before it appears/);
    expect(ownReviewStatusText("approved")).toMatch(/Published/);
    expect(ownReviewStatusText("rejected")).toMatch(/not shown/);
  });

  it("sorts newest first", () => {
    const sorted = sortReviewsNewestFirst([review("a", "2026-01-01T00:00:00Z"), review("b", "2026-06-01T00:00:00Z")]);
    expect(sorted.map((r) => r.servicePeriodId)).toEqual(["b", "a"]);
  });
});
