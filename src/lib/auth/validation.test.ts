import { describe, expect, it } from "vitest";
import {
  validateEmail,
  validateLogIn,
  validatePassword,
  validateSignUp,
} from "./validation";

describe("validateEmail", () => {
  it("accepts normal addresses", () => {
    expect(validateEmail("a@b.co")).toBeUndefined();
    expect(validateEmail("  first.last+tag@sub.example.com ")).toBeUndefined();
  });
  it.each(["", "   ", "plain", "a@b", "a@@b.com", "a b@c.com", "a@b..com", "@b.com"])(
    "rejects %j",
    (v) => {
      expect(validateEmail(v)).toBeTypeOf("string");
    },
  );
  it("rejects overlong addresses", () => {
    expect(validateEmail(`${"a".repeat(250)}@b.com`)).toBeTypeOf("string");
  });
});

describe("validatePassword", () => {
  it("accepts 10+ chars with letter and digit", () => {
    expect(validatePassword("abcdefghi1")).toBeUndefined();
    expect(validatePassword("ŞifreÇok123456")).toBeUndefined();
  });
  it("rejects empty", () => {
    expect(validatePassword("")).toMatch(/Enter a password/);
  });
  it("rejects short", () => {
    expect(validatePassword("abc12345")).toMatch(/at least 10/);
    expect(validatePassword("abcdefghi1".slice(0, 9))).toMatch(/at least 10/);
  });
  it("requires a letter", () => {
    expect(validatePassword("1234567890")).toMatch(/letter/);
  });
  it("requires a digit", () => {
    expect(validatePassword("abcdefghijk")).toMatch(/digit/);
  });
});

describe("validateSignUp / validateLogIn", () => {
  it("returns field-level errors", () => {
    expect(validateSignUp("bad", "short")).toEqual({
      email: expect.any(String),
      password: expect.any(String),
    });
    expect(validateSignUp("a@b.co", "abcdefghi1")).toEqual({});
  });
  it("login only requires a password to be present", () => {
    expect(validateLogIn("a@b.co", "x")).toEqual({});
    expect(validateLogIn("a@b.co", "")).toEqual({ password: "Enter your password." });
  });
});
