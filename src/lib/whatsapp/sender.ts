export interface WhatsAppSender {
  sendVerificationCode(toE164: string, code: string): Promise<void>;
}

export class WhatsAppNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WhatsAppNotConfiguredError";
  }
}

/**
 * Development fallback: prints the code to the server log. It refuses to run
 * in production so a code can never end up in production logs.
 */
export class ConsoleSender implements WhatsAppSender {
  async sendVerificationCode(toE164: string, code: string): Promise<void> {
    if (process.env.NODE_ENV === "production") {
      throw new WhatsAppNotConfiguredError(
        "No WhatsApp provider is configured for production. Set WHATSAPP_PROVIDER to a real provider; the console sender is development only.",
      );
    }
    console.log(`[dev] WhatsApp code for ${toE164}: ${code}`);
  }
}

// Read lazily (at call time), never at module load, so `next build` needs no env.
export function getSender(env: Record<string, string | undefined> = process.env): WhatsAppSender {
  const provider = (env.WHATSAPP_PROVIDER ?? "console").trim().toLowerCase();
  switch (provider) {
    case "console":
      return new ConsoleSender();
    // TODO(sprint 2+): add the real WhatsApp provider here once one is chosen.
    // Do not add a provider case until its API and credentials are decided.
    default:
      throw new WhatsAppNotConfiguredError(`Unknown WHATSAPP_PROVIDER: "${provider}".`);
  }
}
