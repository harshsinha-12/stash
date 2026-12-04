/**
 * Recognizes sign-in walls, bot checks and generic app shells, so we store a
 * blank field instead of "Sign in to LinkedIn" as a title. We never try to get
 * past these pages; the person can type a title or retry later.
 */

const LOGIN_PATHS =
  /\/(login|log-in|signin|sign-in|signup|sign-up|authwall|auth|sso|session\/new|uas\/login|checkpoint|i\/flow\/login|accounts\/login|account\/login|consent)(\/|$|\?)/i;

const LOGIN_HOSTS = [
  "accounts.google.com",
  "login.microsoftonline.com",
  "login.live.com",
  "auth0.com",
  "okta.com",
  "consent.google.com",
  "consent.youtube.com",
];

/** Sign-in style titles; only trusted when the title is short (a real article may mention logins). */
const SIGN_IN_TITLES: readonly RegExp[] = [
  /^(sign ?in|log ?in|login|sign ?up)\b/i,
  /\b(sign ?in|log ?in|login) (to|\||-|–|—|•)/i,
];

const WALL_TITLES: readonly RegExp[] = [
  /^linkedin login/i,
  /^sign up \| linkedin$/i,
  /^log in to (x|twitter)\b/i,
  /^x\. it[’']s what[’']s happening/i,
  /^(x|twitter|instagram|facebook|threads|tiktok|reddit)$/i,
  /^log into facebook/i,
  /^just a moment\.{0,3}$/i,
  /^attention required!? \| cloudflare/i,
  /^(access denied|forbidden|403 forbidden|401 unauthorized|unauthorized)$/i,
  /^(are you a robot\??|robot check|security check|verify you are (a )?human|human verification|captcha)$/i,
  /^(please enable javascript|javascript is (disabled|required)|you need to enable javascript)/i,
  /^(loading|loading\.\.\.|loading…|untitled|untitled document|react app|vite app|vite \+ react( \+ ts)?|document)$/i,
];

const WALL_DESCRIPTIONS: readonly RegExp[] = [
  /\b(500|750) million\+? members\b/i,
  /\b1 billion members\b.*\bmanage your professional identity/i,
  /^from breaking news and entertainment to sports and politics/i,
  /^log in to (twitter|x) to see/i,
  /^create an account or log in to instagram/i,
  /^log into facebook to start sharing/i,
  /\bsign in to (continue|view|see)\b/i,
  /\byou need to (sign|log) in\b/i,
  /\bplease enable (javascript|cookies)\b/i,
];

/** Platform names that appear as the whole title on generic, non-content pages. */
const PLATFORM_TITLES =
  /^(linkedin|x|twitter|instagram|facebook|threads|tiktok|medium|reddit|quora|pinterest)$/i;

export const BLOCKING_STATUSES: ReadonlySet<number> = new Set([401, 403, 407, 451, 999]);

export type WallSignals = {
  requestedUrl: URL;
  finalUrl: URL;
  status: number;
  title: string | null;
  description: string | null;
  hasPasswordField: boolean;
  wordCount: number;
};

export function isLoginWall(signals: WallSignals): boolean {
  const { requestedUrl, finalUrl, status, title, description } = signals;
  const host = finalUrl.hostname.toLowerCase();

  // Unauthorized, forbidden, proxy auth, legal block, and LinkedIn's bot response never carry the
  // requested content, whatever the page says.
  if (BLOCKING_STATUSES.has(status)) return true;
  if (LOGIN_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return true;

  const redirectedToLogin =
    LOGIN_PATHS.test(finalUrl.pathname) && !LOGIN_PATHS.test(requestedUrl.pathname);
  if (redirectedToLogin) return true;

  const trimmedTitle = title?.trim() ?? "";
  if (trimmedTitle && WALL_TITLES.some((pattern) => pattern.test(trimmedTitle))) return true;
  if (
    trimmedTitle.split(/\s+/).length <= 7 &&
    SIGN_IN_TITLES.some((pattern) => pattern.test(trimmedTitle))
  ) {
    return true;
  }
  if (description && WALL_DESCRIPTIONS.some((pattern) => pattern.test(description.trim()))) {
    return true;
  }

  // A deep link whose only title is the platform's own name is a generic shell.
  const deep = requestedUrl.pathname.split("/").filter(Boolean).length > 0;
  if (deep && title && PLATFORM_TITLES.test(title.trim())) return true;

  // A short page that is mostly a password form.
  return signals.hasPasswordField && signals.wordCount < 150;
}
