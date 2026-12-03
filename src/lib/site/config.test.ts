import { describe, expect, it } from "vitest";
import { companyLines, pageTitle, readCompanyInfo, SITE_NAME } from "./config";

describe("readCompanyInfo", () => {
  it("hides everything that is unset or blank", () => {
    const info = readCompanyInfo({ NEXT_PUBLIC_COMPANY_NAME: "   ", NEXT_PUBLIC_COMPANY_ADDRESS: "" });
    expect(info).toEqual({ name: undefined, address: undefined, registrationNumber: undefined, supportEmail: undefined });
    expect(companyLines(info)).toEqual([]);
  });
  it("trims values and builds footer lines in a fixed order", () => {
    const info = readCompanyInfo({
      NEXT_PUBLIC_COMPANY_NAME: " Example Ltd ",
      NEXT_PUBLIC_COMPANY_REG_NO: "123",
      NEXT_PUBLIC_COMPANY_ADDRESS: "1 Street, Town",
      NEXT_PUBLIC_SUPPORT_EMAIL: "help@example.com",
    });
    expect(companyLines(info).map((l) => l.label)).toEqual(["Company", "Registration no.", "Address", "Support"]);
    expect(companyLines(info)[0].value).toBe("Example Ltd");
    expect(companyLines(info)[3].href).toBe("mailto:help@example.com");
  });
  it("drops a support e-mail that is not a plain address", () => {
    for (const bad of ["not-an-email", "a@b.com?cc=x@y.com", "a@b.com, c@d.com", "a b@c.com"]) {
      expect(readCompanyInfo({ NEXT_PUBLIC_SUPPORT_EMAIL: bad }).supportEmail).toBeUndefined();
    }
  });
});

describe("pageTitle", () => {
  it("appends the site name", () => {
    expect(pageTitle("FAQ")).toBe(`FAQ | ${SITE_NAME}`);
  });
});
