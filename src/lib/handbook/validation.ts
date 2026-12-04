// Validation for the handbook editor (panel). Mirrors the check constraints of public.handbook_articles.

export const SLUG_MAX = 80;
export const TITLE_MAX = 200;
export const CATEGORY_MAX = 60;
export const SUMMARY_MAX = 300;
export const BODY_MAX = 50_000;
export const DEFAULT_CATEGORY = "Genel";

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const TR_ASCII: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

export function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= SLUG_MAX && SLUG_RE.test(value);
}

// "Ödemeden önce ne söylenir?" -> "odemeden-once-ne-soylenir". Empty when nothing usable is left.
export function slugify(title: string): string {
  const ascii = title
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (c) => TR_ASCII[c] ?? c)
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return ascii
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
}

export type ArticleInput = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  published: boolean;
};
export type ArticleErrors = Partial<Record<"slug" | "title" | "category" | "summary" | "body", string>>;

const oneLine = (v: unknown) => (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim();

export function validateArticleInput(raw: {
  slug: unknown;
  title: unknown;
  category: unknown;
  summary: unknown;
  body: unknown;
  published: unknown;
}): { ok: true; value: ArticleInput } | { ok: false; errors: ArticleErrors } {
  const errors: ArticleErrors = {};

  const title = oneLine(raw.title);
  if (title === "") errors.title = "Başlığı girin.";
  else if (title.length > TITLE_MAX) errors.title = `Başlık en fazla ${TITLE_MAX} karakter olabilir.`;

  // An empty address is filled in from the title.
  let slug = (typeof raw.slug === "string" ? raw.slug : "").trim();
  if (slug === "" && title !== "") slug = slugify(title);
  if (slug === "") {
    if (!errors.title) errors.slug = "Adres başlıktan çıkarılamadı. Bir adres girin (örnek: odeme-oncesi).";
  } else if (slug.length > SLUG_MAX) errors.slug = `Adres en fazla ${SLUG_MAX} karakter olabilir.`;
  else if (!SLUG_RE.test(slug)) errors.slug = "Sadece küçük harf (a-z), rakam ve tire kullanın. Örnek: odeme-oncesi";

  const category = oneLine(raw.category) || DEFAULT_CATEGORY;
  if (category.length > CATEGORY_MAX) errors.category = `Bölüm adı en fazla ${CATEGORY_MAX} karakter olabilir.`;

  const summary = oneLine(raw.summary);
  if (summary.length > SUMMARY_MAX) errors.summary = `Kısa özet en fazla ${SUMMARY_MAX} karakter olabilir.`;

  const body = (typeof raw.body === "string" ? raw.body : "").replace(/\r\n?/g, "\n");
  if (body.trim() === "") errors.body = "Metni girin.";
  else if (body.length > BODY_MAX) errors.body = `Metin en fazla ${BODY_MAX} karakter olabilir.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const published = raw.published === true || raw.published === "on" || raw.published === "true";
  return { ok: true, value: { slug, title, category, summary, body, published } };
}
