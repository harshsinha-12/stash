import { z } from "zod";

const MAX_URL_LENGTH = 2048;

/**
 * A single link a person can save: public HTTP(S) only, no embedded
 * credentials. Full normalisation and SSRF checks happen server-side in a
 * later stage; this is the client-side first pass for friendly feedback.
 */
export const saveableUrlSchema = z
  .string()
  .trim()
  .min(1, "Paste a link to save it.")
  .max(MAX_URL_LENGTH, "That link is too long.")
  .transform((value, ctx) => {
    const candidate = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
    let url: URL;
    try {
      url = new URL(candidate);
    } catch {
      ctx.addIssue({ code: "custom", message: "That doesn't look like a link." });
      return z.NEVER;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      ctx.addIssue({ code: "custom", message: "Only http and https links can be saved." });
      return z.NEVER;
    }
    if (url.username || url.password) {
      ctx.addIssue({ code: "custom", message: "Remove the username or password from the link." });
      return z.NEVER;
    }
    if (!url.hostname.includes(".")) {
      ctx.addIssue({ code: "custom", message: "That doesn't look like a link." });
      return z.NEVER;
    }
    return url;
  });

export type SaveableUrlResult = { ok: true; url: URL } | { ok: false; error: string };

export function parseSaveableUrl(input: string): SaveableUrlResult {
  const result = saveableUrlSchema.safeParse(input);
  if (result.success) return { ok: true, url: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? "That doesn't look like a link." };
}
