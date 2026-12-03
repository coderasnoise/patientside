// The ONE place for the brand and company details. "Patientside" is a WORKING NAME: change SITE_NAME here
// (and nowhere else) when the real name is chosen. Company details come from environment variables and
// are hidden while unset. NEXT_PUBLIC_* variables must be referenced statically so Next can inline them.

export const SITE_NAME = "Patientside";
export const SITE_TAGLINE = "Independent consultancy for people considering a clinic abroad";
export const SITE_DESCRIPTION =
  "A paid, independent consultancy for people abroad who are considering a clinic. We are not tied to any clinic and take no commission. We do not give medical advice or recommend clinics.";
export const NON_MEDICAL_DISCLAIMER = "We do not provide medical advice or clinic recommendations.";

export type CompanyInfo = {
  name?: string;
  address?: string;
  registrationNumber?: string;
  supportEmail?: string;
};

type EnvSource = Partial<
  Record<
    | "NEXT_PUBLIC_COMPANY_NAME"
    | "NEXT_PUBLIC_COMPANY_ADDRESS"
    | "NEXT_PUBLIC_COMPANY_REG_NO"
    | "NEXT_PUBLIC_SUPPORT_EMAIL",
    string | undefined
  >
>;

function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

// Only a plain address is accepted so the mailto: link can never carry extra headers.
function cleanEmail(value: string | undefined): string | undefined {
  const v = clean(value);
  return v && /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(v) ? v : undefined;
}

export function readCompanyInfo(
  source: EnvSource = {
    NEXT_PUBLIC_COMPANY_NAME: process.env.NEXT_PUBLIC_COMPANY_NAME,
    NEXT_PUBLIC_COMPANY_ADDRESS: process.env.NEXT_PUBLIC_COMPANY_ADDRESS,
    NEXT_PUBLIC_COMPANY_REG_NO: process.env.NEXT_PUBLIC_COMPANY_REG_NO,
    NEXT_PUBLIC_SUPPORT_EMAIL: process.env.NEXT_PUBLIC_SUPPORT_EMAIL,
  },
): CompanyInfo {
  return {
    name: clean(source.NEXT_PUBLIC_COMPANY_NAME),
    address: clean(source.NEXT_PUBLIC_COMPANY_ADDRESS),
    registrationNumber: clean(source.NEXT_PUBLIC_COMPANY_REG_NO),
    supportEmail: cleanEmail(source.NEXT_PUBLIC_SUPPORT_EMAIL),
  };
}

// Footer lines for the company details that are configured; empty when none is.
export function companyLines(info: CompanyInfo): { label: string; value: string; href?: string }[] {
  const lines: { label: string; value: string; href?: string }[] = [];
  if (info.name) lines.push({ label: "Company", value: info.name });
  if (info.registrationNumber) lines.push({ label: "Registration no.", value: info.registrationNumber });
  if (info.address) lines.push({ label: "Address", value: info.address });
  if (info.supportEmail) {
    lines.push({ label: "Support", value: info.supportEmail, href: `mailto:${info.supportEmail}` });
  }
  return lines;
}

// "Title | Patientside" for page titles.
export function pageTitle(title: string): string {
  return `${title} | ${SITE_NAME}`;
}
