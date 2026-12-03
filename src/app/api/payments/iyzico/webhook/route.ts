import { getIyzicoEnv } from "@/lib/env";
import { iyzicoPost, IyzicoTransportError } from "@/lib/payments/iyzico/client";
import { buildRetrieveBody, RETRIEVE_PATH } from "@/lib/payments/iyzico/request";
import { parseRetrieveResponse } from "@/lib/payments/iyzico/response";
import { parseWebhookPayload, verifyWebhookSignature, WEBHOOK_SIGNATURE_HEADER } from "@/lib/payments/iyzico/webhook";
import { settlePayment, type PaymentsDb } from "@/lib/payments/settle";
import { createAdminClient } from "@/lib/supabase/admin";

const ok = () => Response.json({ received: true }, { status: 200 });
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// iyzico server-to-server notification (configured in the merchant panel). Order matters:
//   1. verify the signature (no DB access before that, 401 otherwise),
//   2. never trust the payload for money: re-run the callback's retrieve + decidePayment via the
//      shared settlePayment (atomic RPCs).
// 2xx stops iyzico's retries; 5xx asks for one. Nothing secret or card-related is logged.
export async function POST(request: Request) {
  let secretKey: string;
  try {
    secretKey = getIyzicoEnv().secretKey;
  } catch {
    console.error("[iyzico webhook] not configured");
    return new Response(null, { status: 503 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const payload = parseWebhookPayload(json);
  if (!payload) return new Response(null, { status: 400 });
  if (!verifyWebhookSignature(secretKey, payload, request.headers.get(WEBHOOK_SIGNATURE_HEADER))) {
    return new Response(null, { status: 401 });
  }

  // Authentic but not a Checkout Form payment success: acknowledge so iyzico stops retrying.
  // (A FAILURE event never changes state here; the callback / retrieve decide failures.)
  if (payload.iyziEventType !== "CHECKOUT_FORM_AUTH" || payload.status !== "SUCCESS") return ok();

  try {
    const db = createAdminClient() as unknown as PaymentsDb;
    const lookup = isUuid(payload.paymentConversationId) ? { id: payload.paymentConversationId } : { token: payload.token };
    let outcome = await settlePayment(db, { token: payload.token }, fetchResult);
    if (outcome.decision.action === "unknown_token" && "id" in lookup) {
      outcome = await settlePayment(db, lookup, fetchResult);
    }
    if (!outcome.retrieved) return new Response(null, { status: 503 }); // iyzico unreachable: retry
    const rpc = outcome.rpcStatus;
    if (rpc === "conflict" || rpc === "not_settleable") {
      console.error(`[iyzico webhook] ${rpc} payment=${outcome.paymentId}`);
    }
    if (outcome.decision.action === "fail" && outcome.decision.reason === "amount_mismatch") {
      console.error(`[iyzico webhook] amount_mismatch payment=${outcome.paymentId}`);
    }
    return ok();
  } catch (e) {
    console.error(`[iyzico webhook] error ${e instanceof Error ? e.message : "unknown"}`);
    return new Response(null, { status: 500 });
  }
}

async function fetchResult(token: string, paymentId: string) {
  try {
    return parseRetrieveResponse(await iyzicoPost(RETRIEVE_PATH, buildRetrieveBody(token, paymentId)));
  } catch (e) {
    if (e instanceof IyzicoTransportError) return null;
    throw e;
  }
}
