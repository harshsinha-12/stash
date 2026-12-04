import { z } from "zod";

/**
 * Form rules shared by the browser (inline validation) and server actions
 * (authoritative). The database repeats the username and time zone rules.
 */

export const PASSWORD_MIN = 8;
/** bcrypt, used by Supabase Auth, ignores bytes past 72. */
export const PASSWORD_MAX = 72;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;

/** Mirrors the `profiles_username_format` check constraint. */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,29}$/;

export const emailSchema = z
  .string()
  .trim()
  .min(1, { error: "Enter your email address." })
  .max(254, { error: "That email address is too long." })
  .pipe(z.email({ error: "Enter a valid email address, like you@example.com." }));

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, { error: `Use at least ${PASSWORD_MIN} characters.` })
  .max(PASSWORD_MAX, { error: `Use ${PASSWORD_MAX} characters or fewer.` });

export const currentPasswordSchema = z.string().min(1, { error: "Enter your password." });

/** What the username input shows while typing: lowercase, no spaces. */
export function normalizeUsername(value: string): string {
  return value.toLowerCase().replace(/\s+/g, "");
}

/** The first problem with a username, or null when its format is fine. */
export function usernameIssue(value: string): string | null {
  if (value.length === 0) return "Choose a username.";
  if (/[^a-z0-9_-]/.test(value)) return "Use lowercase letters, numbers, hyphens and underscores.";
  if (!/^[a-z0-9]/.test(value)) return "Start with a letter or a number.";
  if (value.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`;
  if (value.length > USERNAME_MAX) return `Use ${USERNAME_MAX} characters or fewer.`;
  return USERNAME_PATTERN.test(value) ? null : "That username isn't valid.";
}

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .superRefine((value, ctx) => {
    const issue = usernameIssue(value);
    if (issue) ctx.addIssue({ code: "custom", message: issue });
  });

export function isValidTimeZone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const timeZoneSchema = z
  .string()
  .trim()
  .refine(isValidTimeZone, { error: "Choose a time zone from the list." });

/**
 * A username suggestion from an email address or provider handle, or "" when
 * nothing usable remains.
 */
export function suggestUsername(source: string | null | undefined): string {
  if (!source) return "";
  const local = source.split("@")[0] ?? "";
  const cleaned = local
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .replace(/^[-_]+/, "")
    .slice(0, USERNAME_MAX);
  return USERNAME_PATTERN.test(cleaned) ? cleaned : "";
}

/** Field errors keyed by input name, for `aria-invalid` and inline messages. */
export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    errors[key] ??= issue.message;
  }
  return errors;
}
