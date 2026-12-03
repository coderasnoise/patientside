import { getSiteUrl } from "@/lib/env";
import { isCurrencyCode, type CurrencyCode } from "@/lib/money";
import { isUuid } from "./mapping";

// Extra package link (task 3.11): the existing checkout deep link. Built on the fixed site URL
// (NEXT_PUBLIC_SITE_URL), never from the Origin/Host header. No token: the patient has to sign in
// as themselves, so the payment is attached to their own contact.
export function buildExtraPackageLink(
  packageId: unknown,
  currency: unknown,
  siteUrl: string = getSiteUrl(),
): string | null {
  if (!isUuid(packageId) || !isCurrencyCode(currency)) return null;
  const base = siteUrl.trim().replace(/\/+$/, "");
  if (!base) return null;
  const query = new URLSearchParams({ package: packageId.toLowerCase(), currency });
  return `${base}/checkout?${query}`;
}

export function extraPackageMessage(link: string): string {
  return `Hello, here is the link for your additional package: ${link}`;
}

export type ExtraPackageOption = {
  id: string;
  name: string;
  prices: Partial<Record<CurrencyCode, number>>;
};
