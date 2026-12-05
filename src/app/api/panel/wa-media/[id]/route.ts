import { getStaffAccess } from "@/lib/staff/context";
import { isUuid } from "@/lib/staff/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// GET /api/panel/wa-media/<message id>: redirects to a 5-minute signed URL of a WhatsApp attachment.
// The message is read with the caller's own session first, so RLS decides who may see it (admins: all; employees:
// their own number, the general number, their own patients). Only then does the service client sign the file.
// Anyone else gets 404, so nothing reveals whether the message exists.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getStaffAccess();
  if (access === "login") return new Response("Unauthorized", { status: 401 });
  if (access === "mfa_required") return new Response("Forbidden", { status: 403 });
  if (access !== "ok") return new Response("Not found", { status: 404 });
  const { id } = await params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: msg } = await supabase.from("wa_messages").select("media_path").eq("id", id).maybeSingle();
  if (!msg?.media_path) return new Response("Not found", { status: 404 });

  const { data, error } = await createAdminClient().storage.from("wa-media").createSignedUrl(msg.media_path, 300);
  if (error || !data?.signedUrl) return new Response("Not found", { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { Location: data.signedUrl, "Cache-Control": "private, no-store" },
  });
}
