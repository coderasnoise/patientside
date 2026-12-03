import { CURRENCIES, parseMajorToMinor, type CurrencyCode } from "@/lib/money";

// Validation for the package editor (panel). Prices are typed in major units ('1.250,50' or '1250.5') and
// stored in minor units. An empty price field means "not sold in that currency": its row is deleted.

export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 1000;
export const DURATION_MAX = 3650;

export type PackageFormRaw = {
  name: unknown;
  description: unknown;
  durationDays: unknown;
  active: unknown;
  prices: Partial<Record<CurrencyCode, unknown>>;
};

export type PackageInput = {
  name: string;
  description: string | null;
  durationDays: number;
  active: boolean;
  /** Currencies to insert or update, in minor units (always > 0). */
  prices: Partial<Record<CurrencyCode, number>>;
  /** Currencies whose price row must not exist (field left empty). */
  removeCurrencies: CurrencyCode[];
};

export type PackageErrors = {
  name?: string;
  description?: string;
  durationDays?: string;
  prices?: Partial<Record<CurrencyCode, string>>;
  form?: string;
};

export const PRICE_FORMAT_MESSAGE =
  "Geçerli bir tutar girin. Örnek: 1.250,50 veya 1250.5 (0'dan büyük, en fazla 2 ondalık).";

export function validatePackageInput(
  raw: PackageFormRaw,
): { ok: true; value: PackageInput } | { ok: false; errors: PackageErrors } {
  const errors: PackageErrors = {};
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  const name = str(raw.name).replace(/\s+/g, " ").trim();
  if (name === "") errors.name = "Paket adını girin.";
  else if (name.length > NAME_MAX) errors.name = `Paket adı en fazla ${NAME_MAX} karakter olabilir.`;

  const description = str(raw.description).replace(/\r\n?/g, "\n").trim();
  if (description.length > DESCRIPTION_MAX) {
    errors.description = `Açıklama en fazla ${DESCRIPTION_MAX} karakter olabilir.`;
  }

  const durationText = str(raw.durationDays).trim();
  let durationDays = 0;
  if (!/^\d{1,5}$/.test(durationText) || Number(durationText) < 1 || Number(durationText) > DURATION_MAX) {
    errors.durationDays = `Süreyi gün olarak, 1 ile ${DURATION_MAX} arasında tam sayı girin.`;
  } else {
    durationDays = Number(durationText);
  }

  const prices: Partial<Record<CurrencyCode, number>> = {};
  const removeCurrencies: CurrencyCode[] = [];
  const priceErrors: Partial<Record<CurrencyCode, string>> = {};
  for (const currency of CURRENCIES) {
    const text = str(raw.prices[currency]).trim();
    if (text === "") {
      removeCurrencies.push(currency);
      continue;
    }
    const minor = parseMajorToMinor(text);
    if (minor === null || minor <= 0) priceErrors[currency] = PRICE_FORMAT_MESSAGE;
    else prices[currency] = minor;
  }
  if (Object.keys(priceErrors).length > 0) errors.prices = priceErrors;

  const active = raw.active === true || raw.active === "on" || raw.active === "true";
  if (active && Object.keys(prices).length === 0 && !errors.prices) {
    errors.form = "Aktif bir paket için en az bir para biriminde fiyat girin. Satışa açmak istemiyorsanız paketi pasif yapın.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { name, description: description === "" ? null : description, durationDays, active, prices, removeCurrencies },
  };
}
