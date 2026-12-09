# Build Log

Dated architectural decisions, milestone progress, and commits for **Clarify**.

## 2026-12-08 — M0: Plan Approval & Repo Baseline

- **Decision:** Implementation plan approved covering M0–M7, strict shared Zod contract (`src/shared`), deterministic validator-first architecture ("the model proposes; deterministic code decides"), class-only styling for strict CSP, and mock-provider testing prior to M6.
- **Files initialized:** Created `.gitignore` first (`.env*`, `dist/`, `node_modules/`, test artifacts), `.env.example` (variable names only), `README.md` skeleton, `docs/BUILD_LOG.md`, and `docs/TEST_LOG.md`.
- **Dependencies:** Verified package names and publish dates (>14 days before 2026-12-08) on npm; installed exact-pinned React `18.3.1`, ReactDOM `18.3.1`, Zod `4.6.7`, Vite `8.3.8`, `@vitejs/plugin-react` `6.3.0`, TypeScript `5.9.3`, Vitest `4.1.12`, `@testing-library/react` `16.3.3`, `@testing-library/dom` `10.4.2`, `jsdom` `31.0.1`, `@playwright/test` `1.65.1`, `@axe-core/playwright` `4.11.3`, ESLint `9.39.5`, `eslint-plugin-react` `7.37.5`, `typescript-eslint` `8.73.0`, and `@types/*` with `--ignore-scripts`.
- **Tooling & Hardening:** Configured strict TS (`tsconfig.app.json`, `tsconfig.api.json` with isolated `typeRoots`), ESLint flat config (`react/no-danger: error`, forbidden `style` prop, forbidden `localStorage`/`sessionStorage`), `vercel.json` strict CSP and security headers, and Playwright localhost config.
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (1 passed), and `npm run build` all exited 0.
- **Commit:** `9a5f08b` (`chore(m0): initialize Clarify repo, pinned tooling, and security config`).

## 2026-12-08 — M1: Data Contract, Schemas & Project-Type Registry

- **Schemas (`src/shared/schemas.ts`, `src/shared/types.ts`):** Implemented strict Zod schemas (`AnalysisResultSchema`, `ModelProposalSchema`, `ItemSchema`, `EvidenceSchema`, `MissingFieldSchema`, `BriefFieldSchema`, `AnalyzeRequestBodySchema`) plus recursive `safeJsonParse`/`assertNoDangerousKeys` rejecting `__proto__`, `constructor`, and `prototype`.
- **Registry & Samples (`src/shared/registry.ts`, `src/shared/samples.ts`):** Added the 5 project types (`website`, `app`, `design`, `content`, `other`) with missing-field specs, keyword detector, and 3 synthetic sample requests.
- **Verification:** `npm run lint`, `npm run typecheck`, and `npm run test` (8/8 passed) all exited 0.
- **Commit:** `d4e9dd3` (`feat(m1): add strict Zod contract, unsafe-JSON checks, registry, and samples`).

## 2026-12-09 — M2: Sanitiser & Deterministic Rules Engine

- **Sanitiser (`src/shared/sanitiser.ts`):** Implemented `sanitiseRequestText` enforcing 1–4,000 characters after trim, Unicode NFC normalisation, CRLF/CR → LF conversion, stripping of zero-width, bidi-control, BOM, and non-`\n`/`\t` control characters, plus `normalizedNotice`.
- **Rules Engine (`src/shared/rulesEngine.ts`):** Implemented linear-time sentence splitting (`splitSentences`), whole-phrase and bounded-regex extractors (deliverables, counts, calendar dates, weekday-only dates, relative time phrases, vague terms, responsibilities, tech constraints, budgets, concrete features, acceptance criteria), and `computeMissingFields`.
- **Fixes applied on macOS verification:** Restored owner write permissions (`chmod -R u+w`) and reinstalled macOS native binaries (`npm ci --ignore-scripts`); fixed non-transitive overlap comparator in `deduplicateOverlappingCandidates` and formatted `4,000-character limit` message consistently in `sanitiseRequestText`.
- **Verification:** `npm run lint`, `npm run typecheck`, and `npm run test` (4 files, 18/18 passed) all exited 0.
- **Commit:** `005c544` (`feat(m2): add input sanitiser and deterministic rules engine`).

## 2026-12-09 — M3: Deterministic Validator & Confirmed-Only Brief Builder

