// @vitest-environment node
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

import { trackedEnvViolations } from "./check-tracked-env.mjs";

const eslint = new ESLint();

async function ruleViolations(code, filePath = "src/lib/agent-policy-fixture.ts") {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter(({ ruleId }) => ruleId === "no-restricted-syntax");
}

describe("agent environment policy", () => {
  it.each([
    "export const value = process.env.NEXT_PUBLIC_SITE_URL;",
    'export const value = process["env"].SUPABASE_SERVICE_ROLE_KEY;',
    "export const { env } = process;",
    'import { env } from "node:process"; export { env };',
  ])("rejects configuration reads outside the env boundary", async (code) => {
    expect(await ruleViolations(code)).toHaveLength(1);
  });

  it("allows the framework mode and the validated env modules", async () => {
    expect(await ruleViolations("export const mode = process.env.NODE_ENV;")).toEqual([]);
    expect(await ruleViolations('export const mode = process["env"]["NODE_ENV"];')).toEqual([]);
    expect(
      await ruleViolations(
        "export const value = process.env.SUPABASE_SERVICE_ROLE_KEY;",
        "src/lib/env/server.ts",
      ),
    ).toEqual([]);
  });

  it("flags local environment files while allowing tracked templates", () => {
    expect(
      trackedEnvViolations([
        ".env.example",
        "tests/.env.example",
        ".env.local",
        "apps/.env.preview",
      ]),
    ).toEqual([".env.local", "apps/.env.preview"]);
  });
});
