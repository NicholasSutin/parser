# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project intent

`parser` is a Main Capital document-parsing app, scaffolded from the Next.js + Supabase starter. The parsing/email pieces are not built yet — `@llamaindex/llama-cloud` (LlamaParse) and Resend are installed and have API keys in `.env.local` (`LLAMA_CLOUD_API_KEY`, `resend_api_key`) but are not yet referenced in any code. Most of `app/`, `components/`, and `lib/` is still stock starter code (auth flows, tutorial, shadcn UI).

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
