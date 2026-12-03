import "server-only";
import { getIyzicoEnv, type IyzicoEnv } from "@/lib/env";
import { buildAuthorization, newRandomKey } from "./sign";

export class IyzicoTransportError extends Error {}

// Signed POST. Returns parsed JSON (also for HTTP 4xx, which carry iyzico's error body).
// Throws IyzicoTransportError on network errors, timeouts, 5xx and non-JSON bodies.
// Never logs bodies or headers.
export async function iyzicoPost(
  path: string,
  body: unknown,
  opts: { env?: IyzicoEnv; fetchImpl?: typeof fetch; randomKey?: string } = {},
): Promise<unknown> {
  const env = opts.env ?? getIyzicoEnv();
  const raw = JSON.stringify(body);
  const randomKey = opts.randomKey ?? newRandomKey();
  const authorization = buildAuthorization({
    apiKey: env.apiKey,
    secretKey: env.secretKey,
    randomKey,
    uriPath: path,
    body: raw,
  });
  let res: Response;
  try {
    res = await (opts.fetchImpl ?? fetch)(`${env.baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: authorization,
        "x-iyzi-rnd": randomKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: raw,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new IyzicoTransportError("iyzico request failed");
  }
  if (res.status >= 500) throw new IyzicoTransportError(`iyzico http ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new IyzicoTransportError("iyzico returned non-JSON");
  }
}
