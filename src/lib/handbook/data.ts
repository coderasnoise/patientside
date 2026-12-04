import { staffDbErrorMessage } from "@/lib/staff/db-errors";
import { isValidSlug, type ArticleInput } from "./validation";

// Handbook reads and writes. Takes the SIGNED-IN USER's Supabase client: RLS shows employees published articles
// only, admins everything, and lets only admins write.

export type HandbookArticle = {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  published: boolean;
  updatedAt: string;
};

type Row = {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string | null;
  body: string | null;
  published: boolean;
  updated_at: string;
};
const SELECT = "id, slug, title, category, summary, body, published, updated_at";
// The handbook is small; this cap only protects the page if it ever grows a lot.
export const LIST_LIMIT = 500;

const map = (r: Row): HandbookArticle => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  category: r.category,
  summary: r.summary ?? "",
  body: r.body ?? "",
  published: Boolean(r.published),
  updatedAt: r.updated_at,
});

type Db = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function listArticles(db: Db): Promise<HandbookArticle[]> {
  const { data, error } = await db
    .from("handbook_articles")
    .select(SELECT)
    .order("category", { ascending: true })
    .order("title", { ascending: true })
    .limit(LIST_LIMIT);
  if (error) throw new Error(`handbook list failed: ${error.code ?? "unknown"}`);
  return ((data ?? []) as Row[]).map(map);
}

export async function getArticleBySlug(db: Db, slug: string): Promise<HandbookArticle | null> {
  if (!isValidSlug(slug)) return null;
  const { data, error } = await db.from("handbook_articles").select(SELECT).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`handbook query failed: ${error.code ?? "unknown"}`);
  return data ? map(data as Row) : null;
}

export type ArticleSaveResult = { ok: true } | { ok: false; error: string; field?: "slug" };

export async function saveArticle(
  db: Db,
  mode: "create" | "edit",
  input: ArticleInput,
  userId: string,
): Promise<ArticleSaveResult> {
  const fields = {
    title: input.title,
    category: input.category,
    summary: input.summary,
    body: input.body,
    published: input.published,
    updated_by: userId,
  };
  if (mode === "create") {
    const { error } = await db.from("handbook_articles").insert({ slug: input.slug, ...fields });
    if (error) {
      if (error.code === "23505") return { ok: false, error: "Bu adresle bir madde zaten var.", field: "slug" };
      return { ok: false, error: staffDbErrorMessage(error) };
    }
    return { ok: true };
  }
  // RLS makes an update by a non-admin match 0 rows instead of failing, so check the result.
  const { data, error } = await db.from("handbook_articles").update(fields).eq("slug", input.slug).select("slug");
  if (error) return { ok: false, error: staffDbErrorMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: "Madde bulunamadı veya bu işlem için yetkiniz yok." };
  return { ok: true };
}

export async function deleteArticle(db: Db, slug: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isValidSlug(slug)) return { ok: false, error: "Madde bulunamadı." };
  const { data, error } = await db.from("handbook_articles").delete().eq("slug", slug).select("slug");
  if (error) return { ok: false, error: staffDbErrorMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: "Madde bulunamadı veya bu işlem için yetkiniz yok." };
  return { ok: true };
}
