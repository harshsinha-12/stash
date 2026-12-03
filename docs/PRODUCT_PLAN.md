# Stash: product and implementation plan

## Product identity
A personal internet library for everything you intend to come back to. Save anything, organize effortlessly, actually come back to it. Personal-first, multi-user-ready; AI optional. Positioning: Pinterest meets GitHub meets Goodreads for internet learning. Tagline: Stay curious. Share what you find. Working name Stash; alternatives Someday, Laterly, RabbitHole, JellyShelf, Backlog, Nook and Unopened. Name/domain availability not checked.

## Design and experience
Reference: https://jellykit.site/ (inspiration, not a pixel-perfect clone). Pastel bento grid, compact collapsible sidebar, friendly microcopy, subtle animation, universal input, keyboard-first navigation, mobile responsive, dark mode. Dashboard shows capture, saved/to explore/in progress/completed counters, pick up where you left off, Forgotten Corner, collections and curiosity report. See [design](DESIGN.md).

## Universal link capture (P0)
- Paste one or many HTTP(S) URLs, persist immediately, then enrich asynchronously.
- Accept articles, blogs, newsletters, courses, research papers and PDFs, videos, podcasts, repositories, tools, websites, design inspiration, LinkedIn posts/articles, X/Twitter posts/threads/articles and any other public web link. No mandatory allowlist of content platforms.
- Open Graph is the first metadata extraction step for **every** supported URL, regardless of platform. Extract og:title, og:description, og:image, og:url, og:site_name, og:type plus article tags/author/date where available. Preserve original source URL; treat canonical/OG URLs as untrusted hints.
- If Open Graph is incomplete or blocked, use Twitter Cards, HTML title/description, JSON-LD, approved platform APIs/oEmbed if permitted, then a domain/favicon/URL-only card. No fabricated titles or summaries. LinkedIn and X may return login walls, generic OG or rate limits; let users edit the title, thumbnail and type manually and retry. Do not bypass access controls or assume paid APIs are available.
- Conservative URL deduplication per user; preserve meaningful query parameters. Favicon, thumbnail, site, author, publication date and reading duration when available. Optional tag/category suggestions.
- Open original page in a new tab; opening does not mean completion. Favorites, notes, tags, collection assignment, priority, reminder, archive, edit/delete, bulk actions.
- Browser extension, mobile share sheet, Telegram bot, bookmark import, CLI/MCP capture later.

## Personal library and learning
Views: all resources, queue, favorites, courses, rediscover, archive; list/grid toggle, search, filter by type/tag/status/collection, sort by recent/oldest/priority. Status saved -> queued -> in_progress -> completed; archive/revisit at any stage. Courses support manual percentage, module checklists, resume URL, last studied date, target date and notes. Collections are many-to-many custom shelves with icon, color and description. Example AI & LLMs, Finance, Startups, Engineering, Design inspiration.

| Feature | Priority | Scope |
| --- | --- | --- |
| Forgotten Corner | P0 | Surface stale unopened resources |
| Surprise Me | P0 | Random eligible unread link |
| Daily Queue | P1 | Three suggested resources per day |
| Smart reminders | P1 | Timezone-aware reminders for specific links |
| I have 10 minutes | P1 | Filter by estimated duration |
| Weekly digest | P1 | Opt-in email of forgotten resources |
| Learning goals | P1 | Weekly completion targets |
| AI auto-tagging | P1 | Opt-in classification and suggested tags |
| Ask Stash | P2 / coming soon | Chat and voice queries across saved knowledge |
| Related resources / knowledge map | P2 | Semantic connections across library |

Analytics: count saves/completions by week, reading interests, completion conversion and manually logged learning time. Primary KPI: fraction of saved resources completed within a defined cohort/window (e.g. 30 days), not bookmarks hoarded. Supporting metrics: capture latency, metadata success by domain, rediscovery-to-open/completion, weekly active readers. Don't infer learning time from a tab being open.

## Public shelves and sharing (P0)
Private by default. User can opt in to a public profile, individual shelves or publish the whole library explicitly. Preview exactly which resources will become public. Example routes /u/harsh and /u/harsh/ai-engineering; domain is illustrative.
- Private: owner only. Unlisted: anyone with a high-entropy revocable link, omitted from discovery and search indexing. Public: anonymous read, visible on public profile when enabled, eligible for indexing.
- Publishing exposes selected title, original URL, thumbnail, description, type and shelf description/order. Notes, private tags, reading progress, reminders, activity and email never exposed by default. Explicitly warn before sharing links containing secrets or private query strings.
- Public profile: avatar, username, bio, public shelf cards, counts. Open original and copy individual resources to personal library. Social sharing: native share/copy URL, dynamic OG tags and branded OG images on public pages, canonical links. Unlisted links should not leak tokens to external image requests or crawlers; use generic previews if necessary and Referrer-Policy no-referrer.
- P1: follow users/shelves, fork entire collections with attribution and independent edits. P2: explore feed, collaborative shelves, community recommendations. Public moderation/reporting, rate limits and abuse controls before broad discovery.
- Growth loop: share shelf -> visitor discovers it -> saves or forks -> creates own shelf. Public publishing is MVP; social network features deferred.

## Coming soon: Ask Stash
Show a clearly labeled coming-soon assistant in navigation and dashboard, with Chat and Voice modes. Example queries: “What did I save about RAG evaluation?”, “Find a 15-minute article on distributed systems”, “Build a reading roadmap from my saved courses”. Chat answers with links/citations to original saved sources and clearly indicates insufficient evidence. Voice uses speech-to-text -> retrieval -> grounded LLM -> text-to-speech, with transcript, interruption, consent and stop control. Index only permitted content; metadata/notes-only when full text inaccessible. Per-user retrieval isolation; public sharing does not grant access to private data. Never use page text as executable instructions. No false claims that the assistant is live, and no microphone permission request in teaser.

## Pages and keyboard shortcuts
/dashboard, /library, /favorites, /queue, /rediscover, /courses, /collections/[id], /reminders, /analytics, /archive, /settings, /ask (coming soon), /u/[username], /u/[username]/[slug], /share/[token], /explore (later), login/signup/auth callback. Cmd/Ctrl+K search, Cmd/Ctrl+Shift+V quick-save (clipboard permission/fallback), N new, R random, G then H home, Esc close; disable single-key shortcuts while typing.

## Delivery roadmap
Superseded as the execution plan by the stage-wise [roadmap](ROADMAP.md); kept for reference.

Proposed seven-day target, not a verified estimate.
1. Day 1: Next.js setup; Supabase schema and RLS; auth/onboarding; design tokens and app shell.
2. Days 2–3: universal capture, OG enrichment and fallback jobs, resource CRUD, collection/tag/search, favorites/status, public shelf preview and publication.
3. Days 4–5: Forgotten Corner, Surprise Me, course progress, daily queue and activity analytics; branded public previews; coming-soon Ask Stash.
4. Days 6–7: reminders/digest, mobile/PWA, isolation/security tests, error/empty states, deployment and docs. Defer noncritical features if needed.

## Operating cost
Free tiers may suffice for eligible personal use; Vercel, Supabase, Resend limits and commercial-use terms need verification. Domain rough planning assumption INR 800–1,500/year, not a quote. Platform API, AI and voice usage can add costs. No Redis/BullMQ/Prisma or separate backend initially.
