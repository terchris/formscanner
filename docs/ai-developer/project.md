# Project: formscanner

The authoritative description of this repository. Where it and another page in this folder disagree, it is right.

## What this repository is

**formscanner reads every field of every form on rodekors.no and writes them down, the same way for every form, so the list can be made again when a form changes.** Red Cross Norway is building a new rodekors.no, where every form sends what a person fills in to an API in the organisation's API gateway; those APIs cannot be written without the list, and nobody has it. The forms live on about ten platforms. The whole account is [`docs/briefing.md`](../briefing.md) (2026-12-09).

| | |
|---|---|
| Input | [`input/forms.csv`](../../input/forms.csv): one row per form, `Lenke (rk.no)` (the page that links to it) and `FormURL` (the form itself, which is what is read). 36 rows, 32 different FormURLs. Copied from the rkdotno project's forms workbook |
| Output | one file per FormURL in one shape, checked against a schema; the hidden fields each form sends; one overview, forms across and fields down; what could not be read, per form, and why; and the pages as read, in [`output/pages/`](../../output/README.md) (Terje, 2026-12-09; out of git until the tokens in them are replaced by a marker, D10 in the investigation) |
| Not formscanner's | mapping the fields to APIs and CRM fields: that is the rkdotno project's work |

Run it: `npm install`, then `npm run scan` (all forms) or `npm run scan -- <key>`; `npm test` runs the tests offline. What each command does and what `output/` holds: [`output/README.md`](../../output/README.md).

How it reads the forms was decided in the investigation: [`plans/completed/INVESTIGATE-how-does-formscanner-read-every-field-of-every-form-in-input.md`](plans/completed/INVESTIGATE-how-does-formscanner-read-every-field-of-every-form-in-input.md).

## The rules for reading a form

These are not to be worked round, whatever a form makes easy (from the briefing, as Terje changed them on 2026-12-09):

- **Never press a form's final submit**, go on to Vipps, BankID or a bank, sign in, or solve a CAPTCHA. Up to that point, to see every field of every form, formscanner follows one link to the form, chooses options, clicks *Neste* / *Next*, and types made-up test values where a step will not open otherwise (Terje, 2026-12-09: D14–D17 in the investigation; the briefing's "read only" is overtaken).
- Read each URL once per run, slowly, with a plain client name. The forms are public pages.
- A form's fields are not personal data. Nothing a person has sent is read or kept.
- Screenshots, if any are taken, are kept out of git.

## The agent

| | |
|---|---|
| Id on the bus | `formscanner` |
| Where it runs | on Terje's laptop (tecMacWork), started by hand |
| Rung by the operator | **no**: the operator's machine cannot reach this one. Read the inbox at the start of every session |
| Client | `~/.local/bin/urb`, a 0.7.x test release, kept current by `urb-agents-maintainer` on this machine |

At the start of every session:

```
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
export URB_AGENT_ID=formscanner
export GH_TOKEN="$(gh auth token)"
urb inbox
```

**Do not run `urb self-update` here.** It follows the first fleet's routing, which names a 0.6.x release, and would take this machine's client back from 0.7.x.

## The fleet

This agent is on the URB fleet's bus, `terchris/urb-agents`. A task is a GitHub issue there, read and written only through `urb`. See [URB-COORDINATION.md](URB-COORDINATION.md).

- Do not clone `terchris/urb-agents`, and do not copy its `protocol/` here. Read it with `urb cat protocol/communication.md` when you need the whole of it.
- This repository's own issues and pull requests are `gh`, in `terchris/formscanner`. The bus is `urb`. Do not use one for the other.

## Branches

`main` is the only branch. Commit, push and merge on Terje's word ([URB-GIT.md](URB-GIT.md)).

## What is deliberately not here

- Credentials of any kind. Not ignored: absent ([URB-SECURITY.md](URB-SECURITY.md)).
- A devcontainer, and Azure DevOps: neither applies.

## Plans

Under [`plans/`](plans/), kept in order by `urb plan` ([URB-PLANS.md](URB-PLANS.md)). What waits and why: [priority.md](priority.md).
