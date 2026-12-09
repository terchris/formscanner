// One visit to one form: the pages as read, its definition, and what the visit did.
// Clicks only the one link of D8. Every request other than a GET is stopped and recorded here;
// the step walker (phase 5) is where D9a and D15 let such requests through.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page, Response } from 'playwright';
import type { FormEntry } from './input.ts';
import { LANDINGS } from './landing.ts';
import { detectPlatform, needsBrowserLikeName, type Platform } from './platform.ts';
import { ownerIds, scrubOrRefuse } from './scrub.ts';
import { looksLikeSubmission, stopForUrl } from './walk/stops.ts';

export const PAGES_DIR = 'output/pages';

export interface RequestNote {
  method: string;
  /** Origin and path only: a query may carry a token. */
  url: string;
  stopped: boolean;
  phase: 'visit' | 'walk';
  /** The request carried one of the test values (D15). */
  carriesTestValue?: boolean;
}

export interface VisitRecord {
  key: string;
  formUrl: string;
  at: string;
  clientName: string;
  httpStatus: number | null;
  redirects: string[];
  finalUrl: string | null;
  platform: Platform | null;
  followedLink: string | null;
  frames: { url: string; controls: number }[];
  shadowRoots: number;
  definition: { from: 'page-call' | 'page-data' | 'fetched'; url: string } | null;
  files: string[];
  scrubbed: { tokens: number; nonces: number; owners: number };
  requestsNotGet: RequestNote[];
  /** What the walker must take further. */
  leftForWalker: string[];
  /** Second loads of the page in the same run (Q18), and why. */
  reloads: string[];
  walk: { result: 'complete' | 'stopped' | 'not-walked'; stoppedAt: { step: number; reason: string; detail: string } | null; actions: unknown[]; notes: string[] } | null;
  errors: string[];
}

export interface VisitResult {
  record: VisitRecord;
  page: Page | null;
  context: BrowserContext;
  raw: string | null;
  definition: unknown;
}

