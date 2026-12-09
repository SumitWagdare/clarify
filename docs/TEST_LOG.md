# Test Log

Tracks every verification run and required test case (`Date`, `Test ID`, `Expected`, `Actual`, `Pass/Fail`, `Fix`).

| Date | Test ID | Expected | Actual | Pass/Fail | Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-12-08 | INIT-01 | Baseline docs created before code implementation | Created `.gitignore`, `.env.example`, `README.md`, `BUILD_LOG.md`, `TEST_LOG.md` | Pass | N/A |
| 2026-12-08 | M0-LINT | ESLint (`react/no-danger: error`) passes with 0 errors | `eslint .` exited 0 | Pass | Removed unused `@eslint/js` import |
| 2026-12-08 | M0-TSC | Strict TS typecheck passes for app, shared, server, API | `tsc` exited 0 for both `tsconfig.app.json` and `tsconfig.api.json` | Pass | Isolated `typeRoots` to `./node_modules/@types` |
| 2026-12-08 | M0-TEST | Baseline Vitest unit suite passes cleanly | `vitest run`: 1 file, 1 test passed | Pass | Set default Vitest env to `node` to avoid global `jsdom` probe EPERM on parent user folder |
| 2026-12-08 | M0-BUILD | Vite production build succeeds with `--ignore-scripts` install | `vite build` output `dist/index.html` and JS bundle | Pass | N/A |
| 2026-12-08 | M1-SCHEMA | Strict Zod schemas validate contract, reject unknown keys and `__proto__`/`constructor`/`prototype` | `schemas.test.ts`: 7/7 passed (`lint` and `typecheck` 0) | Pass | N/A |
| 2026-12-09 | M2-SANITISE | Sanitiser enforces 1–4,000 chars, NFC normalises, converts line endings, strips hidden/bidi chars, sets `normalizedNotice` | `sanitiser.test.ts`: 4/4 passed | Pass | Formatted `4,000-character limit` consistently in `sanitiser.ts` |
| 2026-12-09 | M2-RULES | Rules engine passes Golden, Partial, Detailed, Noisy, Unicode UTF-16 offsets, and 4,000-char ReDoS (<200ms) checks | `rulesEngine.test.ts`: 6/6 passed (`lint`, `typecheck`, 18/18 total tests passed) | Pass | Fixed non-transitive overlap comparator in `rulesEngine.ts` |
| 2026-12-09 | M3-VALIDATOR | Validator & brief builder pass Required Tests 1–10, 14, 15, 21, 22 (Golden, Partial, Detailed, Conflict, Negation, Hedge, Noisy, Unicode, Hidden chars, Injection, Invalid evidence, Question safety, ReDoS, Unsafe JSON) | `validator.test.ts`: 14/14 passed; `briefBuilder.test.ts`: 1/1 passed (`lint`, `typecheck`, 6 files, 33/33 total tests passed) | Pass | Capped `rulesEngine` candidate items to 40 for dense 4,000-char inputs |
| 2026-12-09 | M4-UI-BUILD | M4 UI shell builds cleanly with strict ESLint (`react/no-danger`, no `style` props, no `localStorage`), strict TS, and Vite build | `lint` 0, `typecheck` 0, `test` 33/33, `vite build` output `dist/` | Pass | N/A |
| 2026-12-09 | M5-UI-FLOW | End-to-end rules-only UI tests cover empty/blank/4001-over-limit (Test 12), XSS inert rendering (Test 11), edit/copy/re-analyse warning/reset (Test 18), N/A toggle, and AI fallback UI | `app.test.tsx`: 5/5 passed (`lint`, `typecheck`, 7 files, 38/38 total tests passed, `vite build` 0) | Pass | Fixed `normalizedNotice` loss by passing raw `requestText` to `analyzeLocal` |
| 2026-12-09 | M6-AI-SERVER | Mocked Gemini adapter, `/api/analyze` hardening, single 5xx retry, no retry on invalid output, daily cap, injection/hallucinated-quote drops, safe logging, and `aiClient` error mapping | `analyzeHandler.test.ts`: 7/7 passed; `app.test.tsx`: 6/6 passed (`lint`, `typecheck`, 8 files, 46/46 total tests passed, `vite build` 0) | Pass | Removed unused `sanitised` binding in `App.tsx` and made `TIMEOUT` non-retryable |
| 2026-12-09 | M7-E2E-SEC | Playwright localhost E2E (zero network in rules-only, axe-core 0 violations, keyboard-only, XSS in Chromium, brief edit/reset), `dist/` secret scan (Tests 11, 16, 17, 18, 19) | `clarify.spec.ts`: 3/3 passed (`test:e2e` exited 0) | Pass | Installed Playwright Chromium binary on macOS arm64 |
| 2026-12-09 | M7-AUDIT-GIT | Dependency audit (`npm audit`) and git hygiene (`git ls-files`) check (Tests 20, 23) | `npm audit`: 0 vulnerabilities; `git ls-files`: no `.env*` files tracked | Pass | N/A |
| 2026-12-09 | POST-M7-IMPROVE | Hybrid AI+rules merge, expanded informal rules patterns, and `Copy full summary` UI flow | `lint` 0, `typecheck` 0, 8 files / 48/48 Vitest tests passed, `vite build` 0, `test:e2e` 3/3 passed | Pass | N/A |
