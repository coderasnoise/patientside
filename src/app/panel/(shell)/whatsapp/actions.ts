"use server";

import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireStaff } from "@/lib/staff/context";
import { isUuid } from "@/lib/staff/validation";
import { createClient } from "@/lib/supabase/server";
import { validateReply } from "@/lib/whatsapp/inbox";

export type ActionResult = { ok: true } | { ok: false; error: string };

const GENERIC = "Kaydedilemedi. Biraz sonra tekrar deneyin.";
const DENIED = "Bu işlem için yetkiniz yok.";

// Queues a reply. The gateway sends it from the chat's number; it then also shows on the phone.
// The user-session client on purpose: wa_enqueue_message checks that the caller may see the chat.
export async function sendReplyAction(chatId: string, body: string): Promise<ActionResult> {
  await requireStaff();
  if (!isUuid(chatId)) return { ok: false, error: "Sohbet bulunamadı." };
  const parsed = validateReply(body);
  if (!parsed.ok) return parsed;
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("wa_enqueue_message", { p_chat_id: chatId, p_body: parsed.body });
    if (error) return { ok: false, error: error.code === "42501" ? DENIED : GENERIC };
    return { ok: true };
  } catch {
    return { ok: false, error: GENERIC };
  }
}

export async function markChatReadAction(chatId: string): Promise<void> {
  await requireStaff();
  if (!isUuid(chatId)) return;
  try {
    const supabase = await createClient();
    await supabase.rpc("wa_mark_chat_read", { p_chat_id: chatId });
  } catch {
    // Best effort: the unread badge simply stays.
  }
}

// ---------------------------------------------------------------- numbers (admin)

export type NumberFormState = { ok?: boolean; error?: string; message?: string } | undefined;

export async function createNumberAction(_prev: NumberFormState, formData: FormData): Promise<NumberFormState> {
  await requireAdmin();
  const label = String(formData.get("label") ?? "").trim();
  const owner = String(formData.get("owner") ?? "");
  const isDefault = formData.get("isDefault") === "on";
  if (label.length < 1 || label.length > 80) return { error: "Ad 1-80 karakter olmalı." };
  if (owner !== "" && !isUuid(owner)) return { error: "Danışman bulunamadı." };
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("wa_create_number", {
      p_label: label,
      p_owner_staff_id: owner === "" ? null : owner,
      p_is_default: isDefault,
    });
    if (error) {
      if (error.code === "23505") return { error: "Zaten bir genel numara var." };
      if (error.code === "42501") return { error: DENIED };
      return { error: GENERIC };
    }
    revalidatePath("/panel/whatsapp/numaralar");
    return { ok: true, message: "Numara eklendi. Şimdi \"Bağla\" ile QR kodunu açın." };
  } catch {
    return { error: GENERIC };
  }
}

export async function setNumberStateAction(numberId: string, state: "connected" | "disconnected" | "logout"): Promise<ActionResult> {
  await requireAdmin();
  if (!isUuid(numberId) || !["connected", "disconnected", "logout"].includes(state)) {
    return { ok: false, error: "Numara bulunamadı." };
  }
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("wa_set_desired_state", { p_number_id: numberId, p_state: state });
    if (error) return { ok: false, error: error.code === "42501" ? DENIED : GENERIC };
    revalidatePath("/panel/whatsapp/numaralar");
    return { ok: true };
  } catch {
    return { ok: false, error: GENERIC };
  }
}

export type QrState = { status: string; svg: string | null; error: string | null } | null;

// The QR code to link a phone, as an SVG. Admins only (the function returns nothing for anyone else).
export async function getNumberQrAction(numberId: string): Promise<QrState> {
  await requireAdmin();
  if (!isUuid(numberId)) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("wa_number_qr", { p_number_id: numberId });
    if (error) return null;
    const row = (data as { status: string; qr_code: string | null; last_error: string | null }[] | null)?.[0];
    if (!row) return null;
    const svg = row.qr_code
      ? await QRCode.toString(row.qr_code, { type: "svg", margin: 2, errorCorrectionLevel: "L" })
      : null;
    return { status: row.status, svg, error: row.last_error };
  } catch {
    return null;
  }
}
