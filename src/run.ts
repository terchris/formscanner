// A run: visits the chosen forms one at a time, slowly, and writes what it did to runs/.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import type { FormEntry } from './input.ts';
import { join } from 'node:path';
import { scrubOrRefuse } from './scrub.ts';
import { PAGES_DIR, visit, type VisitRecord } from './visit.ts';
import { walk, type WalkOutcome } from './walk/walker.ts';
import { BRANCHES, branchName } from './walk/openers.ts';
import { settle } from './visit.ts';

export const RUNS_DIR = 'output/runs';
/** What a run printed, for a person to read. Kept out of git. */
export const LOG_DIR = 'output/log';
const PAUSE_MS = 8_000;

const VERSION = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
export const CLIENT_NAME = `formscanner/${VERSION}`;

export interface RunRecord {
  formscanner: string;
  started: string;
  finished: string;
  forms: VisitRecord[];
}

export async function run(forms: FormEntry[], all: FormEntry[], print: (s: string) => void, noWalk = false): Promise<RunRecord> {
  const started = new Date().toISOString();
  const stamp = started.replace(/:/g, '-').replace(/\.\d+Z$/, 'Z');
  mkdirSync(LOG_DIR, { recursive: true });
  const logFile = `${LOG_DIR}/${stamp}.log`;
  const log = (s: string) => { print(s); appendFileSync(logFile, s + '\n'); };
  log(`${CLIENT_NAME}, ${forms.length} form(s), started ${started}`);
  const browser = await chromium.launch();
  // D7: a normal browser's name, the same browser's own version, without "Headless".
  const browserLikeName = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36`;
  const records: VisitRecord[] = [];
  try {
    for (const [i, form] of forms.entries()) {
      if (i > 0) await new Promise(r => setTimeout(r, PAUSE_MS));
      log(`[${i + 1}/${forms.length}] ${form.key}`);
      const v = await visit(browser, form, CLIENT_NAME, browserLikeName, noWalk ? 'nothing' : 'walk');
      const r = v.record;
      // A visit whose only fault is a definition not fetched is still walked.
      if (v.page && !r.errors.some(e => !e.startsWith('definition not fetched')) && !noWalk) {
        const branches = BRANCHES[form.key] ?? [[]];
        const walks: { name: string; w: WalkOutcome }[] = [];
        for (const [b, openers] of branches.entries()) {
          let page = v.page;
          if (b > 0) {
            // Q18: a second branch, on a second load of the page in the same run.
            await new Promise(res => setTimeout(res, PAUSE_MS));
            page = await v.context.newPage();
            await page.goto(form.formUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(e => { r.errors.push(`branch ${b + 1}: ${(e as Error).message.split('\n')[0]}`); });
            await settle(page);
            r.reloads.push(`branch ${b + 1} (${branchName(openers)}): a second load of the page (Q18)`);
          }
          const w = await walk(page, v.context, form.key, openers);
          r.requestsNotGet.push(...w.requests);
          walks.push({ name: branchName(openers), w });
        }
        const w = combine(walks);
        r.walk = { result: w.result, stoppedAt: w.stoppedAt, actions: w.actions, notes: w.notes };
        saveWalk(form.key, w, r);
      } else {
        r.walk = { result: 'not-walked', stoppedAt: null, actions: [], notes: noWalk ? ['--no-walk'] : ['the visit failed'] };
      }
      await v.context.close();
      log(`    ${r.httpStatus ?? '-'} ${r.platform ?? '-'}  files: ${r.files.join(' ')}  tokens ${r.scrubbed.tokens}, nonces ${r.scrubbed.nonces}` +
        (r.definition ? `  definition: ${r.definition.from}` : '') +
        (r.requestsNotGet.length ? `  stopped requests: ${r.requestsNotGet.length}` : '') +
        (r.walk ? `\n    walk: ${r.walk.result}${r.walk.stoppedAt ? ` at step ${r.walk.stoppedAt.step}, ${r.walk.stoppedAt.reason}: ${r.walk.stoppedAt.detail}` : ''}; ${r.walk.actions.length} action(s)` : '') +
        (r.errors.length ? `\n    ERRORS: ${r.errors.join(' | ')}` : ''));
      records.push(r);
    }
  } finally {
    await browser.close();
  }
  const record: RunRecord = { formscanner: VERSION, started, finished: new Date().toISOString(), forms: records };
  mkdirSync(RUNS_DIR, { recursive: true });
  const name = `${RUNS_DIR}/${stamp}.json`;
  writeFileSync(name, JSON.stringify(record, null, 2) + '\n');
  log(`run record: ${name}`);
  log(`this log: ${logFile}`);
  writeIndex(all);
  return record;
}

/**
 * One walk from several branches. The first branch's fields stand as they are; a field only a later
 * branch showed gets that branch as its condition. The walk's end is the first branch's; a later
 * branch's end is a note. Snapshots of later branches are kept after the first's.
 */
export function combine(walks: { name: string; w: WalkOutcome }[]): WalkOutcome {
  const [first, ...rest] = walks;
  if (!rest.length) return first.w;
  const out: WalkOutcome = { ...first.w, reading: { ...first.w.reading, fields: [...first.w.reading.fields] }, actions: [...first.w.actions], notes: [...first.w.notes], snapshots: [...first.w.snapshots], rendered: [...first.w.rendered] };
  const key = (f: { formId: string | null; label: string | null; type: string }) => `${(f.formId ?? '').toLowerCase()}|${(f.label ?? '').toLowerCase()}|${f.type}`;
  const seen = new Set(out.reading.fields.map(key));
  for (const { name, w } of rest) {
    for (const f of w.reading.fields) {
      if (seen.has(key(f))) continue;
      seen.add(key(f));
      out.reading.fields.push({ ...f, condition: f.condition ?? { text: `on the path ${name}`, dependsOn: null, values: [name] } });
    }
    for (const s of w.reading.steps) if (!out.reading.steps.some(x => x.number === s.number)) out.reading.steps.push(s);
    out.actions.push(...w.actions.map(a => ({ ...a, target: `[${name}] ${a.target}` })));
    out.notes.push(...w.notes, `branch ${name}: ${w.result}${w.stoppedAt ? ` at step ${w.stoppedAt.step} (${w.stoppedAt.reason}): ${w.stoppedAt.detail}` : ''}`);
    out.snapshots.push(...w.snapshots.map(s => `### branch ${name}\n${s}`));
    out.rendered.push(...w.rendered);
  }
  out.reading.steps.sort((a, b) => a.number - b.number);
  return out;
}

