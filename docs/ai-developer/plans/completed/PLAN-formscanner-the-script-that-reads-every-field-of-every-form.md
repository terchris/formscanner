---
schema: urb-plan/1
kind: plan
ref: formscanner-the-script-that-reads-every-field-of-every-form
status: completed
owner: formscanner
created: 2026-12-09
investigation: how-does-formscanner-read-every-field-of-every-form-in-input
started: 2026-12-09
completed: 2026-12-09
---

# formscanner: the script that reads every field of every form

A TypeScript script, run by hand on this machine, that reads every FormURL in `input/forms.csv` and writes `output/` as the investigation decided: one schema-checked file per form, an overview, what could not be read and why, and the pages as read with every token replaced.

## What is wrong or wanted

The new rodekors.no sends every form to an API, and those APIs cannot be written without a list of every field every form uses today ([briefing](../../../briefing.md)). The [investigation](INVESTIGATE-how-does-formscanner-read-every-field-of-every-form-in-input.md), *checked* on 2026-12-09, says how. Terje asked for this plan on 2026-12-09: "checked, no second agent, make the plan".

What it builds on, by the investigation's labels:

- **Where and in what:** this repository (D1), on this machine by hand (D4), TypeScript (D5) with Playwright.
- **How it reads:** recommendation C plus the step walker (section 6). The platform's own definition (Microsoft Forms, HubSpot, Typeform), the plain HTML where the fields are in it, the accessibility snapshot for every form, and a walker that opens every condition and step (D14, D17).
- **What it may do:**
  - follow one link to the form (D8);
  - choose options, click *Neste* / *Next* / *Gi med Vipps* / *AvtaleGiro* (D9, D9a);
  - type fixed, plainly fake test values where a step will not open otherwise (D15);
  - use a browser-like client name for Webinargeek only (D7).
- **Where it always stops:** a form's final submit; Vipps, BankID or a bank; a login; a CAPTCHA (D16).
- **What it writes:** the layout of D13. Pages are kept with tokens replaced (D10) and with the rendered HTML too (D11). The schema is ours (D6).
- **What the gap check said to handle** (section 7):
  - the spam trap `hpot` (7);
  - shadow DOM (8);
  - length limits (9);
  - Microsoft Forms choices in `questionInfo` (5);
  - HubSpot consent in `legalConsentOptions` (5);
  - the two forms in neither group, `medlem-giro` and `bli-blodgiver` (6);
  - test values landing in Red Cross systems (18);
  - fields that refuse a fake value (19);
  - the words *form number*, *platform form id*, *field id* (11).

### Choices this plan makes, for Terje to overrule when he reads it

- **Runtime:** Node 24 (on this machine) with `tsx`, and Playwright pinned to one version, with its own browser installed by `npx playwright install chromium`. Bun is also on the machine. Node is the one Playwright is made for.
- **The lasting form number:** `NN` from the order in `input/forms.csv` shifts when a row is added, so it is replaced by a **form key**: the host and the last part of the path, made safe for a file name, such as `www.rodekors.no--bli-medlem`. It gets a short hash on the end only when two FormURLs would give the same key. `index.csv` maps key to FormURL and rows. The folders of 2026-12-09 are renamed to the keys.
- **The test values:**
  - name: *Formscanner Test*;
  - e-mail: `formscanner-test@example.invalid` (a domain reserved so it never reaches anyone);
  - phone, postcode, date: values that pass the form's own format check and belong to no one, each listed in one file `src/testvalues.ts`.

  Never a real person's name, address or number.
- **Politeness:** one visit per FormURL per run, 8 s between forms, at most one browser page open at a time.

### Decided while building

