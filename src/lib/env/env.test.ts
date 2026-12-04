import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  EnvError,
  getPublicEnv,
  requireSupabaseEnv,
  siteUrlRequiredError,
  SupabaseNotConfiguredError,
} from "./public";
import { requireServiceRoleEnv } from "./server";
import { supabaseKeyKind } from "./shared";

vi.mock("server-only", () => ({}));

const URL_VAR = "NEXT_PUBLIC_SUPABASE_URL";
const KEY_VAR = "NEXT_PUBLIC_SUPABASE_ANON_KEY";
const SITE_VAR = "NEXT_PUBLIC_SITE_URL";
const SECRET_VAR = "SUPABASE_SERVICE_ROLE_KEY";

const PUBLISHABLE = "sb_publishable_local1234567890";
const SECRET = "sb_secret_local1234567890";

function jwt(payload: object) {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.signature`;
}
const LEGACY_ANON = jwt({ iss: "supabase-demo", role: "anon", exp: 1983812996 });
const LEGACY_SERVICE = jwt({ iss: "supabase-demo", role: "service_role", exp: 1983812996 });

function setEnv(values: Partial<Record<string, string>>) {
  for (const name of [URL_VAR, KEY_VAR, SITE_VAR, SECRET_VAR]) {
    vi.stubEnv(name, values[name] ?? "");
  }
}

function errorOf(run: () => unknown): Error {
  try {
    run();
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a throw");
}

beforeEach(() => setEnv({}));
afterEach(() => vi.unstubAllEnvs());

describe("supabaseKeyKind", () => {
  it.each([
    [PUBLISHABLE, "publishable"],
    [SECRET, "secret"],
    [LEGACY_ANON, "anon"],
    [LEGACY_SERVICE, "service_role"],
    [jwt({ role: "authenticated" }), "unknown"],
    ["not-a-key", "unknown"],
    ["a.%%%.c", "unknown"],
  ])("classifies %s as %s", (key, kind) => {
    expect(supabaseKeyKind(key)).toBe(kind);
  });
});

describe("getPublicEnv", () => {
  it("runs without a backend when nothing is set", () => {
    expect(getPublicEnv()).toEqual({ supabase: null, siteUrl: null });
  });

  it("treats blank values as unset", () => {
    setEnv({ [URL_VAR]: "  ", [KEY_VAR]: " " });
    expect(getPublicEnv().supabase).toBeNull();
  });

  it.each([
    ["a publishable key", PUBLISHABLE],
    ["a legacy anon key", LEGACY_ANON],
  ])("accepts %s", (_label, key) => {
    setEnv({
      [URL_VAR]: "http://127.0.0.1:54321/",
      [KEY_VAR]: key,
      [SITE_VAR]: "https://stash.test/",
    });
    expect(getPublicEnv()).toEqual({
      supabase: { url: "http://127.0.0.1:54321", anonKey: key },
      siteUrl: "https://stash.test",
    });
  });

  it.each([
    ["an sb_secret_ key", SECRET],
    ["a legacy service_role key", LEGACY_SERVICE],
  ])("refuses %s in the browser key and never echoes it", (_label, key) => {
    setEnv({ [URL_VAR]: "http://127.0.0.1:54321", [KEY_VAR]: key });
    const error = errorOf(getPublicEnv);
    expect(error).toBeInstanceOf(EnvError);
    expect(error.message).toContain(KEY_VAR);
    expect(error.message).toContain("secret key");
    expect(error.message).not.toContain(key);
  });

  it("refuses a value that is not a Supabase key", () => {
    setEnv({ [URL_VAR]: "http://127.0.0.1:54321", [KEY_VAR]: "paste-error" });
    expect(errorOf(getPublicEnv).message).toMatch(
      /NEXT_PUBLIC_SUPABASE_ANON_KEY is not a Supabase/,
    );
  });

  it.each([
    [URL_VAR, "not a url"],
    [URL_VAR, "ftp://example.com"],
    [SITE_VAR, "stash.test"],
  ])("refuses a malformed %s", (name, value) => {
    setEnv({ [URL_VAR]: "http://127.0.0.1:54321", [KEY_VAR]: PUBLISHABLE, [name]: value });
    expect(errorOf(getPublicEnv).message).toContain(`${name} must be an http(s) URL`);
  });

  it("names the missing half of a half-set configuration", () => {
    setEnv({ [URL_VAR]: "http://127.0.0.1:54321" });
    expect(errorOf(getPublicEnv).message).toMatch(/^NEXT_PUBLIC_SUPABASE_ANON_KEY is not set/);

    setEnv({ [KEY_VAR]: PUBLISHABLE });
    expect(errorOf(getPublicEnv).message).toMatch(/^NEXT_PUBLIC_SUPABASE_URL is not set/);
  });

  it("does not demand a site URL at build time (typegen and builds stay usable)", () => {
    vi.stubEnv("NODE_ENV", "production");
    setEnv({ [URL_VAR]: "http://127.0.0.1:54321", [KEY_VAR]: PUBLISHABLE });
    expect(getPublicEnv().siteUrl).toBeNull();
    expect(siteUrlRequiredError().message).toMatch(/^NEXT_PUBLIC_SITE_URL is not set/);
  });

  it("requireSupabaseEnv names both variables when Supabase is off", () => {
    const error = errorOf(requireSupabaseEnv);
    expect(error).toBeInstanceOf(SupabaseNotConfiguredError);
    expect(error.message).toContain(`${URL_VAR} and ${KEY_VAR} are not set`);
  });
});

describe("requireServiceRoleEnv", () => {
  it.each([
    ["an sb_secret_ key", SECRET],
    ["a legacy service_role key", LEGACY_SERVICE],
  ])("accepts %s", (_label, key) => {
    setEnv({ [URL_VAR]: "http://127.0.0.1:54321", [KEY_VAR]: PUBLISHABLE, [SECRET_VAR]: key });
    expect(requireServiceRoleEnv()).toEqual({ url: "http://127.0.0.1:54321", serviceRoleKey: key });
  });

  it("names the missing secret", () => {
    setEnv({ [URL_VAR]: "http://127.0.0.1:54321", [KEY_VAR]: PUBLISHABLE });
    expect(errorOf(requireServiceRoleEnv).message).toMatch(/^SUPABASE_SERVICE_ROLE_KEY is not set/);
  });

  it("refuses a public key in the secret variable", () => {
    setEnv({
      [URL_VAR]: "http://127.0.0.1:54321",
      [KEY_VAR]: PUBLISHABLE,
      [SECRET_VAR]: LEGACY_ANON,
    });
    const error = errorOf(requireServiceRoleEnv);
    expect(error.message).toContain(`${SECRET_VAR} holds a public key`);
    expect(error.message).not.toContain(LEGACY_ANON);
  });

  it("needs the public Supabase settings too", () => {
    setEnv({ [SECRET_VAR]: SECRET });
    expect(errorOf(requireServiceRoleEnv)).toBeInstanceOf(SupabaseNotConfiguredError);
  });
});
