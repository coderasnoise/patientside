import { describe, expect, it } from "vitest";
import {
  moderationActions,
  moderationButtonLabel,
  starsText,
  statusFromParam,
  statusParam,
  REVIEW_STATUSES,
} from "./moderation";

describe("status in the panel address", () => {
  it("round-trips every status and defaults to pending", () => {
    for (const s of REVIEW_STATUSES) expect(statusFromParam(statusParam(s))).toBe(s);
    expect(statusFromParam(undefined)).toBe("pending");
    expect(statusFromParam("approved")).toBe("pending");
    expect(statusFromParam(["reddedilen", "x"])).toBe("rejected");
  });
});

describe("moderationActions", () => {
  it("pending: approve or reject; approved: take down; rejected: approve", () => {
    expect(moderationActions("pending")).toEqual(["approved", "rejected"]);
    expect(moderationActions("approved")).toEqual(["rejected"]);
    expect(moderationActions("rejected")).toEqual(["approved"]);
  });

  it("labels a rejection of a published review as taking it down", () => {
    expect(moderationButtonLabel("rejected", "approved")).toBe("Yayından kaldır");
    expect(moderationButtonLabel("rejected", "pending")).toBe("Reddet");
    expect(moderationButtonLabel("approved", "rejected")).toBe("Onayla ve yayınla");
  });
});

describe("starsText", () => {
  it("shows filled and empty stars and clamps", () => {
    expect(starsText(4)).toBe("★★★★☆");
    expect(starsText(9)).toBe("★★★★★");
    expect(starsText(-1)).toBe("☆☆☆☆☆");
  });
});
