import { parseIsoDate } from "@/lib/time/istanbul";

// Parser for the TCMB (Turkish central bank) daily rates file https://www.tcmb.gov.tr/kurlar/today.xml:
//   <Tarih_Date Tarih="03.12.2026" Date="12/03/2026" Bulten_No="2026/230">
//     <Currency CrossOrder="..." Kod="GBP" CurrencyCode="GBP"><Unit>1</Unit> ... <ForexBuying>..</ForexBuying> <ForexSelling>..</ForexSelling> ...
//
// DECISION: we use <ForexBuying> (the bank's buying rate for foreign currency) divided by <Unit>. It is the
// lower, more conservative of the buying/selling pair, so the estimated lira revenue is not overstated.
// This is an estimate only; the real settled lira amount will come from iyzico later.
//
// The date INSIDE the file is the rate date: on weekends and holidays today.xml still serves the previous
// business day, so callers must store the rate under that date, never under "today".

export const TCMB_URL = "https://www.tcmb.gov.tr/kurlar/today.xml";
export const FX_CURRENCIES = ["GBP", "EUR"] as const;
export type FxCurrency = (typeof FX_CURRENCIES)[number];

export type TcmbParseResult = {
  /** 'YYYY-MM-DD' from the file, or null when absent/invalid. */
  rateDate: string | null;
  rates: Partial<Record<FxCurrency, number>>;
};

const DECIMAL = /^\d+(\.\d+)?$/;

function tagValue(block: string, tag: string): string | null {
  const m = new RegExp(`<${tag}>\\s*([^<]*?)\\s*</${tag}>`).exec(block);
  return m ? m[1] : null;
}

function parseDecimal(text: string | null): number | null {
  if (text === null || !DECIMAL.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseRateDate(xml: string): string | null {
  const root = /<Tarih_Date\b([^>]*)>/.exec(xml);
  if (!root) return null;
  const tr = /\bTarih="(\d{2})\.(\d{2})\.(\d{4})"/.exec(root[1]);
  if (tr) {
    const iso = `${tr[3]}-${tr[2]}-${tr[1]}`;
    if (parseIsoDate(iso)) return iso;
  }
  const us = /\bDate="(\d{2})\/(\d{2})\/(\d{4})"/.exec(root[1]);
  if (us) {
    const iso = `${us[3]}-${us[1]}-${us[2]}`;
    if (parseIsoDate(iso)) return iso;
  }
  return null;
}

// Tolerant: a currency that is missing, has no/invalid ForexBuying, or a non-positive Unit is skipped
// (the others still parse). Rates are rounded to 6 decimals (the column is numeric(18,6)).
export function parseTcmbXml(xml: string): TcmbParseResult {
  const rates: Partial<Record<FxCurrency, number>> = {};
  const re = /<Currency\b([^>]*)>([\s\S]*?)<\/Currency>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    const code = /\bCurrencyCode="([A-Z]{3})"/.exec(match[1])?.[1];
    if (code !== "GBP" && code !== "EUR") continue;
    const buying = parseDecimal(tagValue(match[2], "ForexBuying"));
    if (buying === null) continue;
    const unitText = tagValue(match[2], "Unit");
    const unit = unitText === null || unitText === "" ? 1 : parseDecimal(unitText);
    if (unit === null) continue;
    const perUnit = Number((buying / unit).toFixed(6));
    if (!Number.isFinite(perUnit) || perUnit <= 0) continue;
    rates[code] = perUnit;
  }
  return { rateDate: parseRateDate(xml), rates };
}
