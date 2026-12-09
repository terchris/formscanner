// The step walker (phase 5): opens every condition and step of a form, within D15 and D16.
//
// - Every request goes through the stop rules: a page going to payment, BankID or a bank is stopped
//   before it loads, and a request that looks like a submission is stopped whatever was clicked.
//   Other requests are let through (D9a, D14) and written down.
// - It presses only buttons on the NEXT list (stops.ts), and the openers named in openers.ts.
//   A step whose only way on is a final submit ends the walk there.
// - It tries each choice of a radio group or a short select, and writes down what each one shows.
// - It types the test values only when "next" did not move the form, and never into a field
//   formscanner must not type into.
import type { BrowserContext, Locator, Page } from 'playwright';
import { bare, renderedHtml, settle, type RequestNote } from '../visit.ts';
import { readControls, type DomControl } from '../read/dom.ts';
import { readHtml } from '../read/html.ts';
import { normLabel } from '../read/names.ts';
import type { Condition, Field, Reading, Step } from '../types.ts';
import { BRANCHES, type Branch } from './openers.ts';
import { classifyButton, isLoginUrl, looksLikeSubmission, neverType, stopForUrl, type Stop } from './stops.ts';
import { TEST, testValueFor } from './testvalues.ts';

/** Test values distinctive enough to find in a request: the name, the e-mail, the long text. */
const TRACE = [TEST.email, encodeURIComponent(TEST.email), TEST.firstName, TEST.longText.slice(0, 30)];

