import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import BlogIndex, { generateMetadata } from "./page";

// Tests run with NODE_ENV=test, so the sample drafts are hidden, as they are in production.
describe("Blog index", () => {
  const html = renderToStaticMarkup(<BlogIndex />);

  it("has one h1 and Blog structured data", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('"@type":"Blog"');
    expect(html).toContain('"@type":"BreadcrumbList"');
  });

  it("shows no draft in production", () => {
    expect(html).not.toContain("Sample draft");
    expect(html).toContain("No articles yet");
  });

  it("is not indexed while it is empty, and has a canonical URL", () => {
    const meta = generateMetadata();
    expect(meta.alternates?.canonical).toBe("/blog");
    expect(meta.robots).toEqual({ index: false, follow: true });
  });
});
