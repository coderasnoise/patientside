import { describe, expect, it } from "vitest";
import { bySlaRemaining, slaBadgeLabel, slaBadgeTone, slaStatus, slaTimeText } from "./firstMessage";

const paidAt = new Date("2026-03-01T10:00:00Z");
const at = (h: number, m = 0) => new Date(paidAt.getTime() + (h * 60 + m) * 60000);
const st = (h: number, m = 0, firstMessageAt: Date | null = null) =>
  slaStatus({ paidAt, firstMessageAt, now: at(h, m) });

describe("slaStatus boundaries", () => {
  it("is ok before 20 hours", () => {
    expect(st(0).state).toBe("ok");
    expect(st(19, 59).state).toBe("ok");
  });
  it("is warning from exactly 20 hours until 24 hours", () => {
    expect(st(20).state).toBe("warning");
    expect(st(23, 59).state).toBe("warning");
  });
  it("is overdue from exactly 24 hours", () => {
    expect(st(24).state).toBe("overdue");
    expect(st(25).state).toBe("overdue");
    expect(st(24 * 5).state).toBe("overdue");
  });
  it("is done whenever the first message is set, even when late", () => {
    expect(st(5, 0, at(1)).state).toBe("done");
    expect(st(30, 0, at(29)).state).toBe("done");
  });
  it("reports elapsed and remaining milliseconds", () => {
    expect(st(19, 59)).toMatchObject({ elapsedMs: (19 * 60 + 59) * 60000, remainingMs: (4 * 60 + 1) * 60000 });
    expect(st(25).remainingMs).toBe(-3600000);
  });
  it("never reports negative elapsed time (clock skew)", () => {
    expect(slaStatus({ paidAt, firstMessageAt: null, now: at(-1) }).elapsedMs).toBe(0);
  });
  it("accepts ISO strings", () => {
    expect(slaStatus({ paidAt: "2026-03-01T10:00:00Z", firstMessageAt: null, now: "2026-03-02T10:00:00Z" }).state).toBe("overdue");
  });
});

describe("labels and text", () => {
  it("maps states to Turkish labels and tones", () => {
    expect(slaBadgeLabel("ok")).toBe("Zamanında");
    expect(slaBadgeLabel("warning")).toBe("4 saatten az kaldı");
    expect(slaBadgeLabel("overdue")).toBe("Süre doldu");
    expect(slaBadgeTone("ok")).toBe("green");
    expect(slaBadgeTone("warning")).toBe("amber");
    expect(slaBadgeTone("overdue")).toBe("red");
  });
  it("formats time left and lateness", () => {
    expect(slaTimeText(st(20, 48))).toBe("3 sa 12 dk kaldı");
    expect(slaTimeText(st(23, 59))).toBe("1 dk kaldı");
    expect(slaTimeText(st(22))).toBe("2 sa kaldı");
    expect(slaTimeText(st(26))).toBe("2 sa gecikti");
    expect(slaTimeText(st(24, 15))).toBe("15 dk gecikti");
    expect(slaTimeText(st(24))).toBe("1 dk gecikti");
    expect(slaTimeText(st(26, 30))).toBe("2 sa 30 dk gecikti");
    expect(slaTimeText(st(1, 0, at(0)))).toBe("");
  });
  it("sorts by paid time ascending (least time left first)", () => {
    const list = [{ paidAt: at(3) }, { paidAt: at(1) }, { paidAt: at(2) }];
    expect([...list].sort(bySlaRemaining).map((x) => x.paidAt)).toEqual([at(1), at(2), at(3)]);
  });
});
