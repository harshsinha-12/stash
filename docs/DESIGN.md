# Design system and components

Jellykit-inspired playful utility: rounded cards, bento layout, minimal borders, warm copy, clean navigation. Original Stash concepts, not a screenshot clone.

| Token | Value |
| --- | --- |
| Canvas | #F9F8F4 |
| Ink | #252035 |
| Lilac | #D9CAFF |
| Mint | #D9F4DE |
| Peach | #FFE7CB |
| Sky | #D9ECFF |

Typography direction: Space Grotesk headings, DM Sans body, system fallbacks. 8/12/16/24 px rhythm, 12–24 px radius, accessible contrast and focus states. Lucide icons in production, CSS/Motion microinteractions with reduced-motion support. Dark mode uses charcoal and muted pastels.

## Dashboard and component inventory

![Dashboard](assets/dashboard.svg)

- AppShell / Sidebar / CommandPalette: core routes and shortcuts.
- CaptureBar / ResourceCard / TypeBadge: URL input, title, description, thumbnail, domain, type, open and status controls.
- StatTiles / CollectionGrid / CourseProgress: progress and shelves.
- ForgottenCorner / SurpriseMe / CuriosityReport: rediscovery, reading analytics.
- ShareDialog / PublicProfile / PublicShelf / ExploreFeed: visibility controls, sharing and community previews.
- AskStashTeaser: disabled chat/voice modes and illustrative prompts.

![Public shelves](assets/public-shelves.svg)

Public sharing: private, unlisted, public, with explicit preview; shareable page should be clean and useful without account. Never expose private progress or notes.

![Ask Stash](assets/ask-stash.svg)

AI teaser is deliberately nonfunctional. Use “Coming soon” on both modes. No fake live answer or microphone permission.

The Next.js prototype implements representative components with mock data and local interactions; production routing, backend and exact keyboard shortcut mapping remain future work.
