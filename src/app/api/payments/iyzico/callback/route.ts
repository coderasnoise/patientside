import { getSiteUrl } from "@/lib/env";
import { iyzicoPost, IyzicoTransportError } from "@/lib/payments/iyzico/client";
import { buildRetrieveBody, RETRIEVE_PATH } from "@/lib/payments/iyzico/request";
import { parseRetrieveResponse } from "@/lib/payments/iyzico/response";
import { settleByToken, type PaymentsDb } from "@/lib/payments/settle";
import { createAdminClient } from "@/lib/supabase/admin";

// iyzico POSTs here cross-site (form body with `token`), so the user's cookies are not sent
// (SameSite). This route therefore never touches the session: the payment is identified by the
// token alone and the result is verified server-side with iyzico before anything is changed.
export async function POST(request: Request) {
  let paymentId: string | null = null;
  try {
    const form = await request.formData();
    const token = form.get("token");
    if (typeof token === "string" && token !== "" && token.length < 512) {
      const outcome = await settleByToken(
        createAdminClient() as unknown as PaymentsDb,
        token,
        async (t, id) => {
          try {
            return parseRetrieveResponse(await iyzicoPost(RETRIEVE_PATH, buildRetrieveBody(t, id)));
          } catch (e) {
            if (e instanceof IyzicoTransportError) return null; // stays pending
            throw e;
          }
        },
      );
      paymentId = outcome.paymentId;
      if (outcome.decision.action === "fail" && outcome.decision.reason === "amount_mismatch") {
        console.error(`[iyzico callback] amount_mismatch payment=${paymentId}`);
      }
    }
  } catch (e) {
    console.error(`[iyzico callback] error ${e instanceof Error ? e.message : "unknown"}`);
  }

  let base: string;
  try {
    base = getSiteUrl();
  } catch {
    base = new URL(request.url).origin;
  }
  const target = new URL("/checkout/result", base);
  if (paymentId) target.searchParams.set("payment", paymentId);
  return Response.redirect(target, 303);
}
