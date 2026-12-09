---
schema: urb-plan/1
kind: plan
ref: repeatable-runs-and-the-walks-that-end-unsure
status: completed
owner: formscanner
created: 2026-12-09
started: 2026-12-09
completed: 2026-12-09
---

# Repeatable runs, and the walks that end unsure

Makes two runs of `npm run scan` on the same day give the same `forms/`, and takes the walks that end *unsure* or *refused* to the form's final button, or to a stated reason they cannot go further.

## What is wrong or wanted

Terje, 2026-12-09: "a, close it and make the new plan", on closing [PLAN-formscanner-the-script-that-reads-every-field-of-every-form](PLAN-formscanner-the-script-that-reads-every-field-of-every-form.md). That plan built formscanner and made the first full run (commit `0b8f932`). One of its acceptance criteria was not met, and 10 of its 32 walks did not end where a form ends.

The rules of the [investigation](INVESTIGATE-how-does-formscanner-read-every-field-of-every-form-in-input.md) stand as they are: D14–D17 (open every step, test values only where a step will not open otherwise) and D16 (never a final submit, payment, BankID, bank, login or CAPTCHA). Nothing in this plan loosens them.

### 1. Runs are not repeatable

Measured on 2026-12-09: ServiceNow *varsle* read 45 fields in one walk and 34 in the next; the blood donor quiz reached its 11th step in one run and ended *unsure* in another; one of three Webinargeek courses ended *unsure* where the other two reached *Bekreft registrering*. Not yet measured: which forms vary, and in what. Likely causes, none shown yet: fixed waits (`FORMSCANNER_SETTLE_MS`, 2.5 s) that a slow page outruns; trying choices in an order that leaves the page in another state; the key that tells one field from another (`walker.ts`, `keyOf`) shifting with a label the page changes as it draws.

### 2. The walks that ended unsure or refused (first full run, `forms/` at `0b8f932`)

| Form | Where it ended | What is known |
|---|---|---|
| Microsoft Forms × 4 (`…a8f52aaf`, `…cd5fc660`, `…42ac3fb7`, `…eeeb64a7`) | step 1, no way on found / no controls | The page has no `<form>`; *Neste* and *Send* stand outside the area the button search takes. The definitions already hold every question and branch, so no field is lost; the walk adds the label as seen |
| ICRC (`nor.reach.icrc.org`) | step 1, no way on found | 44 fields read from the page; why its send button is outside the area is not looked at |
| `hent-hjemme` | step 1, no way on found | The form is in a frame (`tekstil.rodekors.no`); the button search looks only in the main page |
| Blood donor | *unsure* in the full run; the 11th step in an earlier one | Its last step is a link (*REGISTRER DEG SOM BLODGIVER!*) to the blood bank's own registration; links are not taken as ways on |
| Webinargeek *psykososialt førstehjelpskurs* | step 3, nothing left to fill | The other two courses, built alike, reached *Bekreft registrering*: likely timing (section 1) |
| eqtiming | step 2, no controls | *Meld på* sends `POST /ajax/` (a basket, it seems); what the page shows after is not read |
| ServiceNow *Ferie for alle* | step 2, test values refused | Blocked by two drop-downs drawn by script (*Alder*, *Bydel*) and a family member's *Fornavn* with no id or name; the page said so (`walk-stop.aria.yaml`). Sections 3–4 are read from the page, not walked |

## Phase 1: measure

- [x] 1.1 `npm run diff`: what changed in `forms/` against the last commit, field by field (added, gone, changed label, type, required, choices, step, condition), apart from when the forms were read
- [x] 1.2 Two full runs on one day, the second after the first is committed or set aside; `npm run diff` between them, written into this plan: which forms vary, in what, and the cause where it shows

### What phase 1 measured (2026-12-09)

Two full runs on one day with the same code (B, then C), each compared with the one before by `npm run diff`; B also with the committed `forms/` (`0b8f932`, run that afternoon):

- **C against B: 31 of 32 forms the same.** **B against the commit: 31 of 32 the same.**
- **The one that differs, both times: ServiceNow *varsle*, one field.** *When did the incident take place?* is filled in by the page with the time it is opened, and the page labels the box with that value (`aria-labelledby`), not with the question: so the field's label and name are a new timestamp each run (`felt_09_december_2026_17_56_07_wednesday` → `…18_15_27…`).
- **The 45 → 34 fields on *varsle* noted when this plan was made came from runs with different code** (the walker changed between them), not from a run repeated. With the code unchanged, it does not recur.

So the walks are, as measured, repeatable already; what drifts is a label that is a value. 2.1 and 2.2 are kept as guards, smaller than planned; 2.3 is the fix that matters.

