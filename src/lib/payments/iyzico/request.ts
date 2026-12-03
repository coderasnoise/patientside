import type { CurrencyCode } from "@/lib/money";
import { minorToDecimalString } from "./amount";
import * as P from "./placeholders";

export const INITIALIZE_PATH = "/payment/iyzipos/checkoutform/initialize/auth/ecom";
export const RETRIEVE_PATH = "/payment/iyzipos/checkoutform/auth/ecom/detail";

export function splitName(fullName: string | null | undefined): { name: string; surname: string } {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { name: P.PLACEHOLDER_NAME, surname: P.PLACEHOLDER_SURNAME };
  if (parts.length === 1) return { name: parts[0], surname: P.PLACEHOLDER_SURNAME };
  return { name: parts.slice(0, -1).join(" "), surname: parts[parts.length - 1] };
}

// First hop of x-forwarded-for, only if it looks like an IP; else the placeholder.
export function pickClientIp(forwardedFor: string | null | undefined): string {
  const first = forwardedFor?.split(",")[0]?.trim();
  return first && /^[0-9a-fA-F:.]{3,45}$/.test(first) ? first : P.PLACEHOLDER_IP;
}

export type InitializeInput = {
  paymentId: string;
  userId: string;
  packageId: string;
  packageName: string;
  amountMinor: number;
  currency: CurrencyCode;
  callbackUrl: string;
  email: string;
  fullName: string | null;
  phoneE164: string;
  ip: string;
};

export function buildInitializeBody(i: InitializeInput) {
  const price = minorToDecimalString(i.amountMinor, i.currency);
  const { name, surname } = splitName(i.fullName);
  const address = {
    address: P.PLACEHOLDER_ADDRESS,
    contactName: `${name} ${surname}`,
    city: P.PLACEHOLDER_CITY,
    country: P.PLACEHOLDER_COUNTRY,
    zipCode: P.PLACEHOLDER_ZIP,
  };
  return {
    locale: "en",
    conversationId: i.paymentId,
    basketId: i.paymentId,
    price,
    paidPrice: price,
    currency: i.currency,
    paymentGroup: "PRODUCT",
    callbackUrl: i.callbackUrl,
    enabledInstallments: [1],
    buyer: {
      id: i.userId,
      name,
      surname,
      identityNumber: P.PLACEHOLDER_IDENTITY_NUMBER,
      email: i.email,
      gsmNumber: i.phoneE164,
      registrationAddress: P.PLACEHOLDER_ADDRESS,
      city: P.PLACEHOLDER_CITY,
      country: P.PLACEHOLDER_COUNTRY,
      zipCode: P.PLACEHOLDER_ZIP,
      ip: i.ip,
    },
    billingAddress: address,
    basketItems: [
      {
        id: i.packageId,
        name: i.packageName,
        category1: P.BASKET_CATEGORY,
        itemType: "VIRTUAL",
        price,
      },
    ],
  };
}

export function buildRetrieveBody(token: string, conversationId: string) {
  return { locale: "en", conversationId, token };
}
