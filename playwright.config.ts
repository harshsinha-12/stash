import { defineConfig, devices, type Project } from "@playwright/test";

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${PORT}`;

/**
 * Two suites against the production build:
 *
 * - Default: auth and app-shell tests against local Supabase (`npm run
 *   db:start`), with sign-up emails read from Mailpit. The app must be built
 *   with NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY.
 * - `E2E_NO_BACKEND=1`: the app built without any secrets still serves
 *   locked-down private routes and explains the missing configuration.
 *
 * CI builds first, then runs `next start`; locally the web server builds too.
 */
const desktop = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };
const mobile = { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } };

const projects: Project[] = process.env.E2E_NO_BACKEND
  ? [{ name: "no-backend", testMatch: /no-backend\.spec\.ts/, use: desktop }]
  : [
      { name: "setup", testMatch: /auth\.setup\.ts/, use: desktop },
      {
        name: "desktop",
        testMatch: /(auth|smoke)\.spec\.ts/,
        dependencies: ["setup"],
        use: desktop,
      },
      {
        name: "mobile",
        testMatch: /(auth|smoke)\.spec\.ts/,
        dependencies: ["setup"],
        use: mobile,
      },
    ];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects,
  webServer: {
    command: process.env.CI
      ? `npm run start -- --hostname 127.0.0.1 --port ${PORT}`
      : `npm run build && npm run start -- --hostname 127.0.0.1 --port ${PORT}`,
    url: `${baseURL}/login`,
    // Production builds with Supabase pin auth links to NEXT_PUBLIC_SITE_URL.
    env: { NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || baseURL },
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
