import { CSV_BOM, toCsvRow } from "@/lib/export/csv";
import { buildExportRow, EXPORT_HEADERS, exportFileName, parseExportRange } from "@/lib/export/payments";
import { fetchRatesUpTo, paymentPages } from "@/lib/export/paymentsData";
import { getAdminAccess } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

// GET /api/panel/payments-export?from=YYYY-MM-DD&to=YYYY-MM-DD  (admin only, max 366 days, Istanbul days)
// Streams a CSV download (UTF-8 with BOM for Excel). The file contains personal data (name, e-mail, phone).
// Auth: the signed-in user's own session, checked here again (the proxy is never the only guard).
// Not signed in -> 401. Admin without the second factor (REQUIRE_STAFF_MFA / enrolled) -> 403. Signed in but not an active admin -> 404, so nothing reveals that the route exists.
export async function GET(request: Request) {
  const access = await getAdminAccess();
  if (access === "login") return Response.json({ error: "unauthorized" }, { status: 401 });
  if (access === "mfa_required") return Response.json({ error: "mfa_required" }, { status: 403 });
  if (access !== "ok") return new Response("Not found", { status: 404 });

  const params = new URL(request.url).searchParams;
  const parsed = parseExportRange(params.get("from"), params.get("to"));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const { range } = parsed;

  // Read the rates and the first page BEFORE answering, so a database problem becomes a clean 500
  // instead of a half-written download.
  let supabase: Awaited<ReturnType<typeof createClient>>;
  let rates: Awaited<ReturnType<typeof fetchRatesUpTo>>;
  let pages: ReturnType<typeof paymentPages>;
  let first: Awaited<ReturnType<ReturnType<typeof paymentPages>["next"]>>;
  try {
    supabase = await createClient();
    rates = await fetchRatesUpTo(supabase, range.toDate);
    pages = paymentPages(supabase, range);
    first = await pages.next();
  } catch {
    console.error("payments-export: read failed");
    return Response.json({ error: "export failed" }, { status: 500 });
  }

  const encoder = new TextEncoder();
  let current = first;
  let headerSent = false;
  const stream = new ReadableStream<Uint8Array>({
    // Pull-based: the next page is read only when the client has consumed the previous one.
    async pull(controller) {
      try {
        if (!headerSent) {
          headerSent = true;
          controller.enqueue(encoder.encode(CSV_BOM + toCsvRow(EXPORT_HEADERS)));
          return;
        }
        if (current.done) {
          controller.close();
          return;
        }
        const chunk = current.value.map((p) => toCsvRow(buildExportRow(p, rates))).join("");
        current = await pages.next();
        controller.enqueue(encoder.encode(chunk));
      } catch {
        console.error("payments-export: stream failed");
        controller.error(new Error("export failed"));
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${exportFileName(range)}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
