import { describe, expect, it } from "vitest";

import {
  authBanner,
  authErrorMessage,
  callbackErrorKey,
  GENERIC_AUTH_ERROR,
  NETWORK_AUTH_ERROR,
  profileErrorFields,
  providerUnavailableMessage,
} from "./messages";

describe("authErrorMessage", () => {
  it("maps known Supabase Auth codes to one helpful line", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toMatch(/don't match/);
    expect(authErrorMessage({ code: "over_email_send_rate_limit" })).toMatch(/Wait a minute/);
  });

  it("explains network failures and rate limits without a code", () => {
    expect(authErrorMessage({ name: "AuthRetryableFetchError" })).toBe(NETWORK_AUTH_ERROR);
    expect(authErrorMessage({ status: 429 })).toMatch(/Too many attempts/);
  });

  it("never leaks unknown errors", () => {
    expect(authErrorMessage({ code: "unexpected_failure", status: 500 })).toBe(GENERIC_AUTH_ERROR);
    expect(authErrorMessage(null)).toBe(GENERIC_AUTH_ERROR);
  });
});

describe("authBanner", () => {
  it("shows known errors and notices", () => {
    expect(authBanner({ error: "link_expired" })?.tone).toBe("error");
    expect(authBanner({ notice: "signed_out" })).toEqual({
      tone: "info",
      message: "You're signed out. See you soon.",
    });
  });

  it("treats an unknown error as an invalid link and ignores unknown notices", () => {
    expect(authBanner({ error: "<script>" })?.message).toMatch(/didn't work/);
    expect(authBanner({ notice: "<script>" })).toBeNull();
    expect(authBanner({})).toBeNull();
  });
});

describe("callbackErrorKey", () => {
  it.each([
    ["otp_expired", "link_expired"],
    ["flow_state_expired", "link_expired"],
    ["access_denied", "access_denied"],
    ["pkce_code_verifier_not_found", "link_other_browser"],
    ["bad_oauth_state", "oauth_failed"],
    [null, "link_invalid"],
  ])("%s → %s", (code, key) => {
    expect(callbackErrorKey(code)).toBe(key);
  });
});

describe("providerUnavailableMessage", () => {
  it("names the provider", () => {
    expect(providerUnavailableMessage("github")).toBe(
      "GitHub sign-in isn't set up yet. Use your email for now.",
    );
  });
});

describe("profileErrorFields", () => {
  it.each([
    [
      { code: "23505", message: 'duplicate key value violates "profiles_username_key"' },
      "username",
    ],
    [{ code: "23514", message: "username is reserved: admin" }, "username"],
    [{ code: "22023", message: "invalid time zone: Mars/Base" }, "timezone"],
    [{ code: "42501", message: "permission denied" }, "form"],
  ])("maps %j to the %s field", (error, field) => {
    expect(Object.keys(profileErrorFields(error))).toEqual([field]);
  });

  it("returns nothing without an error", () => {
    expect(profileErrorFields(null)).toEqual({});
  });
});
