import { describe, expect, it } from "vitest";
import { savePage } from "./admin";

type Result = { data?: unknown; error?: { code?: string; message?: string } | null };

function fakeDb(result: Result) {
  const calls: { op: string; args: unknown[] }[] = [];
  const db = {
    from() {
      let op = "select";
      const args: unknown[] = [];
      const b: Record<string, unknown> = {};
      for (const m of ["insert", "update"]) {
        b[m] = (...a: unknown[]) => {
          op = m;
          args.push(...a);
          return b;
        };
      }
      for (const m of ["select", "eq"]) b[m] = () => b;
      b.then = (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => {
        calls.push({ op, args });
        return Promise.resolve({ data: null, error: null, ...result }).then(res, rej);
      };
      return b;
    },
  };
  return { db, calls };
}

const input = { slug: "about", title: "About", body: "x", published: true };
const USER = "00000000-0000-0000-0000-0000000000ad";

describe("savePage", () => {
  it("creates with updated_by set", async () => {
    const { db, calls } = fakeDb({});
    expect(await savePage(db, "create", input, USER)).toEqual({ ok: true });
    expect(calls[0].args[0]).toMatchObject({ slug: "about", updated_by: USER, published: true });
  });
  it("maps a duplicate slug to a Turkish slug error", async () => {
    const { db } = fakeDb({ error: { code: "23505", message: "dup" } });
    expect(await savePage(db, "create", input, USER)).toEqual({
      ok: false,
      error: "Bu adresle bir sayfa zaten var.",
      field: "slug",
    });
  });
  it("shows a Turkish message when RLS refuses the insert", async () => {
    const { db } = fakeDb({ error: { code: "42501", message: "rls" } });
    expect(await savePage(db, "create", input, USER)).toEqual({ ok: false, error: "Bu işlem için yetkiniz yok." });
  });
  it("an update that matches no row (missing page or employee under RLS) is an error", async () => {
    const { db } = fakeDb({ data: [] });
    const r = await savePage(db, "edit", input, USER);
    expect(r.ok).toBe(false);
  });
  it("an update that matches succeeds and does not send the slug", async () => {
    const { db, calls } = fakeDb({ data: [{ slug: "about" }] });
    expect(await savePage(db, "edit", input, USER)).toEqual({ ok: true });
    expect(calls[0].args[0]).not.toHaveProperty("slug");
  });
});