- **Validator (`src/shared/validator.ts`):** Implemented `validateAnalysisProposal` and `isValidQuestion`: strict `ModelProposalSchema` check with `ValidatorRejectionError` (no partial results), exact UTF-16 quote verification and unique-occurrence offset repair (dropping missing/ambiguous evidence and incrementing `removedCount`), semantic guards (negation, hedges, conditionals, relative dates, prompt-injection meta-phrases), Confirmed-label-in-quote check, date/scope conflict grouping (`conflict: true`, attaching both quotes), and question filtering (plain text, `<=160` chars, no URLs, emails, or unsourced numbers/months, priority-sorted, max 8).
- **Brief Builder (`src/shared/briefBuilder.ts`):** Implemented `buildBrief` using validated Confirmed items only, emitting verbatim quotes for Confirmed fields and exact `"To be confirmed"` (`status: "tbc"`) for everything else.
- **Local Pipeline (`src/shared/analyzeLocal.ts`, `src/shared/index.ts`):** Wired `sanitiseRequestText` -> `runRulesEngine` -> `validateAnalysisProposal` and capped `rulesEngine` candidate items at 40 to stay within strict schema limits on dense 4,000-character inputs.
- **Verification:** `npm run lint`, `npm run typecheck`, and `npm run test` (6 files, 33/33 passed) all exited 0.
- **Commit:** `90d8bb7` (`feat(m3): add deterministic validator, brief builder, and local analysis pipeline`).

## 2026-12-09 — M4: Accessible UI Shell & Class-Only Styles

- **UI Components (`src/client/App.tsx`, `src/client/components/*`, `src/client/styles.css`):** Implemented responsive single-page layout (`InputPanel`, `HighlightedText`, `FindingsPanel`, `BriefPanel`, `QuestionsPanel`), class-only WCAG AA styling (`prefers-reduced-motion`, skip link, semantic landmarks, `aria-live`, word+icon status labels), clipboard utility (`src/client/lib/clipboard.ts`), and all error/loading/empty/fallback states.
- **CSP & Safety:** Zero inline `style` props, zero `dangerouslySetInnerHTML`, zero browser storage, zero external fonts/scripts; updated `index.html` metadata.
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (6 files, 33/33 passed), and `npm run build` all exited 0.
- **Commit:** `294aca7` (`feat(m4): add accessible UI shell and class-only styling`).

## 2026-12-09 — M5: End-to-End Rules-Only Flow & UI Verification

- **Flow & Fixes (`src/client/App.tsx`):** Wired end-to-end rules-only pipeline in React memory only, fixed `normalizedNotice` preservation when passing input into `analyzeLocal`, added item-removal brief recomputation, N/A question filtering, edit-overwrite warning dialog, clipboard copy with plain-text formatting, and Clear/Reset.
- **UI Tests (`src/tests/ui/app.test.tsx`):** Added jsdom tests for empty/blank/over-limit states (Test 12), normalized notice & highlights, item removal & N/A toggle, inert XSS rendering (Test 11), brief editing/copying/re-analyse warning/reset (Test 18), and AI consent + retry/fallback flows.
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (7 files, 38/38 passed), and `npm run build` all exited 0.
- **Commit:** `2556039` (`feat(m5): wire end-to-end rules-only UI flow and tests`).

## 2026-12-09 — M6: Hardened `/api/analyze`, Gemini REST Adapter & Opt-In Client

