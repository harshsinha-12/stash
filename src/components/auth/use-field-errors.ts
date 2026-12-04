"use client";

import * as React from "react";
import type { z } from "zod";

import type { FieldErrors } from "@/lib/auth/validation";

type ServerState = { status: string; fieldErrors?: FieldErrors };

/**
 * Inline validation that agrees with the server: a field is checked when it
 * loses focus, re-checked while the user fixes it, and everything is checked
 * on submit (invalid submits never reach the server). Errors returned by the
 * Server Action replace the local ones whenever a new result arrives.
 */
export function useFieldErrors<F extends string>(
  state: ServerState,
  schemas: Record<F, z.ZodType>,
) {
  const [errors, setErrors] = React.useState<Partial<Record<F, string>>>({});
  const [seenState, setSeenState] = React.useState(state);

  if (state !== seenState) {
    setSeenState(state);
    setErrors((state.status === "error" ? (state.fieldErrors ?? {}) : {}) as typeof errors);
  }

  const check = React.useCallback(
    (field: F, value: string): string | undefined => {
      const result = schemas[field].safeParse(value);
      return result.success ? undefined : result.error.issues[0]?.message;
    },
    [schemas],
  );

  /** onBlur: validate anything the user has typed into. */
  const onBlurField = (field: F, value: string) => {
    if (value) setErrors((prev) => ({ ...prev, [field]: check(field, value) }));
  };

  /** onChange: once a field shows an error, keep it live until it's fixed. */
  const onChangeField = (field: F, value: string) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: check(field, value) }));
  };

  /**
   * onSubmit: block the submit and focus the first invalid field. Returns
   * true when every field is valid.
   */
  const validateAll = (values: Record<F, string>, idFor: (field: F) => string): boolean => {
    const next: Partial<Record<F, string>> = {};
    let first: F | null = null;
    for (const field of Object.keys(schemas) as F[]) {
      const message = check(field, values[field]);
      if (message) {
        next[field] = message;
        first ??= field;
      }
    }
    setErrors(next);
    if (first) document.getElementById(idFor(first))?.focus();
    return first === null;
  };

  return { errors, onBlurField, onChangeField, validateAll };
}
