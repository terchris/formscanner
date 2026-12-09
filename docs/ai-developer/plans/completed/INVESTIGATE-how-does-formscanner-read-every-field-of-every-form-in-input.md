---
schema: urb-plan/1
kind: investigation
ref: how-does-formscanner-read-every-field-of-every-form-in-input
status: completed
owner: formscanner
created: 2026-12-09
stage: checked
stage_since: 2026-12-09
completed: 2026-12-09
---

# How does formscanner read every field of every form in input/forms.csv, the same way on every run

How to get, for each of the 32 forms in `input/forms.csv`, every field with its label, type, whether it is required, its choices and the condition it shows on, in one shape, by a run that can be repeated when a form changes.

**Raised:** Terje, 2026-12-09, through [`docs/briefing.md`](../../../briefing.md) (written for him from the rkdotno project's work, Red Cross Norway): the new rodekors.no sends every form to an API in the organisation's API gateway, and those APIs cannot be written without "every field every form uses today". Nobody has that list.

Rewritten from the notes on 2026-12-09, at Terje's word ("move the investigation to rewritten"). Every finding of the notes is kept below; the questions Q1–Q11 are answered and stand as decisions D1–D13.

## 1. Decided

Terje, 2026-12-09. His words in quotes; where he chose from options formscanner put to him, the option's label is quoted.

| | Decision | Was |
|---|---|---|
| **D1** | **"this repo"**: the result is kept in this repository, not copied into the rkdotno project or Mimer. | Q1 |
| **D2** | **"just read what is open"**: the ServiceNow forms are read as far as they show without a login. Nothing more, and the owner is not asked for the rest. | Q2 |
| **D3** | ~~**"ok"**, confirmed as **"Yes, mark first"**: fields behind a condition or a later step are marked *has conditions* in the first version and opened later where it matters. D9 is the exception.~~ **Overtaken by D17**, 2026-12-09. | Q3 |
| **D4** | **"on this machine (tecmacwork)"**: formscanner runs on Terje's laptop, by hand. | Q4 |
| **D5** | **"typescript"**: the script is TypeScript (with Playwright). | Q5 |
| **D6** | Asked back ("?"), then **"JSON Schema, ours"**: a JSON Schema in `output/schema/`; formscanner owns the field names, and each field also keeps the form's own id or name, so rkdotno can map from either. | Q6 |
| **D7** | Asked back ("?"), then **"Browser-like name"**: for Webinargeek only, the page is read with a normal browser's client name, still read only and nothing submitted; the snapshot is then enough. An exception to "a plain client name", for this one site. | Q7 |
| **D8** | **"Yes, follow one link"**: from a landing page to its form (ServiceNow *varsle*, eqtiming *Blodomløpet*), one ordinary link is followed. It stops at a login. | Q8 |
| **D9** | **"Yes, now"**: on the rodekors.no giving and membership pages, *Gi med Vipps* / *Gi med AvtaleGiro* is clicked in the first version to see the fields behind it. Nothing is filled in or submitted, and the read stops before anything leaves for Vipps or a bank. (formscanner had suggested *later*.) | Q9 |
| **D9a** | Added to D9, 2026-12-09, after the gap check (section 7, item 10): **"there is no transfer of money done so you can open the form so that you see all fields."** Terje's word that the click on *Gi med Vipps* / *AvtaleGiro* moves no money; the probe's block on every request other than a GET is lifted for opening these steps. | D9 |
| **D14** | **"do what is needed to get all fields"** (2026-12-09). Where its limit lies is Q13–Q15. | Q12 |
| **D15** | **"Also type test values"**: to get every field, formscanner chooses options, clicks *Neste* / *Next* / *Gi med Vipps*, and where a step will not open otherwise, types made-up test values. (formscanner had suggested choosing and clicking without typing.) | Q13 |
| **D16** | **Always stop at**: **"The final submit"** (never *Send*, *Registrer*, *Submit*, *Fullfør* or a last-step button); **"Vipps, BankID, a bank"** (stop when the page goes there, and keep the fields seen until then); **"A login or CAPTCHA"** (never sign in, never solve one). | Q14 |
| **D17** | **"Every form"**: D14 holds for every form, not only the giving pages; conditions and steps are opened in the first version, within D15 and D16. D3 is overtaken. | Q15 |
| **D18** | **"Yes, update the rules"**: the read-only line in `CLAUDE.md`, `AGENTS.md` and `project.md` is rewritten to say what D15–D17 allow and what D16 keeps as never. The briefing is left as written: it is the rkdotno project's account of 2026-12-08. | Q16 |
| **D10** | **"Scrub and commit"**: `output/pages/` is committed, with every token replaced by a fixed marker before it is written; a check refuses a page with anything token-like left. Until the scrubber exists, `output/` stays in `.gitignore`. | Q10 |
| **D11** | **"Add rendered HTML"**: `output/pages/<id>/` also holds the HTML after scripts ran, taken in the same visit. | Q11 |
| **D12** | **The pages as read are part of the deliverable**: "we need to define these as a folder that is part of the deliverable". Made by [PLAN-output-pages-the-pages-as-read-part-of-the-deliverable](PLAN-output-pages-the-pages-as-read-part-of-the-deliverable.md), closed 2026-12-09. | — |
| **D13** | **The layout of `output/`**: "yes, go ahead with step 1, forms/ is fine". What was read is kept apart from what was made from it: `pages/<id>/` (raw HTML, rendered HTML, accessibility snapshot, the platform's definition); `runs/<date>.json` (how one run went); `forms/<id>.json` (one file per FormURL in the schema's shape, committed); `overview.csv` (forms across, fields down); `not-read.md` (what could not be read, and why); `schema/`. `pages/` and `runs/` exist; the rest is made by the plan that builds the script, which also narrows `.gitignore` so that `forms/` is committed. | — |

## 2. Questions to answer

- ~~**[Q12]** raised by the gap check (section 7, item 10): if opening *Gi med Vipps* / *AvtaleGiro* (D9) needs a request other than a GET, stop and record it as not read? Suggested: yes.~~ Answered: D9a, D14.

## 3. What is true today

### What must come back

Told by the briefing (2026-12-08), with D12 and D13:

- **One file per FormURL**, checked against the schema: the URL, the rows it came from, the platform, when and how it was read (definition or snapshot), and every field with its id or name, Norwegian label, type, whether required, choices, length limit, the condition it shows on and its step.
- **The hidden fields** each form sends by itself.
- **One overview**, forms across and fields down.
- **What could not be read**, per form, and why.
- **The pages as read** (D12).
- Not formscanner's: mapping the fields to APIs and CRM fields. That is the rkdotno project's work.

### The rules for reading

From the briefing, with Terje's exceptions:

- ~~Read only. Never submit a form, never fill one in, never get past a login or a CAPTCHA. Opening a choice or a step to see what it shows is allowed; following one link to a form (D8) and clicking *Gi med Vipps / AvtaleGiro* (D9) are such openings.~~ Overtaken 2026-12-09 by D14–D17:
- **Never** press a form's final submit, go on to Vipps, BankID or a bank, sign in, or solve a CAPTCHA (D16).
- **Allowed, to see every field of every form** (D14, D17): following one link to the form (D8), choosing options, clicking *Neste* / *Next* / *Gi med Vipps* / *AvtaleGiro* (D9, D9a), and typing made-up test values where a step will not open otherwise (D15).
- Each URL once per run, slowly, with a plain client name. Exception: Webinargeek (D7).
- A form's fields are not personal data. Nothing a person has sent is read or kept.
- Screenshots, if any, are kept out of git.

### The input

Counted by urb-agents-maintainer in `input/forms.csv`, 2026-12-09; recounted by formscanner from the file the same day, with the same figures. (~~the probe pass of the same day agrees~~: withdrawn 2026-12-09 by the gap check; the probe pass did not count hosts.)

- 36 rows, 32 different FormURLs, none empty. Four come twice: `mittrodekors.no/innmelding/`, `mittrodekors.no/kontaktoss/`, `rodekors.no/stott-arbeidet/meld-deg-pa-nyhetsbrev/`, and one `pub.dialogapi.no` newsletter. Five rows have no `Lenke (rk.no)`.
- Rows by host: `www.rodekors.no` 14, `www.mittrodekors.no` 4, `pub.dialogapi.no` 4, `forms.cloud.microsoft` 3, `rodekors.webinargeek.com` 3, `forms.office.com` 2, `rodekors.service-now.com` 2, and one each `nor.reach.icrc.org`, `folkerett.typeform.com`, a HubSpot site (`*.hs-sites-eu1.com`), `signup.eqtiming.com`.
- Told by the briefing: two rows are not simple forms, by the workbook's own note: blood donor registration (`gi-blod/bli-blodgiver`) and *Blodomløpet* (eqtiming.com, an external booking system); read if easy, and mark. And `mittrodekors.no/innmelding` is the volunteer form but is also given for the newsletter *Agenda* (Sogn og Fjordane): probably a mistake in the workbook; report it, do not correct it.

### What the forms are, platform by platform

From the read-only pass of 2026-12-09, on Terje's word "start 2" (the details of the pass are at the end of this section). Where the briefing of 2026-12-08 said the same, it is noted.

- **No form asked for a login.** All 32 FormURLs answered 200. "Asked for a login" was judged by a password field in any frame or `login`/`signin`/`sso` in the final address; a login link on the page (eqtiming) is not counted.
- **rodekors.no, Episerver Forms**: fields in the plain HTML (`__field_<id>` with labels), as the briefing said. The marker was found on four pages: the sosial-resept link (it redirects to `…/sosial-resept/frivillig-s…`), `testamentariske-gaver`, `meld-deg-pa-nyhetsbrev`, `sentrene`.
- **rodekors.no, script-built (Fundy and newer)**: the briefing counted seven. They draw in the page itself, not in an iframe; the iframes on rodekors.no are the cookie banner (cookieinformation), YouTube, and once `tekstil.rodekors.no` (on `hent-hjemme`, one field). The giving and membership pages (`rode-kors-giver`, `nodhjelp-til-sudan`, `bli-medlem` and like them) show only an amount (radios plus *Valgfritt beløp*) and the buttons *Gi med Vipps* / *Gi med AvtaleGiro*; the person's fields come after that button (D9). The briefing names the seven: giver, emergency aid, membership, company donation, leads, business newsletter, clothes pick-up.
- **rodekors.no, two forms in neither group** (found by the gap check, read in the raw HTML of 2026-12-09):
  - `bli-medlem/medlem-giro` (12): a server-built form `#join`, posting to `/bli-medlem/velkommen-som-medlem/`, its fields in the plain HTML with names (`Member.FirstName` …) and *required* in `data-val-required`. Not Episerver Forms.
  - `gi-blod/bli-blodgiver` (30): a form `#_jsDonateForm` with `data-steps="10"`, its inputs in the plain HTML: a ten-step form.
- **mittrodekors.no** (two forms) and **nor.reach.icrc.org** (the tracing service): fields in the plain HTML, as the briefing said.
- **pub.dialogapi.no** (three newsletters): fields readable (email, mobile, first and last name). reCAPTCHA (two forms) or hCaptcha (Ukeposten) sits on the submit, not before the fields, so reading is not blocked.
- **Microsoft Forms** (five: three `forms.cloud.microsoft`, two `forms.office.com`):
  - The definition answers without sign-in. The briefing found it; on 2026-12-09 form 02's `prefetchFormUrl` (`…/formapi/api/<tenant>/users/<user>/light/runtimeForms('<id>')?$expand=questions($expand=choices)`) gave JSON with all 11 questions, type and *required*, where the page showed only the first section. The choices are not in the `choices` list (empty) but in `questionInfo`, a JSON string (`"Choices":[{"Description":"Akershus"},…]`). **Undocumented, may change.**
  - The `prefetchFormUrl` marker was in form 02's raw page only.
  - Form 26 branches (*Er du frivillig i Røde Kors Hjelpekorps?* → *Neste*), so a snapshot alone misses most of it.
  - Microsoft Forms draws a choice as a button, not an `<input>`: form 02 counted 0 inputs while showing a required *Fylke*.
  - ~~`forms.cloud.microsoft/e/fUNXpe782H` redirects to a form whose id is not the one in the workbook~~: withdrawn 2026-12-09 by the gap check; the workbook gives only the short link, no id. The short link redirects to the form id `…rwmD2VoX6ZJu…`. That same id appears in form 26's raw page too, in an `embed?url=` address; why is not known.
- **HubSpot** (one): `portalId` and `formId` are in the page. `forms.hsforms.com/embed/v3/form/<portalId>/<formId>/json` redirects (307) to `forms-eu1.hsforms.com/…/json`, which answers with the definition: `firstname`, `lastname`, `email`, all required. The consent checkbox the page shows is not among those fields; it is in the definition's `legalConsentOptions` (seen by the gap check).
- **Typeform** (one): `"fields":[…]` is in the page, as the briefing said. Rendered: first name and email, then *Hvilket trinn underviser du på*, six choices.
- **ServiceNow**: *Ferie for alle* shows its form openly (radio groups, 94 inputs rendered). *varsle* is a landing page (*Varsling*, *I want to report non-compliance…*); the form is one link further (D8). Its 40 raw inputs are page templates, not rendered.
- **Webinargeek** (three courses): no form drawn. The page answered *Browser Update Required* to the plain client name, so the registration never appeared (D7).
- **eqtiming** (*Blodomløpet*): an event page with *Min side* and a login link; no sign-up fields rendered. The sign-up is further in (D8).

### What the pass showed about how to read

- **Counting `<input>` tags is the wrong measure.** ~~Every rodekors.no page carries the cookie banner (4 checkboxes), *Fant du det du lette etter?* (2 radios) and the search box: that is the "5 raw / 9 rendered" seen on most of them.~~ Withdrawn 2026-12-09 by the gap check: not shown, and the sum did not add up. Measured in form 09's raw page: the 5 are a spam trap (`hpot`, *Spamfilter. Ikke fyll ut dette feltet*), the two *Fant du det du lette etter?* radios, its comment box and the search box. The 4 more when rendered are the cookie banner's checkboxes. The giving form's own controls (three amount radios, *Valgfritt beløp*), which the snapshot shows, are not among the 9 the DOM count found; likely drawn in a shadow DOM (not established). And Microsoft Forms has no `<input>` for a choice. The fields must be taken from the accessibility snapshot inside the form's own region, with site chrome left out, or from the platform's definition.
- ~~**21 of the 32 raw pages hold a session or form token**~~: withdrawn 2026-12-09 by the gap check; the first `grep` also matched `nonce=`. Recounted by the gap check on the same pages: **14 of the 32 hold a session or form token** (`g_ck` on ServiceNow, CSRF on Webinargeek and eqtiming, `antiForgeryToken` on Microsoft Forms, `__RequestVerificationToken` on Episerver and others): forms 01, 02, 04, 05, 06, 07, 08, 15, 23, 24, 25, 29, 31, 32. **7 more** (03, 19, 21, 22, 26, 27, 28) hold only a script `nonce`, which changes on every load but is not a credential. D10 holds either way.

### Tools

Told by the briefing (2026-12-08), not checked again:

- No tool takes a list of form URLs and returns each form's fields with labels across platforms.
- Playwright's accessibility snapshot gives every field with the label a person sees.
- Katana (`-headless -form-extraction`) lists form elements as JSONL but without labels: useful as a count check.
- Stagehand uses a language model per form and varies from run to run: not a source to rely on.

### The pass of 2026-12-09

Each of the 32 FormURLs visited once with headless Chromium (Playwright 1.57, a scratch install outside the repository), client name `formscanner/0.1 (read-only)`, 8 s apart; every non-GET request aborted; nothing clicked or typed. Then one GET each to form 02's Microsoft Forms definition and the HubSpot definition (and the one redirect before it). What it kept is in `output/pages/` and `output/runs/2026-12-09.json` (D12, D13). The probe script was a scratch tool and is not in the repository.

## 4. Not established

- **The fields behind *Gi med Vipps* / *AvtaleGiro***: not opened yet (D9 says to). Whether that click stays on rodekors.no or goes to Vipps at once is not known.
- **How to get the Microsoft Forms definition for the four forms whose page has no `prefetchFormUrl`.** Not tried. Whether the address can be built from the form id, and what the tenant and user parts are, rests on the one case of form 02.
- **Whether Webinargeek shows its form to a browser-like client name.** The refusal may come from the headless browser, not only the name. Not tried.
- **Whether the ServiceNow *varsle* form and the eqtiming sign-up need a login** once their link is followed. Not tried.
- **Whether the seven script-built rodekors.no forms are all one kind (Fundy)**, and how many fields each has. The count of seven is the briefing's.
- **Which hidden fields are tokens and which carry meaning.** The deliverable asks for the hidden fields a form sends, and many hidden fields are tokens. Not sorted.
- **How a form's own region is told apart from site chrome** on each platform. Seen for rodekors.no (cookie banner, feedback question, search); not worked out as a rule.
- **Whether `runs/2026-12-09.json` holds anything token-like.** It holds frame URLs, which carry site keys and ids. Not checked; it is git-ignored with the rest of `output/`.
- **Every finding rests on one visit** on one day. A form that changes, or that answers differently by time or load, has not been seen.

## 5. Options

### A. One way for every form: the accessibility snapshot

- For: one reader, one code path; it is what a person sees, with the Norwegian label.
- Against: misses branches and later steps (Microsoft Forms form 26); gives no field ids or names, which D6 wants kept; site chrome must be cut away per platform.

### B. The platform's own definition where there is one, the snapshot for the rest (the briefing's way)

- For: exact where it exists, with ids, *required*, choices and conditions (Microsoft Forms, HubSpot, Typeform); the snapshot covers the rest.
- Against: two kinds of reader writing one shape; the Microsoft Forms address is undocumented and may change.

### C. As B, plus reading the plain HTML where the fields are in it (Episerver, mittrodekors.no, dialogapi, ICRC)

- For: gives the form's own ids and names and the hidden fields, which the snapshot does not; the raw HTML is kept anyway (D12).
- Against: a third reader. The HTML and the snapshot have to be matched field by field.

## 6. Recommendation

**C.** For every form, one visit takes the raw HTML, the rendered HTML and the accessibility snapshot (D11); then:

1. a definition reader for Microsoft Forms, HubSpot and Typeform;
2. an HTML reader for the forms whose fields are in the HTML, giving ids, names and hidden fields;
3. the snapshot, cut to the form's region, giving the label a person sees for every form, and the only source for the script-built forms and Webinargeek;
4. a step walker (D14–D17): it chooses options, clicks *Neste* / *Next* / *Gi med Vipps*, types the fixed test values where a step needs them, and takes a snapshot at every step, until a final submit, Vipps, BankID, a bank, a login or a CAPTCHA (D16). Each field records the step it was on and the choice that showed it.

Each field records which source it came from. Where two sources disagree, both are kept and the form goes in `not-read.md` as "sources disagree". Hidden fields are recorded by name; the value is kept only when it is not token-like.

## 7. Gap check

**2026-12-09, by formscanner, the author**, on Terje's word "move it to checked and do the gap check". Read against the saved data in `output/`, the briefing, `input/forms.csv`, and what Terje asked. No second agent: Terje did not ask for one.

### Corrected in the text above (each wrong finding kept, struck through, the right one beside it)

1. **A figure stated as exact was wrong** (fault 6): "21 of 32 pages hold a token". The `grep` behind it also matched `nonce=`. It is 14 with a session or form token, and 7 with only a nonce. `output/README.md` carried the 21; corrected there. `project.md`, `output/README.md`, `.gitignore` and `priority.md` also still named Q6, Q10, Q11 as open; now D6, D10, D11.
2. **Stated, not shown** (fault 7): "the probe pass agrees" with the host counts. The pass counted no hosts. Recounted now; the figures stand.
3. **Stated, not shown** (fault 7), and the sum did not add up: "cookie banner, feedback, search: that is the 5 raw / 9 rendered". Measured; the true make-up is written in. It showed a spam trap and that the giving form's controls are not in the DOM count (likely shadow DOM).
4. **A word for two things** (fault 3): "a form whose id is not the one in the workbook". The workbook has no id there. Rewritten.
5. **Stated, not shown**: the HubSpot consent "sits elsewhere in the definition". Looked: `legalConsentOptions`. And for Microsoft Forms, the choices are in `questionInfo`, not in `choices`: a reader that took `choices` would have found none.

### Gaps: the document did not cover

6. **Two of the 13 rodekors.no forms were in no group** (fault 9, the hard cases): `medlem-giro` (a server-built form, fields and *required* in the HTML) and `bli-blodgiver` (a ten-step form, `data-steps="10"`). Now described. Option C's HTML reader must take them, and `bli-blodgiver`'s ten steps meet D3.
7. **The spam trap `hpot`** is an `<input>` a person never sees. It must not be listed as a field of the form, nor as a hidden field it sends. Every page on rodekors.no has it.
8. **Shadow DOM.** If the script-built rodekors.no forms draw in a shadow DOM (likely, item 3), the rendered HTML of D11 will not hold their fields either, unless it is taken with the shadow roots. And their field ids, which D6 wants kept, may only be reachable there.
9. **Length limits.** The deliverable asks for each field's length limit. The snapshot does not give it; the HTML (`maxlength`, `data-val-length`) and the definitions do. For a form read only by snapshot, the limit will be missing, and `not-read.md` should say so.

### A conflict between decisions and the rules

10. **D9 against "never submit".** Clicking *Gi med Vipps* / *AvtaleGiro* may send a request that starts a payment or an agreement in the donation system before any field shows: a side effect, not a reading. In the pass, every non-GET request was aborted. Unless Terje says otherwise, the build keeps that: if opening the step needs anything but a GET, the step is not opened and the form goes in `not-read.md` with that reason. → **Q12.**

### Words

11. **"id" is used for three things** (fault 3): the folder number `01`–`32`, the platform's form id (Microsoft Forms, HubSpot), and a field's id. From here on: **form number** for `01`–`32`, **platform form id**, **field id**.

### Rests on one case

12. **The Microsoft Forms definition** was fetched for form 02 only; branching (form 26) in the definition is not seen.
13. **D7 assumes the client name is the cause** of Webinargeek's refusal. It may be the headless browser. If a browser-like name is not enough, D7 does not reach the form, and the case goes in `not-read.md`.
14. **One visit, one day, one machine** (fault 8): every finding of section 3.

### Checked and found sound

- D1–D13 against each other: no contradiction apart from item 10. D3 and D9 are consistent: D9 is named as D3's exception.
- The labels: Q1–Q11 each used once and retired into D1–D13; no D used twice.
- Section 3 against `output/`: the platform facts that remain match the saved pages and definitions.
- Option C against the corrected facts: it still fits, and items 6–9 make the HTML reader more needed, not less.

### Questions the check raised

- **[Q12]** D9's click: if opening *Gi med Vipps* / *AvtaleGiro* needs a request other than a GET, stop and record it as not read? Suggested: yes. **Answered** by D9a and D14, and Q13–Q16 that followed (D15–D18).

### Re-check, 2026-12-09, of what D9a and D14–D18 changed

The investigation went back to *rewritten* when they were added, as the rules say. Read again against each other, the rules for reading, and the rule files:

15. **D3 against D17**: contradicted; D3 is marked overtaken, and the rules for reading in section 3 are rewritten. Sound now.
16. **D16 against D9a**: no conflict. D9a says the click moves no money; D16 still stops the walk where the page goes to Vipps, BankID or a bank.
17. **The rule files** said "read only" and "never fill one in": `CLAUDE.md`, `AGENTS.md`, `project.md` rewritten (D18). `docs/briefing.md` still says it, by D18 on purpose: it is a record of 2026-12-08, and `project.md` says it is overtaken.
18. **A gap D15 opens: test values may land in Red Cross systems.** A form may save a draft or a pending record when *Neste* is clicked (ServiceNow, the donation system behind *Gi med Vipps*, the ten steps of `bli-blodgiver`), with formscanner's test values in it. Terje chose D15 with this said. For the plan: the test values are fixed and plainly fake (a name such as *Formscanner Test*, an e-mail address at the reserved domain `example.invalid`, never a real person's address or number); each run records in `runs/<date>.json` which forms got typed input and which requests left the browser, so the forms' owners can find and remove anything saved.
19. **A gap: a field that checks its value against a register** (a postcode, a phone number, a national identity number) may refuse a fake value, and the step behind it will not open. Not seen; the plan records such a stop in `not-read.md`.
20. **The recommendation (section 6)** had no part that walks steps; item 4 added.
21. **Sound:** "each URL once per run" still holds: the walk is one visit per FormURL. "Nothing a person has sent is read or kept" still holds: the values are formscanner's own.

## 8. Next steps

| Who | What |
|---|---|
| Terje | says the word to move it to *checked* again; says whether a second agent should check too |
| Terje | asks for the plan |
| formscanner | drafts the plan that builds the script: TypeScript and Playwright on this machine (D4, D5), the schema (D6), the scrubber (D10), and `forms/`, `overview.csv`, `not-read.md` (D13) |

## How it ended

The plan made from it has shipped: PLAN-formscanner-the-script-that-reads-every-field-of-every-form, closed 2026-12-09 (commit 0b8f932). What it left open is taken on by PLAN-repeatable-runs-and-the-walks-that-end-unsure. Closed on Terje's word: close the investigation.

## Closed

2026-12-09, on Terje's word "close the investigation". The plan made from it, [PLAN-formscanner-the-script-that-reads-every-field-of-every-form](PLAN-formscanner-the-script-that-reads-every-field-of-every-form.md), has shipped (commit `0b8f932`); what it left open is [PLAN-repeatable-runs-and-the-walks-that-end-unsure](../backlog/PLAN-repeatable-runs-and-the-walks-that-end-unsure.md). Its questions are all decided (D1–D18). Documentation: `project.md` points here.
