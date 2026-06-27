# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project intent

`parser` is an app that underwrites SMBs from their business bank statements. The core pipeline is built: upload statements → extract structured metrics (deposits, average daily balance, **NSFs**, overdrafts, negative days) → score → lending decision.

## Underwriting pipeline

A plain async pipeline in `lib/underwriting/run.ts` (`runUnderwriting()`, `server-only`) does the whole thing and emits NDJSON `ProgressEvent`s via an `emit` callback. (An earlier version used the Vercel Workflow DevKit, but it was dropped — its Vercel queue transport bundles native/dynamic-`require` deps that Next 16 Turbopack can't load in the step route.)

1. **Extract** — one task per file (run with `Promise.all`): download from Supabase Storage → **LlamaExtract** (`client.extract.create` with the Zod schema in `lib/llama/bank-statement-schema.ts`, `extraction_target: "per_doc"`, `tier: "agentic"`, citations + confidence) → `deriveMetrics` (`lib/underwriting/derive.ts`, reconciles stated vs. computed) → persist a `statements` row.
2. **Aggregate + score** — `combineStatements` (`lib/underwriting/aggregate.ts`) then the **deterministic** `score()` scorecard (`lib/underwriting/scorecard.ts`) — the source of truth for the decision.
3. **AI second pass (advisory)** — `lib/ai/review.ts` `generateObject` via **Cloudflare AI Gateway → Workers AI** (`lib/ai/gateway.ts`, AI SDK openai-compatible provider pointed at the `workers-ai/v1` gateway URL; degrades to a no-op if unconfigured or the model call fails). Never overrides the rules. All env + model selection is centralized in `lib/config/` (`index.ts` reads env; `models.ts` is the Workers AI model registry).
4. **Human-in-the-loop** — REFER (or AI/rules disagreement) leaves the application in `status = REFER`; an underwriter finalizes it later via `POST /api/applications/[id]/decision`, which applies the decision + offer directly to the row. (Human-in-the-loop is Supabase state, not a suspended function.)
5. **Live progress** — the events are streamed straight back as the body of the `POST /api/applications` response (NDJSON); the client reads `res.body`.

Entry: `POST /api/applications` (auth, store files, then stream `runUnderwriting`). The pipeline writes to Supabase with the **service-role** admin client (`lib/supabase/admin.ts`, `SUPABASE_SECRET_KEY`) — always setting `user_id` explicitly. Schema + RLS + the private `statements` bucket live in `supabase/migrations/`. Resend is installed but not yet used.

## Commands

Package manager is **pnpm** (see `pnpm-workspace.yaml`; `sharp` and `unrs-resolver` are the only allowed build scripts).

- `pnpm dev` — dev server at localhost:3000
- `pnpm build` — production build
- `pnpm start` — serve the production build
- `pnpm lint` — ESLint (flat config in `eslint.config.mjs`, extends `next/core-web-vitals` + `next/typescript`)

There is no test runner configured.

## Architecture

**Next.js App Router, React 19, Tailwind v3, shadcn/ui.** Path alias `@/*` maps to the repo root (`@/lib/...`, `@/components/...`).

**Cache Components (PPR) is enabled** via `cacheComponents: true` in `next.config.ts`. This is Next.js's partial-prerendering mode — be deliberate about the `use cache` directive, `cacheLife`/`cacheTag`, and where dynamic data is read. Async request APIs (`cookies()`, `headers()`) force dynamic rendering.

**Supabase auth is the backbone and has three distinct client factories — pick by execution context:**
- `lib/supabase/client.ts` — browser/Client Components (`createBrowserClient`)
- `lib/supabase/server.ts` — Server Components, Route Handlers, Server Actions (`createServerClient` with `cookies()`). Create a *new* client per call; never hoist it to a module global (Fluid Compute reuses instances).
- `lib/supabase/proxy.ts` — request-time session refresh, used only by the proxy.

**`proxy.ts` at the repo root is the Next.js middleware** (this starter uses the newer `proxy` naming instead of `middleware`). It runs `updateSession` on every non-static request: refreshes the Supabase session and redirects unauthenticated users to `/auth/login` for any path outside `/`, `/login`, and `/auth/*`. Inside `updateSession`, do not insert code between `createServerClient` and `supabase.auth.getClaims()`, and always return the `supabaseResponse` object unmodified (or copy its cookies onto any replacement) — breaking either causes random session loss.

**Auth UI** lives under `app/auth/*` (login, sign-up, forgot/update password, `confirm/route.ts`) with matching form components in `components/`. Protected routes live under `app/protected/`.

## Environment

Uses Supabase's **new key naming**: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the publishable/anon key). `.env.example` documents the public pair; `.env.local` additionally holds `LLAMA_CLOUD_API_KEY`, `resend_api_key`, and a Supabase secret/service key. The proxy and UI degrade gracefully when env vars are absent via the `hasEnvVars` check in `lib/utils.ts`.
