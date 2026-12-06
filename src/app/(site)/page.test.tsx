import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/site/package-teaser", () => ({
  PackageTeaser: () => <p>teaser</p>,
  PackageTeaserSkeleton: () => null,
}));

vi.mock("@/components/site/reviews", () => ({ HomeReviews: () => null }));

import Home from "./page";

describe("Home page", () => {
  const html = renderToStaticMarkup(<Home />);

  it("has one h1 and a primary and secondary call to action", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("Patientside");
    expect(html).toContain('href="/packages"');
    expect(html).toContain('href="#how-it-works"');
    expect(html).toContain("View packages");
  });

  it("describes the four steps and what we never do", () => {
    for (const step of ["Step 1", "Step 2", "Step 3", "Step 4"]) expect(html).toContain(step);
    expect(html).toContain("We do not give medical or treatment advice.");
    expect(html).toContain("We take no commission");
  });

  it("links to the FAQ", () => {
    expect(html).toContain('href="/faq"');
  });

  it("shows no deletion notice by default", () => {
    expect(html).not.toContain("have been deleted");
  });

  it("shows the account-deleted notice when redirected after deletion", async () => {
    const searchParams = Promise.resolve({ account: "deleted" });
    // React's `use` needs an already-resolved promise when rendered synchronously.
    Object.assign(searchParams, { status: "fulfilled", value: { account: "deleted" } });
    const out = renderToStaticMarkup(<Home searchParams={searchParams} />);
    expect(out).toContain("Your account and personal details have been deleted.");
  });
});
