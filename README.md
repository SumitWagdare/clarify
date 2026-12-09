<p align="center">
  <img src="public/clarify-logo.svg" alt="Clarify logo" width="72" height="72" />
</p>

# Clarify

**A trust-first intake assistant for freelancers.**

Freelancers regularly receive client messages packed with vague goals (*"make it modern and fast"*), hidden contradictions (*"deliver Friday, launch Monday"*), negated requirements (*"no blog"*), and missing deadlines or acceptance criteria. Guessing or letting an AI fill in blanks creates scope creep and missed expectations.

Clarify solves this by keeping the client's original request visible and unchanged, extracting only source-quoted findings classified as `Confirmed`, `Unclear`, or `Missing`, building an editable brief strictly from `Confirmed` items (everything else says `"To be confirmed"`), and generating prioritised, copyable follow-up questions. **Nothing is ever sent to a client automatically.**

> **The One Rule:** If a finding cannot be tied to a verified quote in the analysed text, it cannot be `Confirmed`. The model proposes; deterministic code decides.

### What You Get
- **Original as analysed:** Read-only client request with colour- and label-coded highlights for verified spans.
- **Confirmed / Unclear / Missing findings:** Every finding displays its exact verbatim quote and reason; conflicting dates or quantities are flagged explicitly.
- **Editable Confirmed-only brief:** Populated exclusively from validated `Confirmed` quotes, with `"Edited by you"` tracking and one-click plain-text copy.
- **Prioritised client questions:** Up to 8 plain-text questions sorted by impact (scope/owner/deadline/acceptance first) with per-question, copy-all, and full-summary buttons.
- **Offline-first privacy:** Runs deterministically in the browser by default (**Rules-only**, zero network calls), with opt-in AI analysis behind strict validation and automatic local fallback.

---

## Quick Start

```bash
git clone https://github.com/SumitWagdare/clarify.git
cd clarify
npm ci --ignore-scripts
npm run dev
```

Open the local URL printed by Vite (works immediately in **Rules-only** mode with zero API keys).

**Optional AI mode (local):** create `.env.local` (never commit `.env*` files):
```text
AI_PROVIDER=nvidia
NVIDIA_API_KEY=nvapi-your-key-here
MODEL_NAME=nvidia/nemotron-3.5-lightning-30b-a3b
DAILY_CALL_CAP=200
```

---

## Architecture

- **Client (`src/client/`)**: Single-page React 18 + TypeScript app using class-only CSS (`src/client/styles.css`) for strict CSP compatibility. State lives in React memory only (no database, accounts, cookies, analytics, `localStorage`, or `sessionStorage`).
- **Shared Core (`src/shared/`)**: Runs identically in the browser and on the server:
  - `sanitiser.ts`: Enforces 1–4,000 trimmed chars, Unicode NFC normalisation, `\r\n`/`\r` → `\n` line endings, and strips zero-width/bidi/control characters (`normalizedNotice` shown when cleaned).
  - `registry.ts`: Project-type registry (`website`, `app`, `design`, `content`, `other`) with expected fields and keyword detection.
  - `rulesEngine.ts`: Linear-time sentence splitter, phrase scanner, and bounded extractors (ReDoS-safe, capped at 40 candidate items).
  - `validator.ts`: Deterministic gate enforcing strict Zod schemas (`schemas.ts`), UTF-16 `[start, end)` quote verification and unique-match offset repair, semantic guards (negation, hedges, conditionals, relative dates without calendar dates, prompt-injection meta-phrases, Confirmed-value-in-quote), conflict grouping (`conflict: true`), and question safety filtering (plain text, `<= 160` chars, no URLs, emails, or unsourced numbers/months, priority-sorted, max 8).
  - `briefBuilder.ts`: Builds `BriefField[]` strictly from validated `Confirmed` items using verbatim quotes (`"To be confirmed"` otherwise).
- **Serverless Endpoint (`api/analyze.ts` → `src/server/`)**: Optional Vercel serverless function used only when the user selects AI-assisted mode and ticks the explicit consent checkbox:
  - `prompt.ts`: Fixed system prompt + per-request `crypto.randomUUID()` delimiter wrapping untrusted client text.
  - `provider.ts`: `AnalysisProvider` interface with `NvidiaAnalysisProvider` (`https://integrate.api.nvidia.com/v1/chat/completions`, `Authorization: Bearer`, `temperature: 0`, `max_tokens: 2048`) and `GeminiAnalysisProvider` (`x-goog-api-key` header, `temperature: 0`, `maxOutputTokens: 2048`), reading keys and `MODEL_NAME` from server environment variables with an `AbortController` 20s timeout.
  - `analyzeHandler.ts`: Enforces `POST`-only, same-origin checks (`Origin` / `Sec-Fetch-Site`), `application/json`, 16 KB body limit, `__proto__`/`constructor`/`prototype` rejection, best-effort daily call cap (`DAILY_CALL_CAP`, default `200`), at most 1 retry strictly on network/5xx errors, error codes only, and request-id-only logging.

