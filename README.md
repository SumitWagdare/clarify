# Clarify

A trust-first intake assistant for freelancers.

> **Status:** Initial MVP scaffolding (planned milestones M0–M7).
> Do not paste confidential production client data into demos; use synthetic or non-confidential text.

## Overview

Clarify takes a single client request, keeps the analysed request text visible and unchanged, extracts source-quoted findings classified as `Confirmed`, `Unclear`, or `Missing`, builds an editable brief strictly from `Confirmed` items (leaving unconfirmed fields as `"To be confirmed"`), and generates prioritised, copyable client questions.

- **Rules-only mode (default):** Runs deterministically in the browser using shared code in `src/shared` and sends no network requests.
- **AI-assisted mode (planned M6, opt-in):** Sends request text to `POST /api/analyze` only after explicit user consent, then runs deterministic rules checks and full schema/quote/semantic validation before any item can be `Confirmed`.

## Setup (Planned)

Instructions, architecture, decisions, security checklist, limitations, disclosures, and test results will be completed across milestones M0–M7.
