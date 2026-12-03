import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsoleSender, getSender, WhatsAppNotConfiguredError } from "./sender";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("ConsoleSender", () => {
  it("logs the code outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await new ConsoleSender().sendVerificationCode("+447700900123", "123456");
    expect(log).toHaveBeenCalledWith("[dev] WhatsApp code for +447700900123: 123456");
  });

  it("throws and never logs in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await expect(new ConsoleSender().sendVerificationCode("+447700900123", "123456")).rejects.toBeInstanceOf(
      WhatsAppNotConfiguredError,
    );
    expect(log).not.toHaveBeenCalled();
  });
});

describe("getSender", () => {
  it("defaults to console", () => {
    expect(getSender({})).toBeInstanceOf(ConsoleSender);
    expect(getSender({ WHATSAPP_PROVIDER: "console" })).toBeInstanceOf(ConsoleSender);
  });
  it("rejects unknown providers", () => {
    expect(() => getSender({ WHATSAPP_PROVIDER: "nope" })).toThrow(WhatsAppNotConfiguredError);
  });
});
