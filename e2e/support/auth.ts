import { expect, type APIRequestContext, type Page } from "@playwright/test";

/** Mailpit (local Supabase's inbox) web API. */
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

export const TEST_PASSWORD = "correct-horse-battery";

/** Signed-in browser state for the app-shell smoke tests (written by auth.setup.ts). */
export const AUTH_STATE = "e2e/.auth/user.json";

/** A fresh identity per test, so parallel tests and repeated runs never collide. */
export function testIdentity(prefix: string) {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  return {
    email: `${prefix}-${id}@example.test`,
    username: `${prefix.replace(/[^a-z0-9]/g, "").slice(0, 8)}${id}`.slice(0, 30),
    password: TEST_PASSWORD,
  };
}

type MailpitSummary = { ID: string; Subject: string; Created: string };

/**
 * Waits for the newest email to `to` (optionally matching `subject`) and
 * returns the Supabase verify link inside it.
 */
export async function emailLink(
  request: APIRequestContext,
  to: string,
  { subject, after }: { subject?: RegExp; after?: Date } = {},
): Promise<string> {
  let link = "";
  await expect
    .poll(
      async () => {
        const search = await request.get(`${MAILPIT_URL}/api/v1/search`, {
          params: { query: `to:"${to}"`, limit: "10" },
        });
        if (!search.ok()) return "";
        const { messages } = (await search.json()) as { messages: MailpitSummary[] };
        const match = messages.find(
          (message) =>
            (!subject || subject.test(message.Subject)) &&
            (!after || new Date(message.Created) >= after),
        );
        if (!match) return "";
        const detail = await request.get(`${MAILPIT_URL}/api/v1/message/${match.ID}`);
        const { Text } = (await detail.json()) as { Text: string };
        link = Text.match(/https?:\/\/[^\s)"<>]+\/auth\/v1\/verify\?[^\s)"<>]+/)?.[0] ?? "";
        return link;
      },
      { message: `email link for ${to}`, timeout: 20_000, intervals: [250, 500, 1000] },
    )
    .not.toBe("");
  return link;
}

export async function signUpWithPassword(page: Page, email: string, password: string) {
  await page.goto("/signup");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
}

export async function completeOnboarding(page: Page, username: string) {
  await expect(page).toHaveURL(/\/onboarding$/);
  const field = page.getByLabel("Username");
  await field.fill(username);
  await expect(page.getByText(`@${username} is available.`)).toBeVisible();
  await page.getByRole("button", { name: "Continue to Stash" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Stay curious." })).toBeVisible();
}

/** Full sign-up: form, confirmation email, onboarding. Leaves the page on /dashboard. */
export async function signUpAndOnboard(
  page: Page,
  request: APIRequestContext,
  identity: { email: string; password: string; username: string },
) {
  await signUpWithPassword(page, identity.email, identity.password);
  await page.goto(await emailLink(request, identity.email, { subject: /confirm/i }));
  await completeOnboarding(page, identity.username);
}

export async function signInWithPassword(page: Page, email: string, password: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function signOutFromSettings(page: Page) {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login\?notice=signed_out$/);
  await expect(page.getByText("You're signed out.")).toBeVisible();
}
