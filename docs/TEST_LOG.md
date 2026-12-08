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
