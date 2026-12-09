// Phase 6: the deliverable, from what the runs saved. For each form: every reader on its saved pages
// (definition, HTML, snapshot) and the walk's reading, merged; written as forms/<key>.json and checked
// against the schema. Then overview.csv (forms across, fields down) and not-read.md.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import type { FormEntry } from './input.ts';
import { offlineContext, readSaved } from './read/index.ts';
import { loadValidator } from './schema.ts';
import type { Field, Reading, Source, Step } from './types.ts';
import { PAGES_DIR } from './visit.ts';
import { diffForm } from './diff.ts';
import type { RunRecord } from './run.ts';

export const OUTPUT = 'output';
const FORMS = join(OUTPUT, 'forms');
const RUNS = join(OUTPUT, 'runs');

/** The briefing's notes on rows of the workbook: reported, not corrected. */
const WORKBOOK_NOTES: Record<string, string[]> = {
  'www.mittrodekors.no--innmelding': ['The workbook also gives this FormURL for the newsletter *Agenda* (Sogn og Fjordane, the row linked from `/lokalforeninger/sogn-og-fjordane/`); it is the volunteer form. Probably a mistake in the workbook: reported, not corrected (briefing).'],
  'www.rodekors.no--gi-blod-bli-blodgiver': ['Not a simple form, by the workbook\'s own note: blood donor registration (briefing).'],
  'signup.eqtiming.com--blodomlopet-2027-g295.61335--7e89c101': ['Not a simple form, by the workbook\'s own note: *Blodomløpet* on eqtiming.com, an external booking system (briefing).'],
};

/** Why a walk cannot go further, where formscanner has looked and the page itself is the reason (box 2 of
 * the plan on repeatable runs). Written into not-read.md beside the walk's own stop. */
const KNOWN_LIMITS: Record<string, string> = {
  'rodekors.service-now.com--ffa--22d4c55f': 'Step 2 keeps saying *Dette spørsmålet må fylles ut* for *Alder* and *Bydel* (drop-downs drawn by select2, which do not take a choice made by script, not even through jQuery) and for a family member\'s *Fornavn*. Sections 3–4 are read from the page but not walked: their steps and conditions are not known.',
  'rodekors.webinargeek.com--psykososialt-forstehjelpskurs-1-time': 'Step 3 is a choice of date drawn as unnamed custom radios; after a date is chosen, *Neste* does not move. The other two courses, built alike, go through to *Bekreft registrering*.',
  'signup.eqtiming.com--blodomlopet-2027-g295.61335--7e89c101': '*Meld på* puts the class in a basket (`POST /ajax/`); the basket link (*Handlekurv*) does not appear on the page without a reload, so the participant\'s details, asked between the basket and payment, are not read.',
};

interface WalkFile {
  result: 'complete' | 'stopped';
  stoppedAt: { step: number; reason: string; detail: string } | null;
  reading: Reading;
  actions: { step: number; what: string; target: string; value?: string }[];
  notes: string[];
}

export interface FormDoc {
  schemaVersion: 1;
  key: string;
  formUrl: string;
  rows: number[];
  linkedFrom: string[];
  platform: string;
  platformFormId: string | null;
  title: string | null;
  read: {
    at: string; finalUrl: string; httpStatus: number; clientName: string; sources: Source[];
    walk: { result: 'complete' | 'stopped' | 'not-walked'; stoppedAt?: { step: number; reason: string; detail: string } };
    typedTestValues: boolean;
  };
  steps: Step[];
  fields: Field[];
  hiddenFields: { name: string; value: string | null; tokenLike: boolean; seenBy: Source[] }[];
  notRead: { what: string; reason: string }[];
}

/** Remarks that are not "not read" but belong beside it in not-read.md. */
interface Remarks { key: string; notes: string[] }

/** The newest run record that visited the form. */
function lastVisit(key: string) {
  if (!existsSync(RUNS)) return null;
  for (const f of readdirSync(RUNS).filter(n => n.endsWith('.json')).sort().reverse()) {
    const r = JSON.parse(readFileSync(join(RUNS, f), 'utf8')) as Partial<RunRecord> & { forms?: any[] };
    const v = r.forms?.find(x => x.key === key && x.clientName);
    if (v) return v as { at: string; finalUrl: string | null; httpStatus: number | null; clientName: string; platform: string | null };
  }
  return null;
}

function platformFormId(platform: string, url: string, def: any): string | null {
  if (platform === 'msforms') return def?.id ?? new URL(url).searchParams.get('id');
  if (platform === 'hubspot') return def?.form?.guid ?? null;
  if (platform === 'typeform') return def?.id ?? null;
  if (platform === 'servicenow') return new URL(url).searchParams.get('sys_id');
  return null;
}

function pageTitle(raw: string): string | null {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
  return m ? m[1].replace(/\s+/g, ' ').replace(/&amp;/g, '&').trim() || null : null;
}