- **Q17 = "b"** (Terje, 2026-12-09): a Microsoft Forms owner's user id names a person and is masked everywhere as `[OWNER]`, like a token: as `"ownerId"`, in `/users/<id>/`, and wherever else the form's files name it. All five Microsoft Forms definitions carry one. The check refuses any left. (Asked because form 02's page and definition named its owner's id; the organisation's tenant id is public by design and kept.)

- **Q18 = "a"** (Terje, 2026-12-09): where a form has a second branch that only a fresh page reaches, the page is loaded a second time in the same run to walk it: the giving pages' *Gi med AvtaleGiro* (`rode-kors-giver`, `nodhjelp-til-sudan`) and *bli-medlem*'s *Ung (13-30 år)*. An exception to "each URL once per run", for these second branches only. (Asked because Vipps supplies a giver's details on the Vipps path, so a giver's own fields are likely only on the AvtaleGiro path.)

## Phase 1: the project

- [x] 1.1 `package.json`, `tsconfig.json`, `src/`, Playwright pinned, `npm run scan` (all forms) and `npm run scan -- <form key>` (one form)
- [x] 1.2 `npm test` with Vitest; the tests read saved pages from `test/fixtures/`, made from the pass of 2026-12-09 with every token replaced (phase 3's scrubber), so the tests run without the network
- [x] 1.3 `.gitignore`: `node_modules/` stays ignored; `output/` is narrowed in 3.6, not here

## Phase 2: the schema

- [x] 2.1 `output/schema/form.schema.json` (JSON Schema). For each form:
  - FormURL, form key, the rows it came from, platform, platform form id;
  - when it was read, and how (definition, HTML, snapshot, walk);
  - its fields, its hidden fields, and what could not be read.

  For each field:
  - field id or name as the form has it (D6), formscanner's own name;
  - the Norwegian label, type, required, choices, length limit;
  - the condition that shows it, the step it is on;
  - which source each value came from.
- [x] 2.2 A check that every file in `output/forms/` meets the schema, run by `npm run scan` before it ends and by `npm test`

## Phase 3: the visit and the pages

- [x] 3.1 One visit per FormURL: final address, status, redirects; `raw.html` (as the server sent it), `rendered.html` (after scripts, **with shadow roots**), `aria.yaml` (every frame); the client name `formscanner/<version>`, browser-like for Webinargeek only (D7)
- [x] 3.2 D8: from a landing page (ServiceNow *varsle*, eqtiming), follow the one link that leads to the form; stop at a login (D16)
- [x] 3.3 The definitions:
  - Microsoft Forms: `runtimeForms`, through `prefetchFormUrl` or built from the platform form id; tried on all five, and what does not answer is written down;
  - HubSpot: through the `forms-eu1` redirect;
  - Typeform: `"fields"` in the page.
- [x] 3.4 The scrubber: every session or form token and every script nonce replaced by `[TOKEN]` / `[NONCE]` before a page is written, and a check that refuses to write a page with anything token-like left; it covers the 14 + 7 pages of 2026-12-09
- [x] 3.5 `runs/<date>.json`: per form, what the visit did, what it clicked and typed, and every request that left the browser that was not a GET (gap 18), so the forms' owners can find anything saved
- [x] 3.6 `.gitignore` narrowed: `output/` is committed once the scrubber's check passes on every page

## Phase 4: the readers

- [x] 4.1 Definition readers: Microsoft Forms (questions, type, required, choices from `questionInfo`, branches), HubSpot (fields and `legalConsentOptions`), Typeform (fields, choices, logic)
- [x] 4.2 HTML reader: Episerver Forms (`__field_`), `medlem-giro` (`data-val-required`, `data-val-length`), `bli-blodgiver` (`data-steps`), mittrodekors.no, dialogapi, ICRC; `maxlength` as length limit; hidden fields by name, value kept only when not token-like; the spam trap `hpot` and its kind left out
- [x] 4.3 Snapshot reader: the form's own region only (cookie banner, *Fant du det du lette etter?*, search and the other site chrome left out); the label a person sees for every field
- [x] 4.4 One field list per form from 4.1–4.3: matched by field id or label, each value with its source; where sources disagree, both kept and the form named in `not-read.md` as "sources disagree"

## Phase 5: the step walker

- [x] 5.1 Opens conditions and steps (D14, D17): chooses each option that shows more, clicks *Neste* / *Next* / *Gi med Vipps* / *AvtaleGiro*, takes a snapshot at every step; each field records its step and the choice that showed it
- [x] 5.2 Types the test values of `src/testvalues.ts` only where a step will not open otherwise (D15); a field that refuses them is written down, and the walk stops there (gap 19)
- [x] 5.3 The stops (D16), each a rule with its own test:
  - a final submit, by label (*Send*, *Registrer*, *Submit*, *Fullfør*, *Bekreft*, *Betal* …) and by being the last step;
  - an address at Vipps, BankID or a bank;
  - a login (a password field, or a sign-in address);
  - a CAPTCHA that asks to be solved.

  When unsure, it stops.
- [x] 5.4 A walk ends as complete, or as stopped with the reason and the step; both go into the form's file
- [x] 5.5 Q18: a second branch (`others` of an opener: *Gi med AvtaleGiro*, *Ung (13-30 år)*) is walked on a second load of the page in the same run, recorded as such

## Phase 6: the output

- [x] 6.1 `forms/<form key>.json` for each of the 32, checked against the schema (2.2)
- [x] 6.2 `overview.csv`: forms across, fields down, by formscanner's field name
- [x] 6.3 `not-read.md`: per form, what was not read and why, including the workbook's notes from the briefing (*Agenda* given as `mittrodekors.no/innmelding`, reported not corrected)
- [x] 6.4 `output/README.md`, `project.md` and `priority.md` say what the script makes and how to run it

## Phase 7: the first full run

- [x] 7.1 `npm run scan` over all 32 on this machine; the run's own record in `runs/`
- [x] 7.2 Read against the pass of 2026-12-09 and the definitions:
  - Microsoft Forms 02 has its 11 questions with choices;
  - HubSpot has 3 fields and the consent;
  - Typeform has 2 questions;
  - every rodekors.no form shows more than its site chrome.

  Each difference is explained or fixed.
- [x] 7.3 Terje reads `forms/`, `overview.csv`, `not-read.md` and `runs/` (which forms got test input) before anything is committed

## Acceptance Criteria

- [x] Each of the 32 FormURLs has a `forms/<form key>.json` that meets the schema, or a line in `not-read.md` saying why not, or both
- [x] No page in `output/pages/` holds a token: the scrubber's check passes on all of them
- [x] The run record shows no final submit pressed, and no page past Vipps, BankID, a bank, a login or a CAPTCHA; the stop rules have tests that pass
- [x] `npm test` passes without the network
- [ ] ~~A second `npm run scan` on the same day gives the same `forms/` files, apart from when they were read~~ **Not met** (2026-12-09): walks that choose and click vary between runs; ServiceNow *varsle* read 45 fields in one walk and 34 in the next. Taken on by [PLAN-repeatable-runs-and-the-walks-that-end-unsure](../backlog/PLAN-repeatable-runs-and-the-walks-that-end-unsure.md), on Terje's word "a, close it and make the new plan".
- [x] `urb plan check` says nothing is out of place

## How it ended

Built and first full run made (2026-12-09, commit 0b8f932): 32 forms, 394 fields, no errors, every safety rule held; 22 walks ended at the form's final button, 9 unsure, 1 refused its test values. One acceptance criterion not met: a second run the same day does not give the same forms/ (walks vary). That, and the walks that end unsure, are the new plan repeatable-runs-and-the-walks-that-end-unsure. Closed on Terje's word: a, close it and make the new plan.

## Closed

2026-12-09. Every numbered box is ticked; of the acceptance criteria, the one on repeatable runs is struck through as not met and handed to [PLAN-repeatable-runs-and-the-walks-that-end-unsure](../backlog/PLAN-repeatable-runs-and-the-walks-that-end-unsure.md). The change is carried by commit `0b8f932` on `main` (not pushed; there are no releases). Documentation updated: `output/README.md`, `project.md`, `priority.md`.
