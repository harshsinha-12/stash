import { expect, test } from "@playwright/test";

/**
 * The app built without any Supabase settings (`E2E_NO_BACKEND=1`): private
 * routes stay locked and the sign-in screen says what to configure.
 */

test("private routes redirect to sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
});

test("the sign-in screen explains the missing configuration", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Welcome back" })).toBeVisible();
  await expect(page.getByText("Sign-in isn't connected yet.")).toBeVisible();

  await page.getByLabel("Email", { exact: true }).fill("someone@example.test");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("password123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator('[data-slot="alert"][data-tone="error"]')).toHaveText(
    "Sign-in isn't set up on this server yet.",
  );
});

test("serves baseline security headers", async ({ request }) => {
  const response = await request.get("/login");
  expect(response.ok()).toBe(true);
  const headers = response.headers();
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-powered-by"]).toBeUndefined();
});
