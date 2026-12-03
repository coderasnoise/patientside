import { createHmac, randomBytes } from "node:crypto";

export function hmacSha256Hex(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data, "utf8").digest("hex");
}

export function newRandomKey(): string {
  return `${Date.now()}${randomBytes(8).toString("hex")}`;
}

// IYZWSv2: signature = HMAC-SHA256(secret, randomKey + uriPath + body) as hex;
// header = "IYZWSv2 " + base64("apiKey:<k>&randomKey:<r>&signature:<s>").
// uriPath is the path only (no host, no query string).
export function buildAuthorization(args: {
  apiKey: string;
  secretKey: string;
  randomKey: string;
  uriPath: string;
  body: string;
}): string {
  const signature = hmacSha256Hex(args.secretKey, args.randomKey + args.uriPath + args.body);
  const raw = `apiKey:${args.apiKey}&randomKey:${args.randomKey}&signature:${signature}`;
  return `IYZWSv2 ${Buffer.from(raw, "utf8").toString("base64")}`;
}