const MAX_STEPS = 15;
const MAX_CHOICES = 12;
const ACTION_MS = 5_000;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * The buttons of the form's own area, marked with data-formscanner-btn so they can be found again.
 * The area: the <form> most of the form's visible controls sit in, or else the smallest element that
 * holds them all; widened one level at a time, up to four, until it holds a button. Never: links,
 * accordion and menu buttons (aria-expanded, aria-haspopup), anything in nav, header, footer, aside,
 * the cookie banner or the feedback question. Sent as text (tsx's __name helper).
 */
export const FIND_BUTTONS = `((hint) => {
  const roots = [document];
  for (let i = 0; i < roots.length; i++) for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
  const all = sel => roots.flatMap(r => [...r.querySelectorAll(sel)]);
  const up = n => n.parentNode || n.host || null;
  const inside = (outer, el) => { for (let n = el; n; n = up(n)) if (n === outer) return true; return false; };
  const drawn = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0'; };
  const shown = el => drawn(el) || (!!el.labels && [...el.labels].some(drawn));
  const chrome = el => !!(el.closest && (el.closest('nav, header, footer, aside, [role=navigation], [role=banner], [role=contentinfo], [id^=coi], [class*=coi-], [id*=cookie], [class*=cookie]')
    || (el.closest('form') && /duckduckgo|\\/feedback\\//i.test(el.closest('form').getAttribute('action') || ''))));
  const controls = all('input:not([type=hidden]):not([type=button]):not([type=submit]), select, textarea, [role=radio], [role=checkbox], [role=combobox], [role=textbox]')
    .filter(el => shown(el) && !chrome(el) && !/^(hpot|q)$/.test(el.getAttribute('name') || '') && !(el.getAttribute('name') || '').startsWith('feedback'));
  // A control that opens a list (Microsoft Forms' drop-down) is a field, not a button.
  for (const d of all('[aria-haspopup=listbox]')) if (shown(d) && !chrome(d) && !controls.includes(d)) controls.push(d);
  let region = null;
  // An open modal dialog is the form's area when it holds one of the form's shown controls (Webinargeek's
  // second step); a dialog with none, such as ICRC's language menu, is not.
  const dialog = all('dialog[open], [role=dialog][aria-modal=true], [aria-modal=true]')
    .find(d => drawn(d) && !chrome(d) && controls.some(c => inside(d, c)));
  const forms = new Map();
  for (const c of controls) { const f = c.closest('form'); if (f) forms.set(f, (forms.get(f) || 0) + 1); }
  const hinted = hint ? roots.map(r => r.getElementById ? r.getElementById(hint) : null).find(Boolean) : null;
  if (dialog) region = dialog;
  else if (forms.size) region = [...forms.entries()].sort((a, b) => b[1] - a[1])[0][0];
  else if (controls.length) {
    region = controls[0];
    while (region && !controls.every(c => inside(region, c))) region = up(region);
  }
  const candidates = all('button, input[type=button], input[type=submit], [role=button]')
    .filter(b => shown(b) && !chrome(b) && !b.hasAttribute('aria-expanded') && !b.hasAttribute('aria-haspopup') && !b.closest('a[href]'));
  // Widen until a button that may be the way on is in view, not just any button: a question's own
  // "Fjern valg" (Microsoft Forms) must not hide the form's Send.
  const wayOn = b => (b.getAttribute('type') || '').toLowerCase() === 'submit'
    || /neste|next|send|submit|fortsett|continue|videre|registrer|bekreft|lagre|signer|bli medlem|betal|gi med/i.test(b.value || b.innerText || b.getAttribute('aria-label') || '');
  let pick = [];
  for (let level = 0, r = region; r && level <= 8; level++, r = up(r)) {
    pick = candidates.filter(b => inside(r, b));
    if (pick.some(wayOn)) break;
  }
  // Still no way on in view: the page's main region, when the fields are in it.
  const main = all('main, [role=main]').find(m => drawn(m) && (!region || inside(m, region)));
  if (!pick.some(wayOn) && main && (region || !controls.length)) {
    const inMain = candidates.filter(b => inside(main, b));
    if (inMain.some(wayOn)) pick = inMain;
  }
  // A step with no field: the visible marked step (the blood donor quiz), else the opener's area.
  const stepEl = !region ? all('[data-step]').find(s => drawn(s)) : null;
  const area = region || stepEl || (hinted && shown(hinted) ? hinted : null);
  if (!region && area) pick = candidates.filter(b => inside(area, b));
  else if (!region && !pick.length) pick = [];
  // Links in the form's area are never followed; one whose words are a final submit ends the walk.
  const finalWords = /(?<![\\p{L}\\p{N}])(gi med|registrer|send|meld (meg|deg) på|bli medlem|betal|signer|bestill|kjøp|til kassen|checkout|submit|register)(?![\\p{L}\\p{N}])/iu;
  const links = area ? all('a[href]').filter(a => drawn(a) && !chrome(a) && inside(area, a) && finalWords.test(a.innerText || '')) : [];
  document.querySelectorAll('[data-formscanner-btn]').forEach(e => e.removeAttribute('data-formscanner-btn'));
  const label = b => (b.tagName === 'INPUT' ? b.value : (b.innerText || b.getAttribute('aria-label') || '')) || '';
  // A <button> in a <form> with no type is a submit button too.
  const submits = b => (b.getAttribute('type') || (b.tagName === 'BUTTON' && b.closest('form') ? 'submit' : '')).toLowerCase() === 'submit';
  const out = pick.map((b, i) => { b.setAttribute('data-formscanner-btn', String(i)); return { i, text: label(b).trim(), submit: submits(b), link: null }; });
  for (const a of links) { const i = out.length; a.setAttribute('data-formscanner-btn', String(i)); out.push({ i, text: (a.innerText || '').trim(), submit: true, link: a.href }); }
  return out;
})`;

export interface WalkAction {
  step: number;
  what: 'opened' | 'chose' | 'pressed' | 'typed' | 'checked';
  target: string;
  value?: string;
}

export interface WalkOutcome {
  result: 'complete' | 'stopped';
  stoppedAt: (Stop & { step: number }) | null;
  reading: Reading;
  actions: WalkAction[];
  requests: RequestNote[];
  /** The accessibility snapshot of each step, for the pages folder. */
  snapshots: string[];
  /** The rendered HTML of each step as it first showed. */
  rendered: string[];
  /** The page when a stopped walk ended. */
  atStop: { aria: string; html: string } | null;
  notes: string[];
}

const keyOf = (c: { formId?: string | null; name?: string | null; label: string | null; type: string }) =>
  `${(c.formId ?? c.name ?? '').toLowerCase()}|${normLabel(c.label)}|${c.type}`;

/** Walks one branch: its openers first (by default the form's first branch), then step by step. */
export async function walk(page: Page, context: BrowserContext, formKey: string, openers: Branch = BRANCHES[formKey]?.[0] ?? []): Promise<WalkOutcome> {
  const actions: WalkAction[] = [];
  const requests: RequestNote[] = [];
  const snapshots: string[] = [];
  const rendered: string[] = [];
  const notes: string[] = [];
  const fields = new Map<string, Field>();
  const steps: Step[] = [];
  let stop: Stop | null = null;
  let step = 1;
  /** The id of the area the last opener said it controls (aria-controls). */
  let controlsHint: string | null = null;

  // The walk's own rule for every request, in place of the visit's "GET only".
  await context.unroute('**/*');
  await context.route('**/*', route => {
    const req = route.request();
    const url = req.url();
    const carries = TRACE.some(t => url.includes(t) || (req.postData() ?? '').includes(t));
    if (req.isNavigationRequest()) {
      const s = stopForUrl(url);
      if (s) { stop ??= s; requests.push({ method: req.method(), url: bare(url), stopped: true, phase: 'walk' }); return route.abort(); }
    }
    if (/^(GET|HEAD|OPTIONS)$/i.test(req.method())) {
      if (carries) requests.push({ method: req.method(), url: bare(url), stopped: false, phase: 'walk', carriesTestValue: true });
      return route.continue();
    }
    if (looksLikeSubmission(req.method(), url)) {
      stop ??= { reason: 'final-submit', detail: `a request that looks like a submission was stopped: ${req.method()} ${bare(url)}` };
      requests.push({ method: req.method(), url: bare(url), stopped: true, phase: 'walk' });
      return route.abort();
    }
    requests.push({ method: req.method(), url: bare(url), stopped: false, phase: 'walk', ...(carries ? { carriesTestValue: true } : {}) });
    return route.continue();
  });

  const visibleControls = async (): Promise<DomControl[]> =>
    (await readControls(page)).filter(c => c.type !== 'hidden' && !c.chrome && c.visible !== false);

  /**
   * Where the step stands: its address and the controls it shows. A step has moved when the address
   * changed, or when half or more of the controls it showed at its start are gone. A choice that only
   * shows or hides a field (a condition) is not a move.
   */
  interface Mark { url: string; keys: Set<string> }
  const mark = async (): Promise<Mark> => ({ url: page.url(), keys: new Set((await visibleControls()).map(c => keyOf({ name: c.name, label: c.label, type: c.type }))) });
  const moved = async (from: Mark): Promise<boolean> => {
    const now = await mark();
    if (now.url !== from.url) return true;
    const gone = [...from.keys].filter(k => !now.keys.has(k)).length;
    const added = [...now.keys].filter(k => !from.keys.has(k)).length;
    if (from.keys.size === 0) return now.keys.size > 0;
    // Half the old controls gone, or a new set at least as large (a dialog over the old step).
    return gone >= Math.ceil(from.keys.size / 2) || (added >= 2 && added >= from.keys.size);
  };

  const collect = async (condition: Condition | null) => {
    const r = readHtml(await visibleControls());
    let added = 0;
    for (const f of r.fields) {
      const k = keyOf(f);
      if (fields.has(k)) continue;
      fields.set(k, { ...f, seenBy: ['walk'], step, condition: condition ?? f.condition });
      added++;
    }
    if (!steps.some(s => s.number === step)) steps.push({ number: step, title: null, condition });
    let aria = '';
    for (const fr of page.frames()) {
      if (/captcha/i.test(fr.url())) continue;
      try { aria += `### frame ${bare(fr.url())}\n${await fr.locator('body').ariaSnapshot({ timeout: ACTION_MS })}\n`; } catch { /* no body */ }
    }
    snapshots[step - 1] = (snapshots[step - 1] ?? '') + aria;
    if (!rendered[step - 1]) rendered[step - 1] = await renderedHtml(page).then(r => r.html).catch(() => '');
    return added;
  };

  const checkPage = async (): Promise<Stop | null> => {
    const s = stopForUrl(page.url());
    if (s) return s;
    if (isLoginUrl(page.url())) return { reason: 'login', detail: `a sign-in page: ${bare(page.url())}` };
    const pw = await page.locator('input[type=password]').filter({ visible: true }).count().catch(() => 0);
    if (pw > 0) return { reason: 'login', detail: 'a password field is shown' };
    for (const fr of page.frames()) {
      if (!/recaptcha\/api2\/bframe|hcaptcha\.com.*frame=challenge|challenges\.cloudflare/i.test(fr.url())) continue;
      const el = await fr.frameElement().catch(() => null);
      if (el && await el.isVisible().catch(() => false)) return { reason: 'captcha', detail: 'a CAPTCHA asks to be solved' };
    }
    return null;
  };

  /** Clicks by script, not by mouse: a cookie banner on top does not take the click. */
  const press = async (loc: Locator) => { await loc.evaluate(el => (el as HTMLElement).click(), undefined, { timeout: ACTION_MS }); await settle(page); };

  const locate = (c: DomControl): Locator => {
    const where = c.frame != null && page.frames()[c.frame] ? page.frames()[c.frame] : page.mainFrame();
    if (c.ref != null) return where.locator(`[data-formscanner-ctl="${c.ref}"]`).first();
    if (c.id) return page.locator(`[id="${c.id.replace(/"/g, '\\"')}"]`).first();
    if (c.name && c.value != null) return page.locator(`[name="${c.name.replace(/"/g, '\\"')}"][value="${c.value.replace(/"/g, '\\"')}"]`).first();
    if (c.label) return page.getByRole(c.type === 'radio' ? 'radio' : 'checkbox', { name: c.label, exact: true }).first();
    return page.locator('nothing-to-find');
  };

  /** Tries each choice of each visible radio group and short select; writes down what each one shows. */
  const exploreChoices = async () => {
    const controls = await visibleControls();
    const groups = new Map<string, DomControl[]>();
    for (const c of controls) if (c.type === 'radio') groups.set(c.name ?? c.group ?? '', [...(groups.get(c.name ?? c.group ?? '') ?? []), c]);
    for (const [, opts] of groups) {
      if (stop || opts.length > MAX_CHOICES) continue;
      const groupLabel = opts[0].group ?? opts[0].label;
      for (const o of opts) {
        try { await press(locate(o)); } catch { continue; }
        actions.push({ step, what: 'chose', target: groupLabel ?? o.name ?? '?', value: o.label ?? o.value ?? '' });
        if ((stop = stop ?? await checkPage())) return;
        await collect({ text: `${groupLabel} = ${o.label ?? o.value}`, dependsOn: null, values: [o.label ?? o.value ?? ''] });
      }
      // Leave the first choice chosen: the form goes on from there. Checked, so every run goes on alike.
      try {
        await press(locate(opts[0]));
        if (!(await locate(opts[0]).isChecked({ timeout: ACTION_MS }).catch(() => true))) notes.push(`the first choice of "${groupLabel}" could not be chosen again`);
      } catch { /* gone */ }
    }
    for (const c of controls.filter(c => c.type === 'select' && c.options && c.options.length > 1 && c.options.length <= MAX_CHOICES)) {
      if (stop) return;
      const loc = locate(c);
      for (const o of c.options!.filter(o => o.value !== '')) {
        try { await loc.selectOption(o.value, { timeout: ACTION_MS }); await settle(page); } catch { break; }
        actions.push({ step, what: 'chose', target: c.label ?? c.name ?? '?', value: o.label });
        await collect({ text: `${c.label} = ${o.label}`, dependsOn: null, values: [o.label] });
      }
    }
  };

  /**
   * Fills what a step needs to move on: what is marked required, empty and visible; when nothing is
   * marked, every empty visible field of the step and a first choice in each group with none chosen.
   * Never a field on the never-type list.
   */
  const fillRequired = async (round: 'marked' | 'all'): Promise<Stop | null> => {
    const controls = await visibleControls();
    const marked = (c: DomControl) => c.required || /\*\s*$/.test(c.label ?? '') || /^(required|mandatory)\s*-/i.test(`${c.group ?? ''} ${c.label ?? ''}`.trim());
    let did = 0;
    // Round one: what is marked (or, when nothing is, everything). Round two: everything still empty.
    const ordered = round === 'marked' && controls.some(marked) ? controls.filter(marked) : controls;
    for (const onlyMarked of [false]) {
    const groupsDone = new Set<string>();
    for (const c of ordered) {
      if (onlyMarked && !marked(c)) continue;
      if (c.type === 'radio') {
        const g = c.name ?? c.group ?? '';
        if (groupsDone.has(g)) continue;
        groupsDone.add(g);
        const chosen = await page.locator(`input[type=radio][name="${(c.name ?? '').replace(/"/g, '\\"')}"]:checked`).count().catch(() => 0);
        if (!chosen && c.name) { try { await press(locate(c)); did++; actions.push({ step, what: 'chose', target: c.group ?? c.name, value: c.label ?? '' }); } catch { /* gone */ } }
        continue;
      }
      const loc = locate(c);
      if (['text', 'email', 'tel', 'number', 'textarea', 'date', 'url', 'search', 'textbox'].includes(c.type)) {
        if (neverType(c.label)) return { reason: 'test-value-refused', detail: `"${c.label}" is a field formscanner never types into` };
        const current = await loc.inputValue({ timeout: ACTION_MS }).catch(() => '');
        if (current) continue;
        const v = testValueFor({ type: c.type, name: c.name, label: c.label, autocomplete: c.autocomplete, maxLength: c.maxLength });
        try { await loc.fill(v, { timeout: ACTION_MS }); did++; actions.push({ step, what: 'typed', target: c.label ?? c.name ?? '?', value: v }); } catch { /* not fillable */ }
      } else if (c.type === 'checkbox') {
        // Optional boxes ("Valgfritt", "(valgfritt)") are left: only what the step needs is ticked.
        if (!onlyMarked && /valgfri|optional/i.test(c.label ?? '')) continue;
        try { if (!(await loc.isChecked({ timeout: ACTION_MS }))) { await press(loc); did++; actions.push({ step, what: 'checked', target: c.label ?? c.name ?? '?' }); } } catch { /* not checkable */ }
      } else if (c.tag === 'aria' && (c.type === 'combobox' || c.type === 'listbox')) {
        // A drop-down drawn by script: open it, pick the first option it shows.
        try {
          await press(loc);
          const opt = page.locator('[role=option]').filter({ visible: true }).filter({ hasNotText: /^\s*(-+\s*)?(ingen|velg|choose|select|none)\b/i }).first();
          if (await opt.count()) { const t = (await opt.innerText()).trim(); await press(opt); did++; actions.push({ step, what: 'chose', target: c.label ?? '?', value: t }); }
        } catch { /* not openable */ }
      } else if (c.type === 'select' && c.options) {
        const first = c.options.find(o => o.value !== '' && !/^\s*(-+\s*)?(ingen|velg|choose|select|none)\b/i.test(o.label));
        try { if (first && !(await loc.inputValue({ timeout: ACTION_MS }))) { await loc.selectOption(first.value, { timeout: ACTION_MS, force: true });
            // select2 learns of a choice through jQuery's change event; tell it, when the page has jQuery.
            await loc.evaluate((el, v) => { const jq = (window as unknown as { jQuery?: (e: Element) => { val: (x: string) => { trigger: (t: string) => void } } }).jQuery; if (jq) jq(el).val(v).trigger('change'); }, first.value).catch(() => {});
            await settle(page); did++; actions.push({ step, what: 'chose', target: c.label ?? c.name ?? '?', value: first.label }); } } catch { /* not selectable */ }
      }
    }
    }
    return did ? null : { reason: 'unsure', detail: 'the step did not move on, and there was nothing left to fill' };
  };

  /** The buttons of the form's own area, with the walker's reading of each. */
  const buttons = async () => {
    // The main page first; a frame that holds the form's fields when the main page has no way on.
    for (const fr of page.frames()) {
      if (/captcha/i.test(fr.url())) continue;
      const found = (await fr.evaluate(`${FIND_BUTTONS}(${JSON.stringify(controlsHint)})`).catch(() => [])) as { i: number; text: string; submit: boolean; link: string | null }[];
      // A submit button not on the NEXT list is final: unsure means stop. A link is never "next".
      const list = found.map(b => {
        const k = classifyButton(b.text);
        const kind = b.link ? 'final' as const : (k === 'other' && b.submit ? 'final' as const : k);
        return { loc: fr.locator(`[data-formscanner-btn="${b.i}"]`).first(), text: (b.text || '(a submit button with no text)') + (b.link ? ` (a link to ${bare(b.link)}, not followed)` : ''), kind };
      });
      if (list.some(b => b.kind !== 'other') || fr === page.frames().at(-1)) return list;
    }
    return [];
  };

  try {
    await collect(null);

    // The openers of this form, in order, when it has them. An opener that is a choice is written down as a field.
    for (const op of openers) {
      const target = page.getByRole(op.role, { name: op.name }).filter({ visible: true }).first();
      if (!(await target.count())) { notes.push(`the opener "${op.name}" was not on the page`); break; }
      if (op.field) {
        fields.set(`opener|${op.field.label}`, {
          name: '', formId: null, label: op.field.label, type: 'radio', required: true, step,
          choices: op.field.choices.map(c => ({ value: null, label: c })), maxLength: null, pattern: null,
          condition: null, seenBy: ['walk'], disagreements: [],
        });
      }
      controlsHint = (await target.getAttribute('aria-controls').catch(() => null)) ?? controlsHint;
      await press(target);
      actions.push({ step, what: 'opened', target: String(op.name) });
      for (const o of op.others ?? []) notes.push(`not opened: ${o} (not walked)`);
      if ((stop = stop ?? await checkPage())) break;
      step++;
      await collect(null);
    }

    while (!stop && step <= MAX_STEPS) {
      if ((stop = await checkPage())) break;
      await exploreChoices();
      if (stop) break;

      // The quiz kind of step: its answers are buttons. The answer that moves on is pressed.
      const quiz = (await visibleControls()).filter(c => c.type === 'buttonchoice');
      const all = await buttons();
      if (process.env.FORMSCANNER_DEBUG) console.error(`  [debug] step ${step}: ${(await visibleControls()).length} controls; buttons: ${all.map(b => `${b.kind}:"${b.text}"`).join(', ') || '(none)'}`);
      const next = all.find(b => b.kind === 'next');
      const final = all.find(b => b.kind === 'final');
      if (!next && !quiz.length) {
        if (final) stop = { reason: 'final-submit', detail: `the step's way on is "${final.text}", a final submit` };
        else if (!(await visibleControls()).length) stop = { reason: 'unsure', detail: 'the step shows no form controls and no way on' };
        // Every form has a way to be sent; not finding it is not the end of the form.
        else stop = { reason: 'unsure', detail: "fields shown, but no way on was found in the form's area" };
        break;
      }

      const before = await mark();
      if (next) { await press(next.loc); actions.push({ step, what: 'pressed', target: next.text }); }
      else {
        let went = false;
        for (const q of quiz) {
          await press(locate(q)); actions.push({ step, what: 'pressed', target: q.group ?? '?', value: q.label ?? '' });
          if (await moved(before)) { went = true; break; }
        }
        if (!went) { stop = { reason: 'unsure', detail: 'no answer moved the quiz on' }; break; }
      }
      if (stop || (stop = await checkPage())) break;

      if (!(await moved(before)) && next) {
        // "Next" did not move: perhaps a choice must be another one (an eligibility question). One at a time.
        const controls = await visibleControls();
        const groups = new Map<string, DomControl[]>();
        for (const c of controls) if (c.type === 'radio' && c.name) groups.set(c.name, [...(groups.get(c.name) ?? []), c]);
        outer: for (const [, opts] of [...groups].slice(0, 10)) {
          for (const o of opts.slice(1, MAX_CHOICES)) {
            try { await press(locate(o)); } catch { continue; }
            actions.push({ step, what: 'chose', target: o.group ?? o.name ?? '?', value: o.label ?? o.value ?? '' });
            const n2 = (await buttons()).find(b => b.kind === 'next');
            if (n2) { await press(n2.loc); actions.push({ step, what: 'pressed', target: n2.text }); }
            if (stop || (stop = await checkPage())) break outer;
            if (await moved(before)) break outer;
          }
          try { await press(locate(opts[0])); } catch { /* gone */ }
        }
        if (stop) break;
      }
      if (!(await moved(before))) {
        // "Next" did not move: the step wants something filled (D15).
        for (const round of ['marked', 'all'] as const) {
          const refused = await fillRequired(round);
          if (refused) { if (round === 'all') stop = refused; continue; }
          const again = (await buttons()).find(b => b.kind === 'next');
          if (again) { await press(again.loc); actions.push({ step, what: 'pressed', target: again.text }); }
          if (stop || (stop = await checkPage())) break;
          if (await moved(before)) break;
        }
        if (stop) break;
        if (!(await moved(before))) { stop = { reason: 'test-value-refused', detail: 'the step did not move on after the test values were typed' }; break; }
      }
      step++;
      await collect(null);
    }
    if (!stop && step > MAX_STEPS) stop = { reason: 'unsure', detail: `more than ${MAX_STEPS} steps` };
  } catch (e) {
    stop ??= { reason: 'error', detail: (e as Error).message.split('\n')[0] };
  }
  await sleep(200);
  // The page as it stood when the walk ended: why it stopped is often written on it.
  let atStop: { aria: string; html: string } | null = null;
  if (stop) {
    let aria = '';
    for (const fr of page.frames()) {
      if (/captcha/i.test(fr.url())) continue;
      try { aria += `### frame ${bare(fr.url())}\n${await fr.locator('body').ariaSnapshot({ timeout: ACTION_MS })}\n`; } catch { /* gone */ }
    }
    atStop = { aria, html: await renderedHtml(page).then(r => r.html).catch(() => '') };
  }

  const reading: Reading = {
    source: 'walk', title: null, steps: steps.sort((a, b) => a.number - b.number),
    fields: [...fields.values()], hiddenFields: [], notes,
  };
  return {
    result: stop ? 'stopped' : 'complete',
    stoppedAt: stop ? { ...stop, step } : null,
    reading, actions, requests, snapshots, rendered, notes, atStop,
  };
}
