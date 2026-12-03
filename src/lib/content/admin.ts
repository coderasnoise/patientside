import { staffDbErrorMessage } from "@/lib/staff/db-errors";
import { isValidSlug, type PageInput } from "./validation";

// Admin side of the page texts. Takes the SIGNED-IN USER's Supabase client: RLS lets staff read
// drafts and only admins write.

export type AdminPage = {
  slug: string;
  title: string;
  body: string;
  published: boolean;
  updatedAt: string;
};

type Row = { slug: string; title: string; body: string; published: boolean; updated_at: string };
const SELECT = "slug, title, body, published, updated_at";

const map = (r: Row): AdminPage => ({
  slug: r.slug,
  title: r.title,
  body: r.body,
  published: Boolean(r.published),
  updatedAt: r.updated_at,
});

type Db = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function listPages(db: Db): Promise<AdminPage[]> {
  const { data, error } = await db.from("site_pages").select(SELECT).order("slug", { ascending: true });
  if (error) throw new Error(`pages list failed: ${error.code ?? "unknown"}`);
  return ((data ?? []) as Row[]).map(map);
}

export async function getPageBySlug(db: Db, slug: string): Promise<AdminPage | null> {
  if (!isValidSlug(slug)) return null;
  const { data, error } = await db.from("site_pages").select(SELECT).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`page query failed: ${error.code ?? "unknown"}`);
  return data ? map(data as Row) : null;
}

export type PageSaveResult = { ok: true } | { ok: false; error: string; field?: "slug" };

export async function savePage(
  db: Db,
  mode: "create" | "edit",
  input: PageInput,
  userId: string,
): Promise<PageSaveResult> {
  if (mode === "create") {
    const { error } = await db
      .from("site_pages")
      .insert({ slug: input.slug, title: input.title, body: input.body, published: input.published, updated_by: userId });
    if (error) {
      if (error.code === "23505") return { ok: false, error: "Bu adresle bir sayfa zaten var.", field: "slug" };
      return { ok: false, error: staffDbErrorMessage(error) };
    }
    return { ok: true };
  }
  // RLS makes an update by a non-admin match 0 rows instead of failing, so check the result.
  const { data, error } = await db
    .from("site_pages")
    .update({ title: input.title, body: input.body, published: input.published, updated_by: userId })
    .eq("slug", input.slug)
    .select("slug");
  if (error) return { ok: false, error: staffDbErrorMessage(error) };
  if (!data || data.length === 0) {
    return { ok: false, error: "Sayfa bulunamadı veya bu işlem için yetkiniz yok." };
  }
  return { ok: true };
}
