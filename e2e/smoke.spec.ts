import { expect, test } from "@playwright/test";

import { AUTH_STATE } from "./support/auth";

// App-shell tests run as the onboarded account created by auth.setup.ts.
test.use({ storageState: AUTH_STATE });

const ROUTES = [
  { label: "Dashboard", path: "/dashboard", heading: "Stay curious." },
  { label: "Library", path: "/library", heading: "Library" },
  { label: "Favorites", path: "/favorites", heading: "Favorites" },
  { label: "Queue", path: "/queue", heading: "Queue" },
  { label: "Rediscover", path: "/rediscover", heading: "Rediscover" },
  { label: "Courses", path: "/courses", heading: "Courses" },
  { label: "Collections", path: "/collections", heading: "Collections" },
  { label: "Reminders", path: "/reminders", heading: "Reminders" },
  { label: "Analytics", path: "/analytics", heading: "Analytics" },
  { label: "Archive", path: "/archive", heading: "Archive" },
  { label: "Ask Stash", path: "/ask", heading: "Ask Stash" },
  { label: "Settings", path: "/settings", heading: "Settings" },
] as const;

test("redirects / to the dashboard and renders the app shell", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Stay curious." })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Link to save" })).toBeVisible();
  const nav = isMobile
    ? page.getByRole("navigation", { name: "Primary" })
    : page.getByRole("navigation", { name: "Main" });
  await expect(nav).toBeVisible();
});

test("sidebar navigation reaches every core route", async ({ page, isMobile }) => {
  test.skip(isMobile, "The sidebar is replaced by the tab bar on small screens.");
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });

  for (const route of ROUTES) {
    const link = nav.getByRole("link", { name: route.label, exact: false });
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${route.path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(route.heading);
    await expect(link).toHaveAttribute("aria-current", "page");
  }
});

test("mobile tab bar and More sheet navigate", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile-only navigation.");
  await page.goto("/dashboard");
  const tabs = page.getByRole("navigation", { name: "Primary" });

  await tabs.getByRole("link", { name: "Library" }).click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Library");

  await tabs.getByRole("button", { name: "More" }).click();
  const sheet = page.getByRole("dialog", { name: "All pages" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(sheet).toBeHidden();
});

test("dark mode toggles and persists across reloads", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/dashboard");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/\bdark\b/);

  await page.getByRole("button", { name: "Toggle dark mode" }).first().click();
  await expect(html).toHaveClass(/\bdark\b/);

  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);

  await page.getByRole("button", { name: "Toggle dark mode" }).first().click();
  await expect(html).not.toHaveClass(/\bdark\b/);
});

test("jump-to menu opens from the keyboard and navigates", async ({ page, isMobile }) => {
  test.skip(isMobile, "Keyboard shortcut is a desktop affordance.");
  await page.goto("/dashboard");
  await page.locator("body").press("ControlOrMeta+k");
  const input = page.getByRole("combobox", { name: "Jump to a page" });
  await expect(input).toBeFocused();
  await input.fill("queue");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/queue$/);
  await expect(input).toBeHidden();
});

test("collapsed sidebar is remembered without a layout shift", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop-only control.");
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-sidebar", "collapsed");

  await page.reload();
  // Applied by the inline script before hydration, so the first paint is already collapsed.
  await expect(page.locator("html")).toHaveAttribute("data-sidebar", "collapsed");
  const width = await page
    .getByRole("complementary", { name: "Sidebar" })
    .evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBe(64);

  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-sidebar", "collapsed");
});

test("sign-in links never send a signed-in visitor off-site", async ({ page }) => {
  for (const next of [
    "/.//evil.example",
    "/..//evil.example",
    "/%2e//evil.example",
    "//evil.example",
  ]) {
    await page.goto(`/login?next=${next}`);
    await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:\d+\/dashboard$/);
  }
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
