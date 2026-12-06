import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/reviews/public", () => ({ getPublicReviews: vi.fn() }));
vi.mock("@/lib/env", () => ({ getSupabasePublicEnv: vi.fn() }));

import { ReviewsView } from "./reviews";

describe("ReviewsView", () => {
  it("renders nothing when there are no approved reviews", () => {
    expect(renderToStaticMarkup(<ReviewsView reviews={[]} />)).toBe("");
  });

  it("shows the rating, the text and only the short name", () => {
    const html = renderToStaticMarkup(
      <ReviewsView
        reviews={[
          { id: "a", rating: 4, body: "Clear & calm <advice>", displayName: "Ayşe K.", approvedAt: null },
          { id: "b", rating: 5, body: "Thank you", displayName: null, approvedAt: null },
        ]}
      />,
    );
    expect(html).toContain("What our clients say");
    expect(html).toContain('aria-label="4 out of 5 stars"');
    expect(html).toContain("Clear &amp; calm &lt;advice&gt;");
    expect(html).toContain("Ayşe K.");
    expect(html).toContain("A client");
  });
});
