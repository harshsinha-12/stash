import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  emailSchema,
  fieldErrorsFrom,
  isValidTimeZone,
  newPasswordSchema,
  normalizeUsername,
  suggestUsername,
  usernameIssue,
  usernameSchema,
} from "./validation";

describe("emailSchema", () => {
  it("trims a valid address", () => {
    expect(emailSchema.parse("  you@example.com ")).toBe("you@example.com");
  });

  it.each([
    ["", "Enter your email address."],
    ["not-an-email", "Enter a valid email address, like you@example.com."],
    [`${"a".repeat(250)}@x.io`, "That email address is too long."],
  ])("explains %j", (value, message) => {
    const result = emailSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });
});

describe("newPasswordSchema", () => {
  it("needs 8 to 72 characters", () => {
    expect(newPasswordSchema.safeParse("1234567").success).toBe(false);
    expect(newPasswordSchema.safeParse("12345678").success).toBe(true);
    expect(newPasswordSchema.safeParse("x".repeat(73)).success).toBe(false);
  });
});

describe("usernames", () => {
  it("normalizes what the user types", () => {
    expect(normalizeUsername(" Ada Lovelace ")).toBe("adalovelace");
  });

  it.each([
    ["", "Choose a username."],
    ["ada.l", "Use lowercase letters, numbers, hyphens and underscores."],
    ["_ada", "Start with a letter or a number."],
    ["ab", "Use at least 3 characters."],
    ["a".repeat(31), "Use 30 characters or fewer."],
    ["ada_l-99", null],
  ])("usernameIssue(%j)", (value, issue) => {
    expect(usernameIssue(value)).toBe(issue);
  });

  it("usernameSchema lowercases before checking", () => {
    expect(usernameSchema.parse("Ada")).toBe("ada");
    expect(usernameSchema.safeParse("A").success).toBe(false);
  });

  it.each([
    ["Ada.Lovelace@example.com", "adalovelace"],
    ["octo-cat", "octo-cat"],
    ["__x@example.com", ""],
    ["ab@example.com", ""],
    [null, ""],
  ])("suggestUsername(%j)", (source, suggestion) => {
    expect(suggestUsername(source)).toBe(suggestion);
  });
});

describe("isValidTimeZone", () => {
  it.each([
    ["Asia/Kolkata", true],
    ["UTC", true],
    ["Mars/Olympus_Mons", false],
    ["", false],
  ])("%j → %s", (zone, valid) => {
    expect(isValidTimeZone(zone)).toBe(valid);
  });
});

describe("fieldErrorsFrom", () => {
  it("keeps the first message per field", () => {
    const schema = z.object({ email: emailSchema, password: newPasswordSchema });
    const result = schema.safeParse({ email: "", password: "x" });
    expect(fieldErrorsFrom(result.error!)).toEqual({
      email: "Enter your email address.",
      password: "Use at least 8 characters.",
    });
  });
});
