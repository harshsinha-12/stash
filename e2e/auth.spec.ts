import { expect, test } from "@playwright/test";

import {
  completeOnboarding,
  emailLink,
  signInWithPassword,
  signOutFromSettings,
  signUpAndOnboard,
  signUpWithPassword,
  testIdentity,
} from "./support/auth";

/**
 * Auth against local Supabase: real sign-up emails through Mailpit, the
 * onboarding gate, route guards and sign-out. Every test uses a new account.
 */

test("signs up, confirms by email, onboards and lands on the dashboard", async ({
  page,
  request,
  isMobile,
}) => {
  const user = testIdentity("signup");
  await signUpWithPassword(page, user.email, user.password);

  // The confirmation link signs the user in and sends them to onboarding.
  await page.goto(await emailLink(request, user.email, { subject: /confirm/i }));
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByRole("heading", { name: "Make it yours" })).toBeVisible();

  // Until onboarding is done, app routes send the user back here.
  await page.goto("/library");
  await expect(page).toHaveURL(/\/onboarding$/);

  // Format, reserved names and availability are checked inline.
  const username = page.getByLabel("Username");
  await username.fill("ab");
  await expect(page.getByText("Use at least 3 characters.")).toBeVisible();
  await username.fill("admin");
  await expect(page.getByText("@admin is reserved. Try another.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to Stash" })).toBeDisabled();
  await expect(page.getByLabel("Time zone")).not.toHaveValue("");

  await completeOnboarding(page, user.username);
  if (!isMobile) {
    await expect(
      page.getByRole("link", { name: `Account settings for @${user.username}` }),
    ).toBeVisible();
  }

  // Signed-in, onboarded users skip the auth screens and onboarding.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("guards private routes and returns to the requested page after sign-in", async ({
  page,
  request,
}) => {
  const user = testIdentity("guard");
  await signUpAndOnboard(page, request, user);
  await signOutFromSettings(page);

  await page.goto("/library?view=grid");
  await expect(page).toHaveURL(/\/login\?next=%2Flibrary%3Fview%3Dgrid$/);

  await signInWithPassword(page, user.email, "not-the-password");
  await expect(page.locator('[data-slot="alert"]')).toContainText("don't match");

  await signInWithPassword(page, user.email, user.password);
  await expect(page).toHaveURL(/\/library\?view=grid$/);
  await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();
});

test("signing in ignores an off-site destination", async ({ page, request }) => {
  const user = testIdentity("offsite");
  await signUpAndOnboard(page, request, user);
  await signOutFromSettings(page);

  await page.goto("/login?next=/.//evil.example");
  await signInWithPassword(page, user.email, user.password);
  await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:\d+\/dashboard$/);
});

test("rejects a username someone else already has", async ({ page, request, browser }) => {
  const first = testIdentity("taken");
  await signUpAndOnboard(page, request, first);

  const context = await browser.newContext();
  const other = await context.newPage();
  const second = testIdentity("second");
  await signUpWithPassword(other, second.email, second.password);
  await other.goto(await emailLink(request, second.email, { subject: /confirm/i }));
  await expect(other).toHaveURL(/\/onboarding$/);
  await other.getByLabel("Username").fill(first.username);
  await expect(other.getByText(`@${first.username} is already taken. Try another.`)).toBeVisible();
  await context.close();
});

test("updates the username and time zone in settings, then signs out", async ({
  page,
  request,
}) => {
  const user = testIdentity("settings");
  await signUpAndOnboard(page, request, user);

  await page.goto("/settings");
  await expect(page.locator("#account").getByText(user.email)).toBeVisible();

  const renamed = `${user.username.slice(0, 24)}-new`;
  const usernameForm = page.locator("form", { has: page.getByLabel("Username") });
  await page.getByLabel("Username").fill(renamed);
  await expect(page.getByText(`@${renamed} is available.`)).toBeVisible();
  await usernameForm.getByRole("button", { name: "Save" }).click();
  await expect(usernameForm.getByRole("status")).toHaveText("Saved");

  const zoneForm = page.locator("form", { has: page.getByLabel("Time zone") });
  await page.getByLabel("Time zone").selectOption("Asia/Tokyo");
  await zoneForm.getByRole("button", { name: "Save" }).click();
  await expect(zoneForm.getByRole("status")).toHaveText("Saved");

  await page.reload();
  await expect(page.getByLabel("Username")).toHaveValue(renamed);
  await expect(page.getByLabel("Time zone")).toHaveValue("Asia/Tokyo");

  await signOutFromSettings(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("signs in with a magic link", async ({ page, request }) => {
  const user = testIdentity("magic");
  await signUpAndOnboard(page, request, user);
  await signOutFromSettings(page);

  const sentAt = new Date();
  await page.getByRole("tab", { name: "Email link" }).click();
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  await page.goto(
    await emailLink(request, user.email, { subject: /sign-in link|magic link/i, after: sentAt }),
  );
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("resets a forgotten password", async ({ page, request }) => {
  const user = testIdentity("reset");
  await signUpAndOnboard(page, request, user);
  await signOutFromSettings(page);

  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reset your password" })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  const sentAt = new Date();
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  await page.goto(await emailLink(request, user.email, { subject: /reset/i, after: sentAt }));
  await expect(page).toHaveURL(/\/reset-password$/);
  const newPassword = `${user.password}-2`;
  await page.getByLabel("New password").fill(newPassword);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await signOutFromSettings(page);
  await signInWithPassword(page, user.email, newPassword);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("validates inline and explains providers that aren't set up", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your email address.")).toBeVisible();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toBeFocused();

  await page.getByLabel("Email", { exact: true }).fill("not-an-email");
  await page.getByLabel("Email", { exact: true }).blur();
  await expect(page.getByText(/Enter a valid email address/)).toBeVisible();

  // Google and GitHub are off in the local stack: the button explains instead of failing.
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(
    page.getByText("Google sign-in isn't set up yet. Use your email for now."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/signup$/);
});

test("an expired or reused email link explains what to do", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied&error_code=otp_expired&flow=magiclink");
  await expect(page).toHaveURL(/\/login\?error=link_expired$/);
  await expect(page.locator('[data-slot="alert"]')).toContainText("expired");

  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
});
