import { describe, expect, it } from "vitest";

import { checkStashDatabaseUrl, STASH_PROJECT_REF } from "./stash-db-url.mjs";

const OTHER_REF = "abcdefghijklmnopqrst";
const pooler = (ref, port = 5432) =>
  `postgresql://postgres.${ref}:p%40ss@aws-0-ap-northeast-1.pooler.supabase.com:${port}/postgres`;

describe("checkStashDatabaseUrl", () => {
  it("accepts the Stash Session pooler URL", () => {
    expect(checkStashDatabaseUrl(pooler(STASH_PROJECT_REF))).toEqual({
      ok: true,
      ref: STASH_PROJECT_REF,
      host: "aws-0-ap-northeast-1.pooler.supabase.com",
      port: "5432",
      warnings: [],
    });
  });

  it("refuses another project and never echoes the password", () => {
    const result = checkStashDatabaseUrl(pooler(OTHER_REF));
    expect(result.ok).toBe(false);
    expect(result.reason).toContain(OTHER_REF);
    expect(result.reason).not.toContain("p@ss");
  });

  it("refuses a URL that mentions the Stash ref outside the user or host", () => {
    const sneaky = `postgresql://postgres.${OTHER_REF}:${STASH_PROJECT_REF}@aws-0-ap-northeast-1.pooler.supabase.com:5432/${STASH_PROJECT_REF}`;
    expect(checkStashDatabaseUrl(sneaky).ok).toBe(false);
  });

  it("refuses the Transaction pooler", () => {
    const result = checkStashDatabaseUrl(pooler(STASH_PROJECT_REF, 6543));
    expect(result).toMatchObject({ ok: false });
    expect(result.reason).toMatch(/Session pooler/);
  });

  it("allows the direct host with an IPv6 warning", () => {
    const result = checkStashDatabaseUrl(
      `postgresql://postgres:secret@db.${STASH_PROJECT_REF}.supabase.co:5432/postgres`,
    );
    expect(result).toMatchObject({ ok: true, ref: STASH_PROJECT_REF });
    expect(result.warnings[0]).toMatch(/IPv6/);
  });

  it.each([
    [undefined, /not set/],
    ["   ", /not set/],
    ["not a url", /valid/],
    ["mysql://user@db.example.com/stash", /postgresql/],
    ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", /not a Supabase/],
  ])("refuses %j", (raw, reason) => {
    const result = checkStashDatabaseUrl(raw);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(reason);
  });
});
