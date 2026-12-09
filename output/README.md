# output/

What formscanner gives back. Part of the deliverable ([`project.md`](../docs/ai-developer/project.md), Output). Made by `npm run scan`.

**In git, except `log/`.** Every page is written with its session and form tokens and script nonces replaced by `[TOKEN]` and `[NONCE]` (D10 in the investigation); a page with anything token-like left is refused, not written, and `npm test` (`test/output-clean.test.ts`) checks every file under `pages/` and `runs/` again. On 2026-12-09, 14 of the 32 forms' raw pages held a token and 7 more a nonce.

## The layout

What was read is kept apart from what was made from it (Terje, 2026-12-09).

| Path | What it is | There yet |
|---|---|---|
| `pages/<key>/` | what was read: the pages and the platforms' own definitions | yes |
| `runs/<time>.json` | what one run did, form by form | yes |
| `log/<time>.log` | what a run printed, for a person to read; **never in git** | yes |
| `forms/<key>.json` | what was made: one file per FormURL, every field in the shape the schema gives | yes |
| `overview.csv` | forms across, fields down: `R` required, `x` present; the fields most forms share come first | yes |
| `not-read.md` | what could not be read, per form, and why; and remarks (unlabelled fields, sources that disagree, the workbook's own notes) | yes |
| `schema/form.schema.json` | the JSON Schema `forms/*.json` is checked against (D6); `npm run check` | yes |

`<key>` is the **form key**: the host and the whole path of the FormURL, made safe for a file name, plus 8 hex of a hash when the query picks the form (`forms.office.com--pages-responsepage.aspx--42ac3fb7`). It depends on the FormURL alone, so a new row in `input/forms.csv` renames nothing. `npm run scan -- --list` lists them. `<time>` is when the run began, in UTC; a run's record and its log share it.

## pages/

One folder per FormURL, rewritten by each visit.

| File | What it is |
|---|---|
| `index.csv` | `key`, `FormURL`, `rows` (line numbers in `input/forms.csv`, header is line 1), `Lenke (rk.no)` |
| `<key>/raw.html` | the page exactly as the server sent it, before any script ran |
| `<key>/rendered.html` | the page after scripts ran, with its open shadow roots (the giving pages and Webinargeek draw in one) |
| `<key>/aria.yaml` | the accessibility snapshot, frame by frame: every field with the label a person sees |
| `<key>/frame-<n>.html` | a frame of the page that holds form controls, when there is one |
| `<key>/walk.json` | the step walker's reading: fields by step, the choice that showed each, every action (chose, pressed, typed, checked), where the walk ended |
| `<key>/walk-<n>.aria.yaml`, `walk-<n>.html` | each step of the walk as it first showed |
| `<key>/walk-stop.aria.yaml`, `walk-stop.html` | the page when a stopped walk ended: why it stopped is often written on it |
| `<key>/definition.json` | the platform's own definition: Microsoft Forms (`…/formapi/…/light/runtimeForms('<id>')`), HubSpot (`forms-eu1.hsforms.com/embed/v3/form/…/json`), Typeform (`window.rendererData.form`) |

The Microsoft Forms pages name the organisation's tenant id, which is public by design, and is kept. Each Microsoft form's owner's user id names a person and is replaced by `[OWNER]` everywhere, as a token is (Q17 in the plan).

## runs/

One JSON file per run: for each form, when it was visited and with what client name, status, redirects, final address, platform, the one link followed (D8), its frames and how many controls each holds, shadow roots, where the definition came from, the files written, how many tokens and nonces were replaced, **every request other than a GET** (stopped during the visit; during the walk, let through and listed, so the forms' owners can find anything a form saved), what was left for the step walker, and errors. Addresses are recorded without their query.

`2026-12-09.json` is the probe pass made before the script existed (one visit per form, nothing clicked): it has the older shape, and its folders were then numbered `01`–`32`.

## forms/

One JSON file per FormURL, made from everything saved for it: the definition, the HTML, the snapshot and the walk, merged. The definition is the base where there is one (it is exact); otherwise the HTML. Each field says which sources saw it (`seenBy`), and where two sources say different things, both are kept (`disagreements`). `read.walk` says how the walk ended; `notRead` what was not read. A hidden field's value is kept only when it is not a token.

## How it is made

| Command | What it does |
|---|---|
| `npm run scan` | visits and walks every form, one at a time, 8 s apart; then writes `forms/`, `overview.csv`, `not-read.md` for all 32 and checks them against the schema |
| `npm run scan -- <key> …` | the same for the forms named; the output is still made for all 32, from what is saved |
| `npm run scan -- --no-walk` | visits only: no clicks, no typing, nothing sent but GETs |
| `npm run output` | remakes the output from the saved pages, with no visit |
| `npm run diff` | what changed in `forms/` against the last commit, field by field (`npm run diff -- <ref or folder>` for another) |
| `npm run scan -- --list` | the forms and their keys |
| `npm run check` | checks `forms/` against the schema |
| `npm test` | the tests, offline |
| `FORMSCANNER_DEBUG=1 npm run scan -- <key>` | prints, at each step of a walk, the controls and the buttons the walker sees |

Headless Chromium through Playwright, client name `formscanner/<version>` (a normal browser's name for Webinargeek only, D7). The rules it reads by are in [`project.md`](../docs/ai-developer/project.md): never a final submit, Vipps, BankID, a bank, a login or a CAPTCHA; test values (`src/walk/testvalues.ts`) only where a step will not open otherwise, and every one typed is in the run record.

**Repeatable.** Two full runs on 2026-12-09, with the same code, gave the same `forms/` for all 32 forms. When a later run differs, `not-read.md` says what changed in that form since the previous run.

**Known limits.** Microsoft Forms' definition has no e-mail or phone type, so those fields are `text`. A field the page does not label is named from its id. Three walks stop before the form's end, each with the page's reason in `not-read.md`: ServiceNow *Ferie for alle* (select2 drop-downs that take no choice made by script), a Webinargeek date step, eqtiming's basket. A webinar that has taken place shows no form (*Dette webinaret er ikke lenger tilgjengelig*), and its file then has no field.