/** Origin and path, no query or fragment. */
export function bare(url: string): string {
  let out: string;
  try { const u = new URL(url); out = u.origin + u.pathname; } catch { out = url.split(/[?#]/)[0]; }
  // Microsoft Forms names the owner's tenant and user in the address: kept out of the record.
  return out.replace(/\/api\/[0-9a-f-]{36}\/users\/[0-9a-f-]{36}\//i, '/api/<tenant>/users/<user>/');
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Opens the form and reads it. The page is left open for the walker; the caller closes the context. */
/**
 * `sends`: 'nothing' (--no-walk) stops every request but a GET. 'walk' lets the page send what it sends
 * when it loads (a form that waits for its own visit count, as the Dynamics one does), under the
 * walk's nets: no payment, BankID or bank page, nothing that looks like a submission.
 */
export async function visit(browser: Browser, form: FormEntry, clientName: string, browserLikeName: string, sends: 'nothing' | 'walk' = 'nothing'): Promise<VisitResult> {
  const at = new Date().toISOString();
  const ua = needsBrowserLikeName(form.formUrl) ? browserLikeName : clientName;
  const context = await browser.newContext({ userAgent: ua, locale: 'nb-NO', viewport: { width: 1280, height: 1600 } });
  const record: VisitRecord = {
    key: form.key, formUrl: form.formUrl, at, clientName: ua, httpStatus: null, redirects: [], finalUrl: null,
    platform: null, followedLink: null, frames: [], shadowRoots: 0, definition: null, files: [],
    scrubbed: { tokens: 0, nonces: 0, owners: 0 }, requestsNotGet: [], leftForWalker: [], reloads: [], walk: null, errors: [],
  };
  // Every request but a GET is written down; stopped always with --no-walk, else when a net says so.
  await context.route('**/*', route => {
    const req = route.request();
    const url = req.url();
    if (req.isNavigationRequest() && stopForUrl(url)) {
      record.requestsNotGet.push({ method: req.method(), url: bare(url), stopped: true, phase: 'visit' });
      return route.abort();
    }
    if (req.method() === 'GET' || req.method() === 'HEAD' || req.method() === 'OPTIONS') return route.continue();
    const stop = sends === 'nothing' || looksLikeSubmission(req.method(), url);
    record.requestsNotGet.push({ method: req.method(), url: bare(url), stopped: stop, phase: 'visit' });
    return stop ? route.abort() : route.continue();
  });
  // Definitions the page fetches for itself.
  const seenDefinitions: { url: string; body: unknown }[] = [];
  context.on('response', async (res: Response) => {
    const u = res.url();
    if (!/\/formapi\/api\/.*\/runtimeForms\(|hsforms\.com\/embed\/v3\/form\/.*\/json/.test(u)) return;
    try { seenDefinitions.push({ url: u, body: await res.json() }); } catch { /* not JSON: ignored */ }
  });

  const page = await context.newPage();
  let raw: string | null = null;
  let definition: unknown = null;
  try {
    const res = await page.goto(form.formUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    if (!res) throw new Error('no response');
    const chain: string[] = [];
    for (let q = res.request().redirectedFrom(); q; q = q.redirectedFrom()) chain.unshift(bare(q.url()));
    record.redirects = chain;
    record.httpStatus = res.status();
    raw = await res.text();
    await settle(page);

    const landing = LANDINGS[form.key];
    if (landing) {
      const before = page.url();
      const stoppedBefore = record.requestsNotGet.length;
      await landing.link(page).click({ timeout: 10_000 });
      record.followedLink = landing.what;
      await settle(page);
      const sent = record.requestsNotGet.slice(stoppedBefore).filter(q => new URL(q.url).hostname === new URL(before).hostname);
      if (page.url() === before && sent.length) {
        record.leftForWalker.push(`the link (${landing.what}) sends ${sent.map(q => `${q.method} ${q.url}`).join(', ')}; the visit sends nothing, so the walker follows it`);
      }
    }

    record.finalUrl = page.url();
    record.platform = detectPlatform(page.url(), raw);
    // A definition that cannot be fetched (twice) is written down; the visit goes on without it.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try { definition = await findDefinition(page, context, record, raw, seenDefinitions); break; }
      catch (e) { if (attempt === 2) record.errors.push(`definition not fetched: ${(e as Error).message.split('\n')[0]}`); }
    }
    await writePages(page, form.key, raw, definition, record);
  } catch (e) {
    record.errors.push((e as Error).message.split('\n')[0]);
  }
  return { record, page, context, raw, definition };
}

/** Lets a page finish drawing: quiet network, then a short wait for scripts. */
/** How long a page is given to draw after it is quiet. Tests on local pages set it short. */
const SETTLE_MS = Number(process.env.FORMSCANNER_SETTLE_MS ?? 2_500);

/**
 * A step is settled when the network is quiet, at least 60 % of SETTLE_MS has passed, and the page has
 * not changed for half a second (less when SETTLE_MS is short); SETTLE_MS is the upper bound.
 */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  const quiet = Math.min(500, Math.max(50, Math.round(SETTLE_MS / 5)));
  // At least this long, quiet or not: pages that draw late (Microsoft Forms, the blood donor quiz) are
  // quiet for half a second before they start.
  const least = Math.round(SETTLE_MS * 0.6);
  const waited = await page.evaluate(`new Promise(done => {
    const start = Date.now(); let last = Date.now();
    const mo = new MutationObserver(() => { last = Date.now(); });
    mo.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const tick = () => {
      const t = Date.now() - start;
      if ((Date.now() - last >= ${quiet} && t >= ${least}) || t >= ${SETTLE_MS}) { mo.disconnect(); done(t); }
      else setTimeout(tick, 50);
    };
    setTimeout(tick, 50);
  })`).catch(() => null);
  if (waited === null) await sleep(SETTLE_MS);
}

async function findDefinition(
  page: Page, context: BrowserContext, record: VisitRecord, raw: string, seen: { url: string; body: unknown }[],
): Promise<unknown> {
  const platform = record.platform;
  if (platform === 'msforms' || platform === 'hubspot') {
    const got = seen.at(-1);
    if (got) { record.definition = { from: 'page-call', url: bare(got.url) }; return got.body; }
    let url: string | null = null;
    if (platform === 'msforms') {
      const m = /prefetchFormUrl"\s*:\s*"([^"]+)"/.exec(raw);
      if (m) url = JSON.parse(`"${m[1]}"`);
    } else {
      const portal = /portalId["'\s:=]+["']?(\d+)/.exec(raw)?.[1];
      const formId = /formId["'\s:=]+["']?([0-9a-f-]{36})/i.exec(raw)?.[1];
      if (portal && formId) url = `https://forms-eu1.hsforms.com/embed/v3/form/${portal}/${formId}/json`;
    }
    if (!url) { record.errors.push(`no ${platform} definition: the page made no call for it and names none`); return null; }
    const res = await context.request.get(url, { timeout: 20_000 });
    if (!res.ok()) { record.errors.push(`${platform} definition: HTTP ${res.status()} from ${bare(url)}`); return null; }
    record.definition = { from: 'fetched', url: bare(url) };
    return await res.json();
  }
  if (platform === 'typeform') {
    const form = await page.evaluate(() => (window as unknown as { rendererData?: { form?: unknown } }).rendererData?.form ?? null);
    if (form) record.definition = { from: 'page-data', url: bare(page.url()) };
    else record.errors.push('no Typeform definition: window.rendererData.form is not there');
    return form;
  }
  return null;
}

/** The rendered page with its open shadow roots, and how many there were. */
// Sent as text: tsx wraps named functions in a helper (__name) that does not exist in the page.
const RENDERED_HTML = `(() => {
  const roots = [];
  const stack = [document];
  while (stack.length) {
    const n = stack.pop();
    for (const el of n.querySelectorAll('*')) if (el.shadowRoot) { roots.push(el.shadowRoot); stack.push(el.shadowRoot); }
  }
  const el = document.documentElement;
  const html = el.getHTML ? el.getHTML({ serializableShadowRoots: true, shadowRoots: roots }) : el.outerHTML;
  return { html: '<!DOCTYPE html>\\n' + html, shadowRoots: roots.length };
})()`;

export async function renderedHtml(page: Page): Promise<{ html: string; shadowRoots: number }> {
  return (await page.evaluate(RENDERED_HTML)) as { html: string; shadowRoots: number };
}

async function writePages(page: Page, key: string, raw: string, definition: unknown, record: VisitRecord): Promise<void> {
  const dir = join(PAGES_DIR, key);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  // Q17: the owner ids the definition and the page name are masked in every file of the form.
  const owners = ownerIds((definition ? JSON.stringify(definition) : '') + raw);
  const put = (name: string, text: string) => {
    try {
      const r = scrubOrRefuse(text, `${key}/${name}`, owners);
      writeFileSync(join(dir, name), r.text);
      record.files.push(name);
      record.scrubbed.tokens += r.tokens;
      record.scrubbed.nonces += r.nonces;
      record.scrubbed.owners += r.owners;
    } catch (e) {
      record.errors.push((e as Error).message);
    }
  };
  put('raw.html', raw);
  const rendered = await renderedHtml(page);
  record.shadowRoots = rendered.shadowRoots;
  put('rendered.html', rendered.html);
  if (definition) put('definition.json', JSON.stringify(definition, null, 2) + '\n');

  let aria = '';
  let n = 0;
  for (const frame of page.frames()) {
    const url = frame.url();
    let controls = 0;
    try { controls = await frame.locator('input:not([type=hidden]), select, textarea, [role=radio], [role=checkbox], [role=combobox], [role=textbox]').count(); } catch { /* detached */ }
    record.frames.push({ url: bare(url), controls });
    try { aria += `### frame ${bare(url)}\n${await frame.locator('body').ariaSnapshot({ timeout: 10_000 })}\n`; } catch { /* no body */ }
    if (frame !== page.mainFrame() && controls > 0 && !/captcha/i.test(url)) {
      n++;
      try { put(`frame-${n}.html`, `<!-- ${bare(url)} -->\n` + await frame.content()); } catch { /* detached */ }
    }
  }
  put('aria.yaml', aria);
}
