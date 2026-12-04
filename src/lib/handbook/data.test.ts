import { describe, expect, it } from "vitest";
import { deleteArticle, getArticleBySlug, saveArticle } from "./data";

type Result = { data?: unknown; error?: { code?: string; message?: string } | null };

function fakeDb(result: Result) {
  const calls: { op: string; args: unknown[] }[] = [];
  const db = {
    from() {
      let op = "select";
      const args: unknown[] = [];
      const b: Record<string, unknown> = {};
      for (const m of ["insert", "update", "delete"]) {
        b[m] = (...a: unknown[]) => {
          op = m;
          args.push(...a);
          return b;
        };
      }
      for (const m of ["select", "eq", "order", "limit"]) b[m] = () => b;
      b.maybeSingle = () => b;
      b.then = (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => {
        calls.push({ op, args });
        return Promise.resolve({ data: null, error: null, ...result }).then(res, rej);
      };
      return b;
    },
  };
  return { db, calls };
}

const input = { slug: "iade", title: "İade", category: "Genel", summary: "", body: "x", published: true };
const USER = "00000000-0000-0000-0000-0000000000ad";

describe("saveArticle", () => {
  it("creates with the slug and updated_by", async () => {
    const { db, calls } = fakeDb({});
    expect(await saveArticle(db, "create", input, USER)).toEqual({ ok: true });
    expect(calls[0]).toMatchObject({ op: "insert", args: [{ slug: "iade", updated_by: USER, published: true }] });
  });
  it("maps a duplicate slug to a field error", async () => {
    const { db } = fakeDb({ error: { code: "23505" } });
    expect(await saveArticle(db, "create", input, USER)).toEqual({
      ok: false,
      error: "Bu adresle bir madde zaten var.",
      field: "slug",
    });
  });
  it("maps an RLS refusal to a Turkish message", async () => {
    const { db } = fakeDb({ error: { code: "42501" } });
    expect(await saveArticle(db, "create", input, USER)).toEqual({ ok: false, error: "Bu işlem için yetkiniz yok." });
  });
  it("an update matching no row is an error; a matching one does not send the slug", async () => {
    expect((await saveArticle(fakeDb({ data: [] }).db, "edit", input, USER)).ok).toBe(false);
    const { db, calls } = fakeDb({ data: [{ slug: "iade" }] });
    expect(await saveArticle(db, "edit", input, USER)).toEqual({ ok: true });
    expect(calls[0].args[0]).not.toHaveProperty("slug");
  });
});

describe("deleteArticle", () => {
  it("refuses malformed slugs without a query", async () => {
    const { db, calls } = fakeDb({});
    expect((await deleteArticle(db, "../x")).ok).toBe(false);
    expect(calls).toHaveLength(0);
  });
  it("is an error when nothing was deleted (RLS or missing)", async () => {
    expect((await deleteArticle(fakeDb({ data: [] }).db, "iade")).ok).toBe(false);
    expect(await deleteArticle(fakeDb({ data: [{ slug: "iade" }] }).db, "iade")).toEqual({ ok: true });
  });
});

describe("getArticleBySlug", () => {
  it("returns null for malformed slugs and maps rows", async () => {
    expect(await getArticleBySlug(fakeDb({}).db, "Bad Slug")).toBeNull();
    const row = {
      id: "1",
      slug: "iade",
      title: "İade",
      category: "Genel",
      summary: null,
      body: null,
      published: true,
      updated_at: "2026-12-01T10:00:00Z",
    };
    expect(await getArticleBySlug(fakeDb({ data: row }).db, "iade")).toEqual({
      id: "1",
      slug: "iade",
      title: "İade",
      category: "Genel",
      summary: "",
      body: "",
      published: true,
      updatedAt: "2026-12-01T10:00:00Z",
    });
  });
});