---

## Key Technical Decisions

1. **Rules-only by default:** Browser execution uses `src/shared/analyzeLocal.ts` with zero network requests.
2. **Opt-in AI with full deterministic verification:** AI-assisted mode requires ticking `"My request text will be sent to NVIDIA NIM (free tier) for analysis."` Server responses are validated on the server and re-verified on the client. Any provider failure (`TIMEOUT`, `RATE_LIMITED`, `PROVIDER_ERROR`, `INVALID_OUTPUT`) offers retry and one-click fallback to rules-only mode.
3. **Strict CSP & XSS prevention:** `eslint.config.js` sets `react/no-danger: error`, forbids inline `style` props, and forbids `localStorage`/`sessionStorage`. Highlights are rendered as React text nodes and `<mark>` elements. `vercel.json` sets strict `Content-Security-Policy`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy: same-origin`.

---

## Disclosures

- **Assistant / IDE:** Built with Google Antigravity.
- **Models & External APIs:** Optional server-side integration with NVIDIA NIM (e.g. `nvidia/nemotron-3.5-lightning-30b-a3b` via `NVIDIA_API_KEY` and `MODEL_NAME`, or Google Gemini REST API via `GEMINI_API_KEY` and `MODEL_NAME`). Under NVIDIA Developer Trial (`build.nvidia.com` free-tier) terms, prompts and outputs are recorded and may be used to improve NVIDIA products and models, and the free tier is intended for prototyping/demo use rather than confidential or production workloads—use synthetic or non-confidential text in this demo.
- **Libraries:** React `18.3.1`, ReactDOM `18.3.1`, Zod `4.6.7`, Vite `8.3.8`, TypeScript `5.9.3`, Vitest `4.1.12`, `@testing-library/react` `16.3.3`, `@testing-library/dom` `10.4.2`, `jsdom` `31.0.1`, `@playwright/test` `1.65.1`, `@axe-core/playwright` `4.11.3`, ESLint `9.39.5`, `eslint-plugin-react` `7.37.5`, `typescript-eslint` `8.73.0`.
- **Assets:** Custom vector logo (`public/clarify-logo.svg`); no external fonts, third-party scripts, or AI-generated image assets are used.

---

## Limitations & Planned Improvements

- Rules-only extraction uses deterministic phrase and bounded-pattern matching and will not capture arbitrary paraphrases without AI-assisted mode.
- Accuracy benchmarks, freelancer user research, and real-world impact evaluations are **planned** (not yet measured).
- The server's in-memory `DAILY_CALL_CAP` counter resets across serverless cold starts and instances; it is a best-effort guard only, not a real distributed rate limit.

---

## Deploy to Vercel & Security Checklist

1. Import the repo in **Vercel** (Preset: **Vite**, Build: `npm run build`, Output: `dist`, Function: `api/analyze.ts`).
2. Add Environment Variables in **Vercel Project Settings** (never prefix with `VITE_`):
   - `AI_PROVIDER=nvidia`
   - `NVIDIA_API_KEY` (or `GEMINI_API_KEY` if using Gemini)
   - `MODEL_NAME=nvidia/nemotron-3.5-lightning-30b-a3b`
   - `DAILY_CALL_CAP=200` (optional best-effort default)
3. **Human Security Checklist (required before sharing publicly):**
   - [ ] Configure a **Vercel Firewall rate-limit rule** on `/api/analyze` (in-memory counters reset across serverless instances).
   - [ ] Set a **provider spend cap and quota alert** in your provider console.
   - [ ] **Restrict/scope the API key** where supported by the provider.
   - [ ] **Rotate the API key immediately** if it is ever exposed in logs, screenshots, or commits.

---

## Verification & Test Results

Run the full verification suite locally:
```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
npm run audit:deps
```

All automated checks (`eslint`, strict `tsc` for app and API, Vitest unit and jsdom UI suites with mocked AI providers/fetch, Vite production build, Playwright E2E + `@axe-core/playwright` accessibility + `dist/` secret scan, and `npm audit`) are tracked in [`docs/BUILD_LOG.md`](docs/BUILD_LOG.md) and [`docs/TEST_LOG.md`](docs/TEST_LOG.md).

---

## Contributions

### Contributors
- **Sumit Wagdare**
- **Sarthak Mandlik**

Contributions guide and issue templates are **planned**. Please open an issue or pull request once contribution guidelines are published.
