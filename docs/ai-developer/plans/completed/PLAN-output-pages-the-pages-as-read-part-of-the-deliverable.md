---
schema: urb-plan/1
kind: plan
ref: output-pages-the-pages-as-read-part-of-the-deliverable
status: completed
owner: formscanner
created: 2026-12-09
started: 2026-12-09
completed: 2026-12-09
---

# output/pages: the pages as read, part of the deliverable

Puts the pages from the read-only pass of 2026-12-09 in `output/pages/<form-id>/` in this repository, kept out of git until Q10 is answered.

## What is wrong or wanted

Terje, 2026-12-09: "we need to define these as a folder that is part of the deliverable", and "yes create the output folder as you showed me". The pages from the pass of 2026-12-09 (see the investigation [how does formscanner read every field](../backlog/INVESTIGATE-how-does-formscanner-read-every-field-of-every-form-in-input.md)) exist only in a temporary scratch folder.

21 of the 32 raw pages hold a session or form token, and no token may be committed. So until Q10 in the investigation is answered (tokens replaced by a marker and committed, or kept out of git), `output/` is in `.gitignore`.

The form id is the pass's number, `01` to `32`, in the order the FormURLs first appear in `input/forms.csv`. It is provisional: the plan that builds the script decides the lasting id.

## Phase 1: the folder

- [x] 1.1 `.gitignore` names `output/`, with a line saying why (tokens, Q10)
- [x] 1.2 `output/pages/<NN>/raw.html` (the page as the server sent it) and `aria.yaml` (the accessibility snapshot after scripts ran) for all 32
- [x] 1.3 `output/pages/02/definition.json` (Microsoft Forms) and `output/pages/17/definition.json` (HubSpot)
- [x] 1.4 `output/pages/index.csv`: id, FormURL, the `Lenke (rk.no)` rows it came from; and `output/pages/probe.json`, the pass's counts, frames, redirects and flags
- [x] 1.5 `output/README.md`: what the folder is, how each file was made, that it is ignored by git and why
- [x] 1.6 `project.md`, Output: the pages as read named as part of the deliverable

## Phase 2: the layout of output/

Terje, 2026-12-09: "yes, go ahead with step 1, forms/ is fine". The whole layout is a decision in the investigation; this plan makes only what exists now.

- [x] 2.1 `output/pages/probe.json` moved to `output/runs/2026-12-09.json`: it is about one run, and a later run would overwrite it
- [x] 2.2 `output/README.md` gives the whole layout, and says which parts exist and which wait for the plan that builds the script

## Acceptance Criteria

- [x] `output/pages/` holds 32 folders, each with `raw.html` and `aria.yaml`
- [x] `git status` shows no file under `output/`
- [x] `urb plan check` says nothing is out of place

## How it ended

Done: output/pages/ (32 forms, raw.html + aria.yaml, two definitions, index.csv) and output/runs/2026-12-09.json made from the pass of 2026-12-09; output/ git-ignored until the scrubber (Q10) exists; layout in output/README.md and project.md. Terje looked and said close it, 2026-12-09.

## Closed

2026-12-09. All boxes done. No release carries it: nothing is committed yet (commit on Terje's word). Documentation updated: `output/README.md`, `project.md` (Output), the investigation (decisions on the layout, Q10, Q11).
