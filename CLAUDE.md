# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Chinese Flashcards (Vocab Sprint) is a full-stack Chinese language learning application built as a Bun monorepo with these apps:

- **apps/www** - Next.js 16 web application with interactive learning challenges
- **apps/ui** - Package `vocab-ui`: the shared component system (Button, Checkbox, Kbd, TextField, Skeleton, HskBadge, HskFilter, HSK colours, `cn`) and its Storybook. Components there must not depend on Next.js; Next-specific ones (Breadcrumb, MotionLink) stay in `apps/www/src/components`. Apps import `vocab-ui/theme.css` after Tailwind to get the `hocus`/`pressed` variants, `grid-stack`, and the classes the components use. See its README.
- **apps/db** - Prisma database layer with SQLite (shared across apps)
- **apps/reference** - Package `vocab-reference`: reference data (definitions, frequency, HSK level) consolidated from multiple sources. Look words up with `bun run lookup <simplified>`. See its README for adding sources.
- **apps/video-mining** - Package `vocab-video-mining`: tools that turn a subtitled video into reviewable phrases (cues, OCR of burned-in Chinese, audio clips, card frames) plus a local review app (`bun run review <folder>`). Each video's data lives in that video's own folder (`project.json`, `review.db`), never in the repo. `bun run mine import <folder>` copies approved phrases into `apps/db/local.db` and their media to R2; it never creates `Words` and stops if an approved phrase uses a word the study app lacks. New words (names especially) are added from the review app's "Missing from study app" panel, which creates the `Words` row and its TTS audio. Its README documents the pipeline and the `review.db` format.
## Development Commands

### Package Manager
This project uses **Bun 1.4.4** exclusively. Do not use npm or yarn.

### Root Commands
```bash
bun install          # Install all dependencies
bun format:fix       # Format code with Biome
bun check:fix        # Lint and fix all issues
```

### www App (from apps/www)
```bash
bun run dev          # Start Next.js dev server
bun run build        # Production build
bun run tscheck      # TypeScript check without emit
```

### ui Package (from apps/ui)
```bash
bun run storybook        # Start Storybook on port 6006
bun run build-storybook  # Static Storybook build (storybook-static/, ignored)
bun run tscheck          # TypeScript check without emit
```

### video-mining Package (from apps/video-mining)
```bash
bun run mine <step> <folder>   # Pipeline steps (init, cues, ocr, …, import); see its README
bun run review <folder>        # Review app on port 4300
bun run build:vision           # Rebuild the Swift helper (also happens automatically)
bun run tscheck                # TypeScript check without emit
```
`mine` and `review` load credentials from `apps/www/.env.local` (R2 keys, Google TTS).

### db App (from apps/db)
```bash
bun run dev          # Open Prisma Studio GUI
bun run generate     # Generate Prisma client after schema changes
bun run pull         # Pull schema and regenerate client
```

### Turbo Commands (from root)
```bash
turbo run build      # Build all apps (respects dependencies)
turbo run dev        # Run all dev servers
turbo run tscheck    # Type check all apps
```

## Architecture

### Database Schema
SQLite database at `apps/db/local.db` with these core models:
- **Course** → **Lesson** → **Drill** (hierarchical content structure)
- **Words** (Chinese characters, pinyin, meaning, HSK level 1-7)
- **Phrases** → **PhraseWords** (word combinations with ordering)

Drills contain both Words and Phrases for practice sessions.

Media lives on R2. `Words.audioKey`, `Phrases.audioKey` and `Phrases.imageKey` hold R2 object keys. Null means the default path from the ID (`words/<id>.mp3`, `phrases/<id>.mp3`, `phrases/<id>.webp`). Build URLs with the helpers in `apps/www/src/utils/idToAudioSource.ts`.

`Words.pinyin` is written the way it's typed on a pinyin keyboard, not as dictionary pinyin. Syllables are joined with no spaces, even in names (小黑 → `Xiǎohēi`). Erhua words spell out the 儿 syllable (哪儿 → `nǎér`, 那儿 → `nàēr`). These are intentional, so don't "correct" them.

### www App Structure
- **App Router** at `src/app/` with routes: `/courses`, `/dictionary`, `/user`, `/admin`
- **Challenge components** at `src/components/challenges/` - multiple interactive challenge types (audio, image, typing, pinyin, sentence building, etc.)
- **State management** via Zustand in `src/utils/playerState.ts` - handles user progress with localStorage persistence
- **API routes** use Hono framework in `/admin/api/[[...route]]/route.dev.ts`

### Cache Components
`cacheComponents` and `partialPrefetching` are on in `next.config.ts`.
- Pages and layouts are synchronous shells with no top-level `await`. `"use cache"` + `cacheLife` go on the data functions. Params and data promises are passed into `<Suspense>`-wrapped children.
- The custom `Link` in `NextNavigationUtils.tsx` must not default `prefetch={false}`. That disables partial prefetching and makes every navigation blocking.
- Under Cache Components, `generateStaticParams` must return at least one param. `dictionary/[wordId]` returns only the top-frequency word on purpose.
- Admin `page.dev.tsx` files export `instant = false` on purpose, so dev tools read fresh data.
- `next dev` maintains an agent-rules block in `apps/www/AGENTS.md`/`CLAUDE.md`. Commit it; don't strip it from diffs.

### Dev-Only Files
Files with `.dev.ts` or `.dev.tsx` extensions are only included in development builds (configured in next.config.ts).

### Workspace Imports
Import the Prisma client from the db package:
```typescript
import { prisma } from "vocab-db/prisma";
```

Import shared components from the ui package, one entry point per component:
```typescript
import { Button } from "vocab-ui/Button";
import { Kbd } from "vocab-ui/Kbd";
```

## Code Style

- **Biome** for formatting (2 spaces, 110 line width) and linting
- Use `cn()` from `vocab-ui/cn` for Tailwind class merging
- React Server Components by default; use `"use client"` directive only when needed
- Zod for validation in API routes with `@hono/zod-validator`
- Never import from one route folder in `src/app/**` into another route or into `src/components`. A component used by one page lives next to it. Once a second place needs it, move it to `src/components` (Next-specific) or `vocab-ui` (no Next dependency) and update the importers.
- Use `Link` from `@/utils/NextNavigationUtils` instead of `next/link` directly - it integrates with the app's loading state to show a progress bar during navigation
