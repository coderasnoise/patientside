import { describe, expect, it } from "vitest";
import { REVIEW_BODY_MAX, reviewDbErrorMessage, validateReviewInput } from "./validation";

const PERIOD = "30000000-0000-0000-0000-000000000001";

describe("validateReviewInput", () => {
  it("accepts a rating and trimmed text", () => {
    expect(validateReviewInput({ servicePeriodId: PERIOD, rating: "5", body: "  Very helpful.\r\nThank you. " })).toEqual({
      ok: true,
      value: { servicePeriodId: PERIOD, rating: 5, body: "Very helpful.\nThank you." },
    });
  });

  it.each(["", "0", "6", "4.5", "five", null, 3])("rejects rating %j", (rating) => {
    const r = validateReviewInput({ servicePeriodId: PERIOD, rating, body: "Good" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.rating).toBeDefined();
  });

  it("rejects blank and overlong text, counting characters not bytes", () => {
    const blank = validateReviewInput({ servicePeriodId: PERIOD, rating: "4", body: "   " });
    expect(blank.ok === false && blank.errors.body).toBeTruthy();
    const long = validateReviewInput({ servicePeriodId: PERIOD, rating: "4", body: "x".repeat(REVIEW_BODY_MAX + 1) });
    expect(long.ok === false && long.errors.body).toBeTruthy();
    expect(validateReviewInput({ servicePeriodId: PERIOD, rating: "4", body: "ş".repeat(REVIEW_BODY_MAX) }).ok).toBe(true);
  });

  it("rejects a missing or malformed period id", () => {
    for (const id of ["", "abc", undefined, "30000000-0000-0000-0000-00000000000g"]) {
      const r = validateReviewInput({ servicePeriodId: id, rating: "5", body: "Good" });
      expect(r.ok === false && r.errors.form, String(id)).toBeTruthy();
    }
  });
});

describe("reviewDbErrorMessage", () => {
  it("explains duplicates and periods that have not ended", () => {
    expect(reviewDbErrorMessage("23505")).toMatch(/already/);
    expect(reviewDbErrorMessage("42501")).toMatch(/ended/);
    expect(reviewDbErrorMessage(undefined)).toMatch(/try again/);
  });
});
