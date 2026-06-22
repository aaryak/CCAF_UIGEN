# Agent1.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run setup          # First-time setup: install deps, generate Prisma client, run migrations
npm run dev            # Start dev server (Turbopack) at http://localhost:3000
npm run build          # Production build
npm run lint           # ESLint
npm test               # Run all tests (Vitest + jsdom)
npm run db:reset       # Reset and re-migrate the SQLite database

# Run a single test file
npx vitest run src/lib/transform/__tests__/jsx-transformer.test.ts
```

`NODE_OPTIONS='--require ./node-compat.cjs'` is prepended to all Next.js commands automatically via the package.json scripts — do not remove it.

## Environment

Copy `.env.example` or create `.env` with:
- `ANTHROPIC_API_KEY` — optional; without it the app uses a `MockLanguageModel` that returns static stub code instead of calling Claude.
- `JWT_SECRET` — optional; defaults to `"development-secret-key"` for local dev.

Database is SQLite at `prisma/dev.db`. Prisma client is generated to `src/generated/prisma` (not `node_modules`).

## Architecture

### Request flow

`src/app/page.tsx` (Server Component) checks authentication and redirects authenticated users to their most recent project at `/{projectId}`. Anonymous users land on the root and get the same `<MainContent>` without a project ID.

`src/app/[projectId]/page.tsx` loads project data server-side and passes it into `<MainContent>`.

`MainContent` (`src/app/main-content.tsx`) is the root client component. It wraps the whole UI in two React contexts — `FileSystemProvider` and `ChatProvider` — then renders a resizable two-panel layout:
- **Left**: `ChatInterface` (chat input + message list)
- **Right**: tabs switching between `PreviewFrame` and a Code view (`FileTree` + `CodeEditor` via Monaco)

### Virtual file system

`VirtualFileSystem` (`src/lib/file-system.ts`) is an in-memory tree — nothing is written to disk. Files live only in JavaScript `Map` objects for the lifetime of the browser session.

`FileSystemContext` (`src/lib/contexts/file-system-context.tsx`) wraps `VirtualFileSystem` in React state, exposing CRUD helpers and a `refreshTrigger` counter that components subscribe to. It also implements `handleToolCall`, which interprets two AI tool schemas and applies them to the FS:
- `str_replace_editor` — create / str_replace / insert commands
- `file_manager` — rename / delete commands

The VFS serializes via `.serialize()` → `Record<string, FileNode>` and restores via `.deserializeFromNodes()`. This JSON is sent in each chat request body (`files`) and saved to the DB on `onFinish`.

### Live preview

`PreviewFrame` (`src/components/preview/PreviewFrame.tsx`) rebuilds the preview on every `refreshTrigger` change:

1. Calls `createImportMap` (`src/lib/transform/jsx-transformer.ts`), which uses **Babel standalone** to transform all `.jsx`/`.tsx` files in the virtual FS to plain JS and wraps each as a **Blob URL**.
2. Third-party imports not found locally are resolved through `https://esm.sh/`.
3. `createPreviewHTML` produces a full HTML document with an `<script type="importmap">` and a `<script type="module">` that mounts the React tree into `#root`. The iframe runs with `sandbox="allow-scripts allow-same-origin allow-forms"`.
4. The entry point is always `/App.jsx` (falls back to `/App.tsx`, `/index.jsx`, etc.).
5. Babel transform errors are collected per-file and displayed inside the iframe as a styled error panel instead of crashing the whole preview.

### AI generation

`ChatProvider` (`src/lib/contexts/chat-context.tsx`) uses the Vercel AI SDK `useChat` hook (`@ai-sdk/react`), pointing at `/api/chat`. The system prompt (`src/lib/prompts/generation.tsx`) instructs the model to:
- Always start with `/App.jsx` as the entry point
- Use `@/` import aliases for local files (maps to `/` in the virtual FS)
- Style with Tailwind CSS only, no inline styles
- Emit tool calls (`str_replace_editor`, `file_manager`) to create/modify files

**API route** (`src/app/api/chat/route.ts`): receives `{ messages, files, projectId }`, reconstructs the VFS server-side, calls `streamText` with `maxSteps: 40` (4 for mock), and persists the final state on `onFinish` if a `projectId` and authenticated session exist. `maxDuration = 120` is set for Vercel's streaming timeout.

**Model**: `claude-haiku-4-5` (set in `src/lib/provider.ts`). When `ANTHROPIC_API_KEY` is absent, `getLanguageModel()` returns a `MockLanguageModel` that streams pre-canned component code through the same tool-call protocol.

**Tool definitions**: `src/lib/tools/str-replace.ts` and `src/lib/tools/file-manager.ts` are the Vercel AI SDK-compatible Zod-schema wrappers that the API route registers. The implementations delegate to VirtualFileSystem methods and return string results that become tool-result messages in the next agentic step.

When the AI response arrives, `handleToolCall` in `FileSystemContext` applies each tool call to the virtual FS and `refreshTrigger` fires the preview rebuild.

### Authentication and persistence

- Auth is JWT in an `httpOnly` cookie (`auth-token`), signed with `jose` (`src/lib/auth.ts`). Sessions expire in 7 days.
- Server Actions (`src/actions/`) handle sign-up, sign-in, sign-out, and project CRUD. All DB access goes through the singleton Prisma client at `src/lib/prisma.ts`.
- Prisma schema (`prisma/schema.prisma`): `User` (id, email, hashed password) → `Project[]`. Projects store `messages` and `data` (the serialized virtual FS) as JSON strings in SQLite.
- `src/lib/anon-work-tracker.ts` tracks anonymous user work in `localStorage` so it can be associated with an account after sign-up.
- Middleware (`src/middleware.ts`) protects `/api/projects` and `/api/filesystem` routes; the `/api/chat` route does its own session check only for the persistence step.

### UI component library

Pre-built components live in `src/components/ui/` and are shadcn/ui primitives (Radix UI + class-variance-authority + Tailwind). Add new ones via `npx shadcn add <component>` (see `components.json` for the project configuration).

### Testing

Tests use Vitest with `jsdom` and `@testing-library/react`. Test files live in `__tests__` directories adjacent to the source they test. The vitest config (`vitest.config.mts`) uses `vite-tsconfig-paths` so `@/` aliases resolve correctly in tests.

## This is just a test to see if my instructions are being saved or not. 