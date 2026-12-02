import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home page", () => {
  it("renders the Patientside heading", () => {
    expect(renderToStaticMarkup(<Home />)).toContain("Patientside");
  });
});