- **Prompt-Injection Defences (`src/server/prompt.ts`):** Added fixed system prompt instructing the model to treat the delimited block as untrusted data and extract quoted facts only, plus per-request `crypto.randomUUID()` delimiter stripping/wrapping.
- **Provider Adapter (`src/server/provider.ts`):** Implemented `AnalysisProvider` and `GeminiAnalysisProvider` reading `GEMINI_API_KEY` and `MODEL_NAME` from server env vars (no hardcoded model name), sending API key in `x-goog-api-key` header (never URL query string), enforcing `temperature: 0`, `maxOutputTokens: 2048`, strict `responseSchema`, and `AbortController` 20s timeout.
- **Server Hardening (`src/server/analyzeHandler.ts`, `api/analyze.ts`):** Enforced `POST`-only, same-origin `Origin`/`Sec-Fetch-Site` check (no `Access-Control-Allow-Origin`), `application/json` content-type, 16 KB max body size, `safeJsonParse` + `AnalyzeRequestBodySchema` + `sanitiseRequestText`, best-effort `DAILY_CALL_CAP` (`default 200`), single retry strictly on network/5xx errors (never on `INVALID_OUTPUT` or `TIMEOUT`), `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, safe error codes only, and request-id-only logging (never logging `request_text`, prompts, or responses).
- **Client Wiring (`src/client/lib/aiClient.ts`, `src/client/App.tsx`):** Wired opt-in `analyzeWithServer` with client-side schema and validator re-verification after server responses.
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (8 files, 46/46 passed), and `npm run build` all exited 0 (all AI tests run against mocked providers/fetch).
- **Commit:** `91cd6bc` (`feat(m6): add hardened /api/analyze, Gemini adapter, and opt-in client`).

## 2026-12-09 — M7: Playwright E2E, Accessibility Audit, Security Hygiene & Final Documentation

- **E2E & Accessibility (`src/tests/e2e/clarify.spec.ts`):** Added Playwright suite running against `localhost` (`127.0.0.1:4173`) verifying zero network requests in rules-only mode (Test 16), `@axe-core/playwright` WCAG checks and keyboard walkthrough (Test 19), inert XSS rendering in Chromium (Test 11), brief edit/re-analyse warning/reset (Test 18), and `dist/` secret scan (Test 17).
- **Documentation (`README.md`, `docs/TEST_LOG.md`):** Documented architecture, key decisions, disclosures (Antigravity, Gemini free-tier terms, pinned libraries), planned unmeasured items, Vercel deployment guide, and human security checklist (Vercel Firewall rule, provider spend cap, key restriction/rotation).
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (8 files, 46/46), `npm run build`, `npm run test:e2e` (3/3), `npm run audit:deps` (0 vulnerabilities), and `git ls-files` hygiene all passed.
- **Commit:** `e0ae390` (`feat(m7): add Playwright e2e/axe suite, security audits, and final README`).

## 2026-12-09 — Dev Middleware for Local `/api/analyze`

- **Dev Server (`vite.config.ts`):** Added a dev-only `configureServer` middleware for `POST /api/analyze` that loads local `.env.local` server-side in Node via `loadEnv` and delegates to `src/server/analyzeHandler.ts` (never bundled into `dist/` or exposed to client `VITE_*` env vars).
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (8 files, 46/46), `npm run build`, and `npm run test:e2e` (3/3) passed.
- **Commit:** `4539fc9` (`chore(dev): wire dev-only /api/analyze middleware in Vite`).

## 2026-12-09 — Post-M7 Improvements: Hybrid Rules Merge, Expanded Patterns & Summary Copy

- **AI + Rules Merge (`src/server/analyzeHandler.ts`):** Added `mergeRulesChecksIntoProposal` so non-overlapping deterministic `runRulesEngine` findings (such as missed vague terms or relative dates) are merged before `validateAnalysisProposal` runs.
- **Expanded Rules Coverage (`src/shared/rulesEngine.ts`):** Added safe, exact-phrase deliverable, feature, vague-quality, and relative-timing terms (`online store`, `appointment booking`, `google maps`, `as soon as possible`, etc.).
- **One-Click Summary Copy (`src/client/components/BriefPanel.tsx`, `src/client/App.tsx`):** Added `Copy full summary` button copying the current edited brief and active numbered client questions as plain text.
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (8 files, 48/48), `npm run build`, `npm run test:e2e` (3/3), and `npm run audit:deps` (0 vulnerabilities) all passed.
- **Commit:** `be97177` (`feat: merge rules checks into AI pipeline, expand patterns, add full summary copy`).

## 2026-12-09 — NVIDIA NIM Adapter (`z-ai/glm-5.3-flash`) & Consent Terms Update

- **Provider Adapter (`src/server/provider.ts`, `src/server/prompt.ts`, `src/server/analyzeHandler.ts`):** Added `NvidiaAnalysisProvider` behind `AnalysisProvider` (`https://integrate.api.nvidia.com/v1/chat/completions`, `Authorization: Bearer`, `temperature: 0`, `max_tokens: 2048`, `stream: false`, `response_format: { type: 'json_object' }`, optional JSON fence cleanup + `safeJsonParse`), plus `createProviderFromEnv` supporting `NVIDIA_API_KEY` / `AI_PROVIDER` alongside Gemini.
- **Consent & Env Config (`src/client/components/InputPanel.tsx`, `src/client/App.tsx`, `.env.example`, `vite.config.ts`, `README.md`):** Updated UI consent and privacy text for NVIDIA NIM Developer Trial (free-tier) terms, forwarded `NVIDIA_API_KEY` and `AI_PROVIDER` in dev middleware, and added `nvapi-` / `NVIDIA_API_KEY` to `clarify.spec.ts` `dist/` scan.
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (8 files, 50/50), `npm run build`, and `npm run test:e2e` (3/3) all passed.
- **Commit:** `7fa5849` (`feat(ai): add NVIDIA NIM adapter for GLM 5.3 Flash and update consent terms`).

## 2026-12-09 — Vercel Production ESM & Request Body Compatibility

- **ESM Extensions (`api/analyze.ts`, `src/server/*`, `src/shared/*`):** Added explicit `.js` extensions on all relative imports for Node ESM (`"type": "module"`) compatibility on Vercel serverless functions.
- **Body Parsing (`api/analyze.ts`, `src/server/analyzeHandler.ts`):** Added `export const config = { api: { bodyParser: false } }` and a safe pre-parsed `req.body` fallback in `readJsonBodyWithLimit` (still enforcing `MAX_BODY_BYTES = 16 KB` and `assertNoDangerousKeys`) when Vercel's Node runtime consumes the request stream before invoking the handler.
- **Verification:** `npm run lint`, `npm run typecheck`, `npm run test` (8 files, 52/52), `npm run build`, and `npm run test:e2e` (3/3) all passed.