export async function buildForm(ctx: Parameters<typeof readSaved>[0], form: FormEntry, pagesDir = PAGES_DIR): Promise<{ doc: FormDoc; remarks: Remarks } | null> {
  const dir = join(pagesDir, form.key);
  if (!existsSync(join(dir, 'raw.html'))) return null;
  const walkPath = join(dir, 'walk.json');
  const walk: WalkFile | null = existsSync(walkPath) ? JSON.parse(readFileSync(walkPath, 'utf8')) : null;
  const defText = existsSync(join(dir, 'definition.json')) ? readFileSync(join(dir, 'definition.json'), 'utf8') : null;
  const def = defText ? JSON.parse(defText) : null;

  // The walk's reading joins the others; its fields keep the step and the choice that showed them.
  const merged = await readSaved(ctx, dir, form.formUrl, walk ? [{ ...walk.reading, source: 'walk' as const }] : []);
  const saved = merged;

  const notRead: FormDoc['notRead'] = [];
  const notes: string[] = [...merged.notes];
  if (walk?.stoppedAt && walk.stoppedAt.reason !== 'final-submit') {
    notRead.push({ what: `step ${walk.stoppedAt.step} and after`, reason: `the walk stopped: ${walk.stoppedAt.reason}: ${walk.stoppedAt.detail}` });
  }
  for (const n of walk?.notes ?? []) if (/^not opened/.test(n)) notRead.push({ what: n.replace(/^not opened: /, '').replace(/ \(.*$/, ''), reason: n.replace(/^not opened: [^(]*/, '').replace(/^\(|\)$/g, '') || 'not opened' });
  notes.push(...(walk?.notes ?? []).filter(n => /^branch /.test(n)).map(n => `Walked a second branch (a second load of the page, Q18): ${n.replace(/^branch /, '')}`));
  if (!walk) notRead.push({ what: 'conditions and later steps', reason: 'the form was not walked (visit only)' });
  if (merged.fields.length === 0) {
    // When the page says why it shows no form (a webinar that has taken place, a closed sign-up), say so.
    const said = ['walk-stop.aria.yaml', 'aria.yaml'].map(f => join(dir, f)).filter(existsSync)
      .flatMap(f => readFileSync(f, 'utf8').split('\n'))
      .map(l => /"([^"]*(ikke lenger tilgjengelig|stengt|avsluttet|fulltegnet|utsolgt|not available|no longer available|closed|sold out)[^"]*)"/i.exec(l)?.[1] ?? /:\s*(.*(ikke lenger tilgjengelig|stengt|avsluttet|fulltegnet|not available|no longer available).*)$/i.exec(l)?.[1])
      .find(Boolean);
    notRead.push({ what: 'every field', reason: said ? `the page says: "${said.trim()}"` : 'no field was found on the pages read' });
  }
  const unlabelled = merged.fields.filter(f => !f.label);
  if (unlabelled.length) notes.push(`${unlabelled.length} field(s) the page does not label, named from their id: ${unlabelled.map(f => { const id = f.formId ?? f.name; return '`' + (id.length > 40 ? '…' + id.slice(-36) : id) + '`'; }).join(', ')}`);
  const disagree = merged.fields.filter(f => f.disagreements.length);
  if (disagree.length) notes.push(`sources disagree on ${disagree.length} field(s): ${disagree.map(f => `${f.name} (${f.disagreements.map(d => d.property).join(', ')})`).join('; ')}`);
  notes.push(...(WORKBOOK_NOTES[form.key] ?? []));
  if (KNOWN_LIMITS[form.key]) notRead.push({ what: 'the rest of the walk', reason: KNOWN_LIMITS[form.key] });

  const visitRec = lastVisit(form.key);
  const raw = readFileSync(join(dir, 'raw.html'), 'utf8');
  const sources = [...new Set<Source>([...merged.sources, ...(walk?.reading.fields.length ? ['walk' as const] : [])])];
  const usedSteps = new Set(merged.fields.map(f => f.step));
  const steps: Step[] = merged.steps.filter(s => usedSteps.has(s.number) || s.number === 1);
  for (const n of [...usedSteps].sort((a, b) => a - b)) if (!steps.some(s => s.number === n)) steps.push({ number: n, title: null, condition: null });
  steps.sort((a, b) => a.number - b.number);

  const doc: FormDoc = {
    schemaVersion: 1,
    key: form.key,
    formUrl: form.formUrl,
    rows: form.rows,
    linkedFrom: form.linkedFrom,
    platform: saved.platform,
    platformFormId: platformFormId(saved.platform, form.formUrl, def),
    title: merged.title ?? pageTitle(raw),
    read: {
      at: visitRec?.at ?? new Date(0).toISOString(),
      finalUrl: visitRec?.finalUrl ?? form.formUrl,
      httpStatus: visitRec?.httpStatus ?? 0,
      clientName: visitRec?.clientName ?? 'unknown',
      sources: sources.length ? sources : ['html'],
      walk: walk ? { result: walk.result, ...(walk.stoppedAt ? { stoppedAt: walk.stoppedAt } : {}) } : { result: 'not-walked' },
      typedTestValues: !!walk?.actions.some(a => a.what === 'typed'),
    },
    steps: steps.length ? steps : [{ number: 1, title: null, condition: null }],
    fields: merged.fields,
    hiddenFields: merged.hiddenFields,
    notRead,
  };
  return { doc, remarks: { key: form.key, notes } };
}

export async function buildOutput(forms: FormEntry[], log: (s: string) => void): Promise<string[]> {
  const validate = loadValidator();
  const browser = await chromium.launch();
  const ctx = await offlineContext(browser);
  const docs: FormDoc[] = [];
  const remarks: Remarks[] = [];
  const faults: string[] = [];
  try {
    for (const f of forms) {
      const built = await buildForm(ctx, f);
      if (!built) { log(`  ${f.key}: no saved pages, not written`); continue; }
      const errs = validate(built.doc);
      if (errs.length) { faults.push(...errs.map(e => `${f.key}: ${e}`)); continue; }
      docs.push(built.doc);
      remarks.push(built.remarks);
    }
  } finally { await browser.close(); }

  // What changed since the previous run's file is a remark in not-read.md (box 2.4).
  for (const d of docs) {
    const prev = join(FORMS, `${d.key}.json`);
    if (!existsSync(prev)) continue;
    const change = diffForm(d.key, JSON.parse(readFileSync(prev, 'utf8')), d);
    if (change.status === 'changed') {
      const r = remarks.find(x => x.key === d.key);
      const shown = change.lines.slice(0, 12).map(l => `\`${l}\``).join('; ');
      r?.notes.push(`Changed since the previous run: ${shown}${change.lines.length > 12 ? `; and ${change.lines.length - 12} more` : ''}`);
    }
  }
  rmSync(FORMS, { recursive: true, force: true });
  mkdirSync(FORMS, { recursive: true });
  for (const d of docs) writeFileSync(join(FORMS, `${d.key}.json`), JSON.stringify(d, null, 2) + '\n');
  writeFileSync(join(OUTPUT, 'overview.csv'), overview(docs));
  writeFileSync(join(OUTPUT, 'not-read.md'), notReadMd(docs, remarks, forms));
  log(`output: ${docs.length} form file(s), overview.csv, not-read.md${faults.length ? `; ${faults.length} schema fault(s)` : ''}`);
  return faults;
}

const csv = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Forms across, fields down: R required, x present, blank absent. Fields that recur come first. */
export function overview(docs: FormDoc[]): string {
  const count = new Map<string, number>();
  const label = new Map<string, string>();
  for (const d of docs) for (const f of d.fields) {
    count.set(f.name, (count.get(f.name) ?? 0) + 1);
    if (!label.has(f.name) && f.label) label.set(f.name, f.label.replace(/\s+/g, ' ').trim());
  }
  const names = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b));
  const lines = [['field', 'label', 'forms', ...docs.map(d => d.key)].map(csv).join(',')];
  for (const n of names) {
    const cells = docs.map(d => { const f = d.fields.find(x => x.name === n); return f ? (f.required ? 'R' : 'x') : ''; });
    lines.push([n, label.get(n) ?? '', String(count.get(n)), ...cells].map(csv).join(','));
  }
  return lines.join('\n') + '\n';
}

