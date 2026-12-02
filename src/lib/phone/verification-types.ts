export type StartResult =
  | { status: "sent"; id: string }
  | { status: "rate_limited"; retry_after_seconds: number };

export type VerifyResult =
  | { status: "ok" | "no_code" | "expired" | "locked" | "phone_in_use" }
  | { status: "wrong"; remaining_attempts: number };
