import { expect, test, type Locator, type Page } from "@playwright/test";

import { AUTH_STATE } from "./support/auth";

/**
 * Paste-to-card against the real stack: capture RPC under RLS, the post-save
 * enrichment kick, the SSRF-safe fetcher and polling. Pages come from the
 * local fixture site (e2e/fixtures/server.mjs), never the internet.
 */
test.use({ storageState: AUTH_STATE });

const FIXTURES = "http://fixtures.test:8080";

/** Unique paths per test run, so the shared account never sees "already saved". */
function run() {
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** The card for a link. Matched by URL: desktop and mobile share one account. */
function cardFor(page: Page, url: string): Locator {
  return page.getByRole("article").filter({ has: page.locator(`a[href="${url}"]`) });
}

test("pasted links become cards that fill in as their details arrive", async ({ page }) => {
  const id = run();
  const articleUrl = `${FIXTURES}/${id}/article`;
  const membersUrl = `${FIXTURES}/${id}/members`;
  const goneUrl = `${FIXTURES}/${id}/gone`;
  await page.goto("/dashboard");
  const input = page.getByRole("textbox", { name: "Link to save" });
  await input.fill([articleUrl, membersUrl, goneUrl].join("\n"));
  await expect(page.getByRole("button", { name: "Save 3" })).toBeVisible();
  await input.press("Enter");

  // URL-only cards straight away.
  await expect(page.getByRole("status").first()).toHaveText(/Saved 3 links\./);
  const members = cardFor(page, membersUrl);
  await expect(members.getByRole("heading", { name: new RegExp(`${id}/members`) })).toBeVisible();
  // A bare link as the title is one long word; it must wrap, not widen the page.
  const box = await members.boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()!.width);

  // The article fills in from its Open Graph tags.
  const article = cardFor(page, articleUrl);
  await expect(article).toHaveAttribute("data-status", "ready", { timeout: 20_000 });
  await expect(article.getByRole("heading", { name: /Designing calm software/ })).toBeVisible();
  await expect(article.getByText("Field Notes", { exact: true })).toBeVisible();
  await expect(article.getByText("6 min read", { exact: true })).toBeVisible();

  // A sign-in wall keeps a usable card and asks for details instead.
  await expect(members.getByText("Limited preview")).toBeVisible({ timeout: 20_000 });

  // A dead link fails permanently but stays saved, with a retry.
  const gone = cardFor(page, goneUrl);
  await expect(gone.getByText("No preview available")).toBeVisible({ timeout: 20_000 });
  await expect(gone.getByRole("button", { name: /^Retry/ })).toBeVisible();

  // Manual details are saved and survive a reload.
  await members.getByRole("button", { name: /^Add details/ }).click();
  const dialog = page.getByRole("dialog", { name: "Edit details" });
  await dialog.getByLabel("Title").fill("Members-only field notes");
  // The radios are visually hidden inside chip labels; click the chip like a person would.
  await dialog.getByText("Article", { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: "Article", exact: true })).toBeChecked();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(members.getByRole("heading", { name: /Members-only field notes/ })).toBeVisible();
  await expect(members.getByText("Article", { exact: true })).toBeVisible();
});

test("saving a link twice returns the existing card", async ({ page }) => {
  const url = `${FIXTURES}/${run()}/article`;
  await page.goto("/dashboard");
  const input = page.getByRole("textbox", { name: "Link to save" });

  await input.fill(url);
  await input.press("Enter");
  await expect(page.getByRole("status").first()).toHaveText(/Saved\./);

  await input.fill(`${url}?utm_source=newsletter#comments`);
  await input.press("Enter");
  await expect(page.getByRole("status").first()).toHaveText("Already in your stash.");
  // One card, still pointing at the link as first saved.
  await expect(page.locator(`article a[href="${url}"]`)).toHaveCount(1);
  await expect(page.locator('article a[href*="utm_source"]')).toHaveCount(0);
});

test("private and non-web links are refused before anything is saved", async ({ page }) => {
  await page.goto("/dashboard");
  const input = page.getByRole("textbox", { name: "Link to save" });

  await input.fill("http://127.0.0.1:8080/admin");
  await input.press("Enter");
  await expect(input).toHaveAttribute("aria-invalid", "true");

  await input.fill("javascript:alert(1)");
  await input.press("Enter");
  await expect(page.getByRole("status").first()).toHaveText(/http and https/);
});