export function notReadMd(docs: FormDoc[], remarks: Remarks[], all: FormEntry[]): string {
  const out: string[] = [
    '# What formscanner could not read',
    '',
    'Per form: what was not read and why, and remarks a reader of `forms/` should know. Made by `npm run scan`; do not edit by hand.',
    '',
  ];
  const missing = all.filter(f => !docs.some(d => d.key === f.key));
  if (missing.length) {
    out.push('## Forms with no file', '');
    for (const f of missing) out.push(`- \`${f.key}\` (${f.formUrl}): no saved pages, or the file failed the schema`);
    out.push('');
  }
  for (const d of docs) {
    const r = remarks.find(x => x.key === d.key)?.notes ?? [];
    const walk = d.read.walk;
    out.push(`## ${d.title ?? d.key}`, '', `\`${d.key}\` · ${d.platform} · ${d.fields.length} field(s), ${d.steps.length} step(s) · ${d.formUrl}`, '');
    out.push(`- Walk: ${walk.result}${walk.stoppedAt ? ` at step ${walk.stoppedAt.step} (${walk.stoppedAt.reason}): ${walk.stoppedAt.detail}` : ''}${d.read.typedTestValues ? '; test values were typed (see the run record)' : ''}`);
    for (const n of d.notRead) out.push(`- **Not read:** ${n.what}: ${n.reason}`);
    for (const n of r) out.push(`- ${n}`);
    out.push('');
  }
  return out.join('\n');
}

export type { Field };
