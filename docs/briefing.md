# Briefing: formscanner, every field of every form on rodekors.no

Written 2026-12-09 for Terje Christensen, from the work in `dev-workspaces/rkdotno` (the rkdotno project, Red Cross
Norway). It says what formscanner is for, what it gets as input, what it must give back, and what was found before
it was started.

## Why

Red Cross Norway is building a new rodekors.no. Every form on it will send what a person fills in to an API in the
organisation's API gateway (Azure API Management), not straight to a system as today. To write those APIs we must
know **every field every form uses today**: name, label, type, required or not, the choices of a choice field, and
which fields show only on a condition. Nobody has that list. The forms live on about ten different platforms.

formscanner reads each form and writes its fields down, the same way for every form, so that the list can be made
again when a form changes.

## The input: `input/forms.csv`

One row per form, two columns, copied from the project's forms workbook `2606_Skjemabehov_RK.no.xlsx`, sheet
*Skjema (oversikt)* (the copy saved 2026-12-08 12:29), in the sheet's order:

| Column | What it is |
|---|---|
| `Lenke (rk.no)` | The page on rodekors.no where a person finds the form. Empty for a few rows that are a second form of the row above |
| `FormURL` | **The form itself**: where it is filled in. This is what formscanner reads |

36 rows, 32 different FormURLs. Things to know about the rows:

- Four FormURLs come twice: `mittrodekors.no/kontaktoss`, `rodekors.no/stott-arbeidet/meld-deg-pa-nyhetsbrev`, the
  Dialogapi first-aid newsletter, and `mittrodekors.no/innmelding`. Read each once; keep every row it came from.
- `mittrodekors.no/innmelding` is the volunteer form, and is also given for the newsletter *Agenda* (Sogn og
  Fjordane). That second row is probably a mistake in the workbook; report it, do not correct it.
- Two rows are not simple forms, by the workbook's own note: blood donor registration (`gi-blod/bli-blodgiver`, an
  advanced UI) and *Blodomløpet* (eqtiming.com, an external booking system). Read them if it is easy, and mark them.

## What was found before (2026-12-08)

Each FormURL was fetched once with a plain HTTP GET (no browser, nothing submitted):

| Platform | FormURLs | Fields in the plain HTML? |
|---|---|---|
| rodekors.no, Episerver Forms | the wills page, the main newsletter, Sosial resept, Sentrene | **yes**: `__field_<id>` with labels |
| rodekors.no, script-built forms (Fundy and newer) | giver, emergency aid, membership, company donation, leads, business newsletter, clothes pick-up | **no**: only the page's search and feedback fields; the form is drawn by a script |
| mittrodekors.no | volunteer registration, contact | yes |
| pub.dialogapi.no | three newsletters | yes |
| nor.reach.icrc.org | the tracing service | yes |
| rodekors.service-now.com | Ferie for alle application, whistleblowing (*varsle*) | a script-built portal; some steps may need a login |
| Microsoft Forms | five forms | no, but **the page names its own form definition**: `prefetchFormUrl` (`…/formapi/…/light/runtimeForms('<id>')…`). Fetched without sign-in it returned the form as JSON with every question, its type and `required` |
| Typeform | the school newsletter | no, but **the page carries the definition** (`"fields":[…]`) |
| HubSpot | the clothes newsletter | no, but the page names `portalId` and `formId`; HubSpot serves a form's JSON at `forms.hsforms.com/embed/v3/form/<portalId>/<formId>/json` (answered with a redirect; not followed yet) |
| Webinargeek | three courses | no |

Tools that exist were looked for the same day. None takes a list of form URLs and returns each form's fields with
labels across platforms. The parts that do exist:

- **The platforms' own definitions** (Microsoft Forms, Typeform, HubSpot): exact and complete, conditions included.
  The Microsoft Forms address is undocumented and may change.
- **[Playwright](https://playwright.dev/docs/aria-snapshots)**: renders a page and gives its accessibility tree
  (every field with the label a person sees). The base for every other platform.
- **[Katana](https://github.com/projectdiscovery/katana)** (`-headless -form-extraction`): lists every form element of
  a rendered page as JSONL with no code, but without the labels. Useful as a check on the count.
- [Stagehand](https://github.com/browserbase/stagehand): a language model finds the fields. It varies from run to run
  and costs a model call per form: not a source to rely on.

**The suggested way**: the platform's own definition where there is one, Playwright's snapshot for the rest (in every
frame of the page), and one small script that writes both in the same shape. Fields that show only after an answer,
or on a later step, are marked *has conditions* at first, and opened where it matters.

## What formscanner must give back

1. **One file per FormURL**, in one shape, checked against a schema: the URL, the rows it came from, the platform, when
   it was read, how it was read (definition or snapshot), and every field with
   - its id or name as the form has it,
   - its label as shown (Norwegian),
   - its type (text, e-mail, phone, date, number, choice, checkbox, file, hidden),
   - required or not, the choices of a choice field, a length limit if the form has one,
   - the condition it shows on, if any, and the step of a multi-step form.
2. **The hidden fields** the form sends without the person typing them (campaign codes, form ids, the page), as they
   tell where the data goes today.
3. **One overview**: the forms across, the fields down, so that the fields many forms share (name, e-mail, phone,
   address, postal number, consent) stand out from the ones only one form has.
4. **What it could not read**, per form, and why (a login, a CAPTCHA, a step it could not open).

What the fields are then mapped to (the APIs, the CRM fields) is the rkdotno project's work, not formscanner's.

## Rules

- **Read only. Never submit a form**, never fill one in beyond opening a choice or a step to see what it shows, and
  never get past a login or a CAPTCHA.
- Read each URL once per run, slowly, with a plain client name; the forms are public pages.
- A form's fields are not personal data. Nothing a person has sent is read or kept.
- The screenshots, if taken, are kept out of git.

## Open questions (for Terje)

- Where the result goes when it is done: kept here, or copied into the rkdotno project (`dev-workspaces/rkdotno`), or
  into Mimer.
- The ServiceNow forms: read what shows without a login, and ask the owner for the rest?
- Fields behind conditions and steps: marked first and opened later, or opened in the first version?