/** The walk's reading and each step's snapshot, with the form's pages; scrubbed like them. */
function saveWalk(key: string, w: Awaited<ReturnType<typeof walk>>, r: VisitRecord): void {
  const put = (name: string, text: string) => {
    try { writeFileSync(join(PAGES_DIR, key, name), scrubOrRefuse(text, `${key}/${name}`).text); r.files.push(name); }
    catch (e) { r.errors.push((e as Error).message); }
  };
  put('walk.json', JSON.stringify({ result: w.result, stoppedAt: w.stoppedAt, reading: w.reading, actions: w.actions, notes: w.notes }, null, 2) + '\n');
  w.snapshots.forEach((s, i) => { if (s) put(`walk-${i + 1}.aria.yaml`, s); });
  w.rendered.forEach((h, i) => { if (h) put(`walk-${i + 1}.html`, h); });
  if (w.atStop) { put('walk-stop.aria.yaml', w.atStop.aria); if (w.atStop.html) put('walk-stop.html', w.atStop.html); }
}

/** output/pages/index.csv: every form key, its FormURL, the rows and the pages that link to it. */
export function writeIndex(all: FormEntry[]): void {
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ['key,FormURL,rows,Lenke (rk.no)'];
  for (const f of all) lines.push([f.key, f.formUrl, f.rows.join(' '), f.linkedFrom.join(' | ')].map(q).join(','));
  mkdirSync(PAGES_DIR, { recursive: true });
  writeFileSync(`${PAGES_DIR}/index.csv`, lines.join('\n') + '\n');
}
