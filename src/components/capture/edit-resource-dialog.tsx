"use client";

import { CircleAlert, X } from "lucide-react";
import * as React from "react";

import { ResourceThumbnail } from "@/components/resources/resource-thumbnail";
import { TYPE_META } from "@/components/resources/type-meta";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { linkLabel } from "@/lib/capture/display";
import {
  resourceEditSchema,
  TITLE_MAX_LENGTH,
  type EditResult,
  type ResourceEdit,
} from "@/lib/capture/edit";
import { CONTENT_TYPES, type ContentType, type ResourceCard } from "@/lib/capture/types";
import { cn } from "@/lib/utils";

type FieldName = "title" | "thumbnailUrl" | "contentType";

const fieldClasses = cn(
  "h-10 w-full min-w-0 rounded-md border border-input bg-card px-3 shadow-xs outline-none",
  "text-base text-foreground placeholder:text-subtle-foreground md:text-sm",
  "transition-[border-color,box-shadow] duration-150 ease-out hover:border-border-strong",
  "focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/15 focus-visible:outline-none",
  "aria-[invalid=true]:border-destructive/60 aria-[invalid=true]:focus-visible:ring-destructive/15",
);

/**
 * Manual edits for a card. Whatever is saved here is authoritative: the
 * enrichment worker never overwrites a field a person has edited.
 */
export function EditResourceDialog({
  card,
  open,
  onOpenChange,
  onSave,
}: {
  card: ResourceCard | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (id: string, edit: ResourceEdit) => Promise<EditResult>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[8vh] max-h-[84dvh] overflow-y-auto sm:top-[12vh]">
        {card ? (
          <EditForm key={card.id} card={card} onSave={onSave} onDone={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  card,
  onSave,
  onDone,
}: {
  card: ResourceCard;
  onSave: (id: string, edit: ResourceEdit) => Promise<EditResult>;
  onDone: () => void;
}) {
  const id = React.useId();
  const [title, setTitle] = React.useState(card.title ?? "");
  const [thumbnailUrl, setThumbnailUrl] = React.useState(card.thumbnailUrl ?? "");
  const [contentType, setContentType] = React.useState<ContentType>(card.contentType);
  const [errors, setErrors] = React.useState<Partial<Record<FieldName, string>>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const preview = resourceEditSchema.shape.thumbnailUrl.safeParse(thumbnailUrl);
  const previewSrc = preview.success ? (preview.data ?? null) : null;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const edit: ResourceEdit = {};
    if (title.trim() !== (card.title ?? "")) edit.title = title;
    if (thumbnailUrl.trim() !== (card.thumbnailUrl ?? "")) edit.thumbnailUrl = thumbnailUrl;
    if (contentType !== card.contentType) edit.contentType = contentType;
    if (Object.keys(edit).length === 0) {
      onDone();
      return;
    }

    const parsed = resourceEditSchema.safeParse(edit);
    if (!parsed.success) {
      const next: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as FieldName | undefined;
        if (field && !next[field]) next[field] = issue.message;
      }
      setErrors(next);
      return;
    }

    setErrors({});
    setFormError(null);
    setSaving(true);
    const result = await onSave(card.id, edit);
    setSaving(false);
    if (result.ok) onDone();
    else setFormError(result.error);
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={saving || undefined}>
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 pt-5 pb-4">
        <div className="min-w-0">
          <DialogTitle className="text-base font-semibold tracking-[-0.015em]">
            Edit details
          </DialogTitle>
          <DialogDescription className="mt-1 truncate text-sm text-muted-foreground">
            {linkLabel(card.url, 70)}
          </DialogDescription>
        </div>
        <DialogClose asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Close" className="-mt-1 -mr-2">
            <X className="size-4" strokeWidth={1.75} />
          </Button>
        </DialogClose>
      </div>

      <div className="flex flex-col gap-5 px-5 py-5">
        <FormField
          id={`${id}-title`}
          label="Title"
          hint="Leave it empty to show the link instead."
          error={errors.title}
        >
          {(control) => (
            <input
              {...control}
              name="title"
              value={title}
              maxLength={TITLE_MAX_LENGTH + 50}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={linkLabel(card.url, 60)}
              autoComplete="off"
              className={fieldClasses}
            />
          )}
        </FormField>

        <FormField
          id={`${id}-thumbnail`}
          label="Image link"
          hint="A public http or https image. Leave empty for a plain cover."
          error={errors.thumbnailUrl}
        >
          {(control) => (
            <div className="flex items-center gap-3">
              <ResourceThumbnail
                src={previewSrc}
                contentType={contentType}
                className="aspect-[1.91/1] w-20 shrink-0 rounded-md border border-border"
              />
              <input
                {...control}
                name="thumbnailUrl"
                type="url"
                inputMode="url"
                value={thumbnailUrl}
                onChange={(event) => setThumbnailUrl(event.target.value)}
                placeholder="https://…"
                autoComplete="off"
                spellCheck={false}
                className={fieldClasses}
              />
            </div>
          )}
        </FormField>

        <fieldset>
          <legend className="text-sm font-medium text-foreground">Type</legend>
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {CONTENT_TYPES.map((type) => {
              const meta = TYPE_META[type];
              const Icon = meta.icon;
              const checked = contentType === type;
              return (
                <label
                  key={type}
                  className={cn(
                    "relative flex h-9 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-sm select-none",
                    "transition-[background-color,border-color,color] duration-150 ease-out",
                    "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                    checked
                      ? "border-foreground/80 bg-accent font-medium text-foreground"
                      : "border-border text-muted-foreground hover:border-border-strong hover:text-foreground",
                  )}
                >
                  <input
                    type="radio"
                    name="contentType"
                    value={type}
                    checked={checked}
                    onChange={() => setContentType(type)}
                    className="sr-only"
                  />
                  <Icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{meta.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <p className="text-xs text-muted-foreground">
          Your edits stay put. Stash never overwrites them when it refreshes a preview.
        </p>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-border bg-muted/40 px-5 py-3 sm:flex-row sm:items-center sm:justify-end">
        {formError ? (
          <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive sm:mr-auto">
            <CircleAlert className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            {formError}
          </p>
        ) : null}
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

function FormField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: (control: {
    id: string;
    "aria-invalid": true | undefined;
    "aria-describedby": string;
  }) => React.ReactNode;
}) {
  const messageId = `${id}-message`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": messageId })}
      <p
        id={messageId}
        className={cn(
          "flex items-start gap-1.5 text-xs",
          error ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {error ? (
          <CircleAlert className="mt-px size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        ) : null}
        <span>{error ?? hint}</span>
      </p>
    </div>
  );
}
