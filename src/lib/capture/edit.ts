import { z } from "zod";

import { CONTENT_TYPES, type ResourceCard } from "./types";
import { parseLink } from "./url";

/**
 * Fields a person can edit on a card. Shared by the edit dialog (instant
 * feedback) and the server (the real check). Missing keys are left
 * unchanged; an empty string clears the field.
 */

export const TITLE_MAX_LENGTH = 500;

const optionalText = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(max, `Keep it under ${max} characters.`))
    .transform((value) => (value === "" ? null : value));

export const resourceEditSchema = z
  .object({
    title: optionalText(TITLE_MAX_LENGTH).optional(),
    thumbnailUrl: z
      .string()
      .trim()
      .transform((value, ctx) => {
        if (value === "") return null;
        const parsed = parseLink(value);
        if (!parsed.ok || !/^https?:\/\//i.test(value)) {
          ctx.addIssue({ code: "custom", message: "Use a public http or https image link." });
          return z.NEVER;
        }
        return parsed.link.url;
      })
      .optional(),
    contentType: z.enum(CONTENT_TYPES).optional(),
  })
  .strict();

export type ResourceEdit = z.input<typeof resourceEditSchema>;

export type EditResult = { ok: true; card: ResourceCard } | { ok: false; error: string };

export type RetryResult = { ok: true; jobId: string | null } | { ok: false; error: string };
