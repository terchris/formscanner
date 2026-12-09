# CLAUDE.md

This repository is `formscanner`: it reads every field of every form on rodekors.no and writes them down in one shape, for Red Cross Norway's new rodekors.no. See [`docs/ai-developer/project.md`](docs/ai-developer/project.md) and [`docs/briefing.md`](docs/briefing.md).

Its agent on the URB fleet is **`formscanner`**. It runs on Terje's laptop, is not rung, and reads its inbox at the start of every session.

## Read first, every session

1. **[`docs/ai-developer/project.md`](docs/ai-developer/project.md)**: what this repository is, how a session starts, and what is absent. Where it and another page disagree, it is right.
2. **[`docs/ai-developer/URB-WORKFLOW.md`](docs/ai-developer/URB-WORKFLOW.md), "The rules, in half a page"**: work that changes files needs a plan; a plan is worked on only in `active/`; its state changes by command.
3. **Your inbox:** `urb inbox`.

[`docs/ai-developer/URB-README.md`](docs/ai-developer/URB-README.md) says which page to read when.

## Never

- Press a form's final submit, go on to Vipps, BankID or a bank, sign in, or solve a CAPTCHA. Up to that point, opening steps, choosing options and typing made-up test values to see every field is allowed (Terje, 2026-12-09: D14–D17 in the investigation).
- Commit a token, a password or an address.
- Clone `terchris/urb-agents`, or copy its `protocol/` here.
- Run `urb self-update` on this machine.
- Commit, push or merge without Terje's word.
