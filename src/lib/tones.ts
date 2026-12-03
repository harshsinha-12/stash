/** Pastel accent tones from docs/DESIGN.md, as literal class names for Tailwind. */
export type Tone = "lilac" | "mint" | "peach" | "sky";

export const TONE_CLASSES: Record<Tone, { soft: string; ink: string; chip: string }> = {
  lilac: {
    soft: "bg-lilac-soft",
    ink: "text-lilac-ink",
    chip: "bg-lilac/70 text-lilac-ink dark:bg-lilac/15",
  },
  mint: {
    soft: "bg-mint-soft",
    ink: "text-mint-ink",
    chip: "bg-mint text-mint-ink dark:bg-mint/15",
  },
  peach: {
    soft: "bg-peach-soft",
    ink: "text-peach-ink",
    chip: "bg-peach text-peach-ink dark:bg-peach/15",
  },
  sky: { soft: "bg-sky-soft", ink: "text-sky-ink", chip: "bg-sky text-sky-ink dark:bg-sky/15" },
};
