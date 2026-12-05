import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "./crypto.js";

describe("session encryption", () => {
  const key = randomBytes(32);

  it("round-trips and never stores the plaintext", () => {
    const stored = encrypt(key, '{"secret":"abc"}', "n1:creds");
    expect(stored).not.toContain("secret");
    expect(decrypt(key, stored, "n1:creds")).toBe('{"secret":"abc"}');
  });

  it("refuses a value moved to another row or number", () => {
    const stored = encrypt(key, "x", "n1:creds");
    expect(() => decrypt(key, stored, "n2:creds")).toThrow();
  });

  it("refuses a wrong key and a tampered value", () => {
    const stored = encrypt(key, "x", "a");
    expect(() => decrypt(randomBytes(32), stored, "a")).toThrow();
    const parts = stored.split(".");
    parts[3] = Buffer.from("y").toString("base64url");
    expect(() => decrypt(key, parts.join("."), "a")).toThrow();
  });
});