## Phase 2: repeatable walks

- [x] 2.1 Waits that follow the page, not the clock: a step is settled when the network is quiet and the page has stopped changing for a while (a mutation observer), with the fixed wait as the upper bound
- [x] 2.2 The same order every run: choices tried in the page's order, and the page brought back to the first choice before the walk goes on, checked to be so
- [x] 2.3 A field's identity that does not drift: the key built from the field id where there is one, and from the label only as it is once the page has settled
- [x] 2.4 What still varies after 2.1–2.3 is written into `not-read.md` for that form, with what varied

## Phase 3: the walks that end unsure

- [x] 3.1 Microsoft Forms: the button search finds *Neste* and *Send* (the form's own buttons, by their place in the page), so the walk ends at *Send*, or moves on with *Neste*
- [x] 3.2 Frames: the button search and the walk look into a frame that holds the form's controls (`hent-hjemme`)
- [x] 3.3 A link in the form's area whose words are a final submit ends the walk as one, not followed (the blood donor's last step); the link's address is written down
- [x] 3.4 ICRC: why its send button is not found, and the fix
- [x] 3.5 eqtiming: what shows after *Meld på*; read it, or write down why it cannot be (a login, a basket that wants payment)
- [x] 3.6 ServiceNow *Ferie for alle*: the drop-downs drawn by script are chosen from (open, pick the first real option), and a field with no id or name is found by its place, so the walk goes on to sections 3–4 or stops with the reason the page gives
- [x] 3.7 Each of these with a test on a saved page or a small local one, offline

### What phase 3 did (2026-12-09)

Walks ending at the form's final button: 22 → 29 of 32. The causes, each with an offline test:

- **A modal popup with no field taken for the form** (ICRC's language menu; Microsoft Forms' drop-down popups): a dialog must hold one of the form's fields.
- **Inputs drawn invisibly, their label standing in** (the blood donor quiz's answer buttons): any input is shown when its label is. This had stopped the quiz at step 1.
- **The way on hidden by a nearer button** (Microsoft Forms' *Fjern valg*): the area widens until a button that may be the way on is in view, up to eight levels, then the page's `main`.
- **Microsoft Forms' drop-down drawn as a button** (`aria-haspopup="listbox"`): read as a field.
- **Frames** (`hent-hjemme`): buttons and clicks reach into the frame; it ends at *Fortsett med* (Vipps, for the pick-up).
- **A final link on a step with no field** (the blood donor's *REGISTRER DEG SOM BLODGIVER!*): ends the walk, its address written down, not followed.
- **A definition fetch that fails** (`ECONNRESET` once): retried, and the visit goes on without it.

Left, each with its reason written into `not-read.md` (box 3.5, 3.6): ServiceNow *Ferie for alle* (select2 drop-downs that do not take a choice made by script, not even through jQuery); one Webinargeek course (a date step of unnamed custom radios); eqtiming (the basket link appears only after a reload). `FORMSCANNER_DEBUG=1` prints what the button search sees at each step.

## Phase 4: the run that shows it

- [x] 4.1 Two full runs on one day after phases 2–3; `npm run diff` between them
- [x] 4.2 `output/README.md`, `not-read.md` and `priority.md` say what changed
- [x] 4.3 Terje reads the result before anything is committed

## Acceptance Criteria

- [x] Two full runs on one day give the same `forms/` files, apart from when they were read, or `not-read.md` names each form that varies and in what
- [x] Every walk ends at the form's final button, at a stop of D16, or with a reason in `not-read.md` that names what the page did; no walk ends *unsure* without one
- [x] The safety record of the first run holds: no final submit pressed, no page past a payment, BankID, a bank, a login or a CAPTCHA, no request carrying a test value
- [x] `npm test` passes without the network
- [x] `urb plan check` says nothing is out of place

## How it ended

Done 2026-12-09: two full runs on one day gave the same forms/ for all 32 forms; 28 walks end at the form's final button, the rest with the page's reason in not-read.md; the safety record held. Closed on Terje's word: commit, and close the plan.

## Closed

2026-12-09. Every box ticked, every acceptance criterion met. Carried by the commit that closes this plan, after `92d75d7` (phases 1–2) and `f41ddda` (phase 3), on `main`, not pushed; there are no releases. Documentation updated: `output/README.md`, `priority.md`. What is left is in `priority.md` under "Known faults with no plan": ServiceNow *Ferie for alle*'s select2 drop-downs, one Webinargeek date step, eqtiming's basket link, and the Webinargeek course that has taken place.
