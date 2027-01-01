# stash.

**Stay curious. Share what you find.**

A playful personal internet library for articles, courses, research papers, repositories, videos, social posts and everything worth revisiting. Save in seconds, rediscover forgotten resources, track learning and publish curated shelves.

![Dashboard concept](docs/assets/dashboard.svg)

## Project status

Stage 1b: Supabase schema with row level security, email and OAuth sign-in, onboarding and route protection. Metadata extraction, reminders, public publishing and AI are planned, not connected. Library screens still show illustrative local state.

| Document | Contents |
| --- | --- |
| [Product plan](docs/PRODUCT_PLAN.md) | Complete product scope, public sharing, AI roadmap |
| [Roadmap](docs/ROADMAP.md) | Stage-wise delivery plan, exit criteria and environment variables |
| [Agent context](evals/agent-context/README.md) | Context audit, project skill and blinded benchmark |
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

Open http://localhost:3000. The app builds and starts without any backend credentials; private routes then redirect to a sign-in screen that explains what to configure.

### Sign-in with local Supabase

Auth runs against a local Supabase stack (Docker required):

```sh
npx supabase start -x studio,edge-runtime,logflare,vector,imgproxy   # slim stack; npm run db:start starts everything
npx supabase status -o env   # API_URL and PUBLISHABLE_KEY go into .env.local
```

Put `NEXT_PUBLIC_SUPABASE_URL` (the API URL) and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the publishable key) in `.env.local` (see `.env.example`), then `npm run dev`. Confirmation, magic-link and reset emails land in Mailpit at http://127.0.0.1:54324. Stop the stack with `npm run db:stop`.

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run db:test` (pgTAP) and `npm run test:e2e` (auth flows against local Supabase; run `npm run test:e2e:install` once to download the browser). `E2E_NO_BACKEND=1 npm run test:e2e` runs the no-credentials suite instead.

`prototype/` is the legacy UI concept, kept for reference only. Do not enter sensitive links into a demo on a shared device.
