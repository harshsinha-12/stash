import { test as setup } from "@playwright/test";

import { AUTH_STATE, signUpAndOnboard, testIdentity } from "./support/auth";

/**
 * One signed-up, onboarded account for the app-shell smoke tests, created
 * through the real flow (sign-up form, Mailpit confirmation, onboarding).
 */
setup("create an onboarded account", async ({ page, request }) => {
  await signUpAndOnboard(page, request, testIdentity("smoke"));
  await page.context().storageState({ path: AUTH_STATE });
});
