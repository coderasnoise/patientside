// Validation for the page-text editor (panel). Mirrors the check constraints of public.site_pages.

export const SLUG_MAX = 64;
export const TITLE_MAX = 200;
export const BODY_MAX = 50_000;

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= SLUG_MAX && SLUG_RE.test(value);
}

export type PageInput = { slug: string; title: string; body: string; published: boolean };
export type PageErrors = Partial<Record<"slug" | "title" | "body", string>>;

export function validatePageInput(
  raw: { slug: unknown; title: unknown; body: unknown; published: unknown },
  options: { requireSlug: boolean },
): { ok: true; value: PageInput } | { ok: false; errors: PageErrors } {
  const errors: PageErrors = {};
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  const slug = str(raw.slug).trim();
  if (options.requireSlug) {
    if (slug === "") errors.slug = "Sayfa adresini girin.";
    else if (slug.length > SLUG_MAX) errors.slug = `Sayfa adresi en fazla ${SLUG_MAX} karakter olabilir.`;
    else if (!SLUG_RE.test(slug)) {
      errors.slug = "Sadece küçük harf (a-z), rakam ve tire kullanın. Örnek: gizlilik-politikasi";
    }
  }

  const title = str(raw.title).replace(/\s+/g, " ").trim();
  if (title === "") errors.title = "Başlığı girin.";
  else if (title.length > TITLE_MAX) errors.title = `Başlık en fazla ${TITLE_MAX} karakter olabilir.`;

  const body = str(raw.body).replace(/\r\n?/g, "\n");
  if (body.length > BODY_MAX) errors.body = `Metin en fazla ${BODY_MAX} karakter olabilir.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const published = raw.published === true || raw.published === "on" || raw.published === "true";
  return { ok: true, value: { slug, title, body, published } };
}
