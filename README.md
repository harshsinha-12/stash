# stash.

**Stay curious. Share what you find.**

A playful personal internet library for articles, courses, research papers, repositories, videos, social posts and everything worth revisiting. Save in seconds, rediscover forgotten resources, track learning and publish curated shelves.

![Dashboard concept](docs/assets/dashboard.svg)

## Project status

Product plan and interactive UI prototype. Supabase, metadata extraction, reminders, public publishing and AI are planned, not connected. The prototype uses illustrative local state.

| Document | Contents |
| --- | --- |
| [Product plan](docs/PRODUCT_PLAN.md) | Complete product scope, public sharing, AI roadmap |
| [Roadmap](docs/ROADMAP.md) | Stage-wise delivery plan, exit criteria and environment variables |
| [Architecture](docs/ARCHITECTURE.md) | Stack, data model, security, enrichment and tests |
| [Design system](docs/DESIGN.md) | Jellykit-inspired design and component inventory |
| [Prototype](prototype/README.md) | Run the UI concept locally |

![Public shelves](docs/assets/public-shelves.svg)

![Coming soon: Ask Stash](docs/assets/ask-stash.svg)

## Preview locally

The production app lives at the repository root (Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui). Use Node.js 22 (`nvm use` reads `.nvmrc`).

```sh
npm install
npm run dev
```

Open http://localhost:3000. No backend credentials are required: every variable in `.env.example` is optional at this stage. Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e` (run `npm run test:e2e:install` once to download the browser).

`prototype/` is the legacy UI concept, kept for reference only. Do not enter sensitive links into a demo on a shared device.
