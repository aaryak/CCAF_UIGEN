# Installation & Replication Document

## 1) Installation and Replication Steps

### A. Download the project code

Download the course ZIP:

`https://cc.sj-cdn.net/instructor/4hdejjwplbrm-anthropic/assets/1769622681/uigen.zip?response-content-disposition=attachment&Expires=1777464125&Signature=k043KVFUsGn-rGjnoqry-vsw2w3ZsPISCFBHMdhtMzPqMDOzOW1qZUU4xauHmkV2xUXU-1vNUJPG9MNfyL0MYvheP2zoBi2C9LsCDWWPU8N6jsiZ~EWC6lLosqCBRArTmsq3O3ZXRlE00Dl4jrALmL57adQoxDGzyP84KPwNdVCAOEZad7zYLgrnXVNFT~9feLUYa0SlIM7uZIZq1XnNdv1aRdPa-vlADJ8IK3xl1kKADLOsqaFX75go1B5XYSaflINE4hztXPLbdezKd4tsxI1q1QaBvDhxwr5ttRvmcjL324YYa6rjxtIVmimNuxUYHSGwP6sgCWib3xVWGgo4fg__&Key-Pair-Id=APKAI3B7HFD2VYJQK4MQ`

Extract it and open the project root folder.

> Note: this direct link may expire. If it does, re-download from the Anthropic course page.

### B. Install Node.js (if not already installed)

Check first:

```cmd
node --version
npm --version
```

If missing, install Node.js LTS from:

`https://nodejs.org`

Download the LTS `.msi` installer and complete installation.

### C. Install Claude Code (global)

```cmd
npm install -g @anthropic-ai/claude-code
```

Optional verification:

```cmd
claude --version
```

> If global install fails due to permissions on Windows, run terminal as Administrator and retry.

### D. Project setup and run

From the project root:

```cmd
npm install
```

Set `.env` with a valid Anthropic key:

```env
ANTHROPIC_API_KEY=your_key_here
```

Run the app (Windows-friendly command):

```cmd
npx next dev --turbopack
```

Open:

`http://localhost:3000`

Quick verification:
- Send `"hi"` in chat and confirm assistant responds.
- Send a component prompt (for example: `"Create a simple blue button component"`) and confirm preview/tool flow runs.

---

## 2) UI Generator Stabilization Notes

### A. Issues with original code

1. `MessageInput` called `input.trim()` directly while `input` could be `undefined`, causing runtime crash.
2. Chat input became effectively read-only due to unstable/undefined handler flow.
3. API route imported `appendResponseMessages` from `ai`, but export did not exist in installed SDK version.
4. Anthropic provider/model setup had version compatibility mismatch.
5. Tool schemas were incompatible with current SDK contract (`input_schema` errors).
6. API route passed UI messages directly to `streamText`, causing `ModelMessage[]` schema errors.
7. Stream response method mismatch (`toDataStreamResponse` not available in current runtime).

### B. Changes made to correct the code

#### `src/components/chat/MessageInput.tsx`
- Added safe input normalization and disabled-state guard:
  - `safeInput = input ?? ""`
  - `isSubmitDisabled = isLoading || !safeInput.trim()`
- Replaced direct `input.trim()` checks with guarded state.

#### `src/lib/contexts/chat-context.tsx`
- Introduced local controlled input state with `useState`.
- Added explicit `handleInputChange` and `handleSubmit`.
- Submit now uses `sendMessage({ text })` and clears input.
- Wired transport explicitly with `DefaultChatTransport({ api: "/api/chat" })`.
- Added fallback no-op handlers for defensive safety.

#### `src/app/api/chat/route.ts`
- Replaced old import with:
  - `convertToModelMessages`
  - `streamText`
- Converted incoming UI messages before model call:
  - `const modelMessages = await convertToModelMessages(messages);`
- Passed system prompt via `system: generationPrompt`.
- Passed converted model messages via `messages: modelMessages`.
- Replaced stream response method:
  - `toDataStreamResponse()` -> `toUIMessageStreamResponse()`
- Persisted chat history without deprecated helper.

#### `src/lib/tools/str-replace.ts`
- Updated tool definition to `tool({...})`.
- Replaced `parameters` with `inputSchema`.

#### `src/lib/tools/file-manager.ts`
- Replaced `parameters` with `inputSchema`.

#### Dependency update
- Updated `@ai-sdk/anthropic` to latest compatible version used in this setup.

### C. Why the changes were necessary

1. Input guards and local state were needed to prevent undefined access and restore textarea editing behavior.
2. Route import/response fixes were needed because project code and installed SDK APIs were out of sync.
3. Provider update was required to align Anthropic model handling with supported SDK specification.
4. Tool schema updates were required to satisfy Anthropic request validation rules.
5. UI-to-model message conversion was required because frontend sends UI format, while `streamText` expects model-message format.
6. Windows-specific run guidance was needed to avoid shell syntax issues in npm scripts.

---

## 3) Optional Notes

- Keep `ANTHROPIC_API_KEY` set in `.env` for live Anthropic responses.
- On Windows PowerShell, `npx next dev --turbopack` is safer than `npm run dev` with current script env syntax.
- If browser still shows old errors after fixes, do a hard refresh (`Ctrl+Shift+R`).
- If `npm run build` fails on Windows due to `NODE_OPTIONS='...'` syntax, run the equivalent command manually in PowerShell or adjust scripts using a cross-platform approach (for example `cross-env`) if needed.

