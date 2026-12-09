// npm run diff [-- <git ref or folder>]: what changed in output/forms/ against a commit (HEAD by
// default) or a saved copy of forms/,
// field by field, leaving out when the forms were read. Box 1.1 of the plan on repeatable runs.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FormDoc } from './output.ts';
import type { Field } from './types.ts';

const FORMS = 'output/forms';

/** What a field is, for comparing: everything but its sources. */
function shape(f: Field): Record<string, string> {
  return {
    formId: f.formId ?? '',
    label: f.label ?? '',
    type: f.type,
    required: String(f.required),
    choices: (f.choices ?? []).map(c => c.label).join(' | '),
    maxLength: String(f.maxLength ?? ''),
    step: String(f.step),
    condition: f.condition ? `${f.condition.text}` : '',
  };
}

export interface FormDiff {
  key: string;
  status: 'same' | 'changed' | 'new' | 'gone';
  lines: string[];
}

export function diffForm(key: string, before: FormDoc | null, after: FormDoc | null): FormDiff {
  if (!before && after) return { key, status: 'new', lines: [`new form: ${after.fields.length} field(s)`] };
  if (before && !after) return { key, status: 'gone', lines: ['the form file is gone'] };
  const a = before!, b = after!;
  const lines: string[] = [];
  const wa = a.read.walk, wb = b.read.walk;
  const walkText = (w: FormDoc['read']['walk']) => `${w.result}${w.stoppedAt ? ` at step ${w.stoppedAt.step} (${w.stoppedAt.reason})` : ''}`;
  if (walkText(wa) !== walkText(wb)) lines.push(`walk: ${walkText(wa)} → ${walkText(wb)}`);
  if (a.steps.length !== b.steps.length) lines.push(`steps: ${a.steps.length} → ${b.steps.length}`);
  const byName = (d: FormDoc) => new Map(d.fields.map(f => [f.name, f]));
  const fa = byName(a), fb = byName(b);
  for (const [n, f] of fa) if (!fb.has(n)) lines.push(`- ${n} (${f.type}, step ${f.step}) "${f.label ?? ''}"`);
  for (const [n, f] of fb) if (!fa.has(n)) lines.push(`+ ${n} (${f.type}, step ${f.step}) "${f.label ?? ''}"`);
  for (const [n, f] of fa) {
    const g = fb.get(n);
    if (!g) continue;
    const sa = shape(f), sb = shape(g);
    for (const k of Object.keys(sa)) if (sa[k] !== sb[k]) lines.push(`~ ${n}.${k}: "${sa[k]}" → "${sb[k]}"`);
  }
  const hidden = (d: FormDoc) => d.hiddenFields.map(h => h.name).sort().join(',');
  if (hidden(a) !== hidden(b)) lines.push(`hidden fields: ${hidden(a) || '(none)'} → ${hidden(b) || '(none)'}`);
  return { key, status: lines.length ? 'changed' : 'same', lines };
}

function atRef(ref: string, key: string): FormDoc | null {
  if (existsSync(ref)) { const p = join(ref, `${key}.json`); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; }
  try { return JSON.parse(execFileSync('git', ['show', `${ref}:${FORMS}/${key}.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); }
  catch { return null; }
}

function keysAtRef(ref: string): string[] {
  if (existsSync(ref)) return readdirSync(ref).filter(n => n.endsWith('.json')).map(n => n.slice(0, -5));
  try {
    return execFileSync('git', ['ls-tree', '--name-only', `${ref}:${FORMS}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').filter(n => n.endsWith('.json')).map(n => n.slice(0, -5));
  } catch { return []; }
}

export function diffAgainst(ref: string): FormDiff[] {
  const now = existsSync(FORMS) ? readdirSync(FORMS).filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)) : [];
  const keys = [...new Set([...keysAtRef(ref), ...now])].sort();
  return keys.map(k => diffForm(k, atRef(ref, k), now.includes(k) ? JSON.parse(readFileSync(join(FORMS, `${k}.json`), 'utf8')) : null));
}

export function report(diffs: FormDiff[], ref: string): string {
  const changed = diffs.filter(d => d.status !== 'same');
  const out = [`forms/ against ${ref}: ${diffs.length} form(s), ${changed.length} changed, ${diffs.length - changed.length} the same`];
  for (const d of changed) {
    out.push('', `${d.key}  [${d.status}]`);
    for (const l of d.lines) out.push(`  ${l}`);
  }
  return out.join('\n');
}

if (process.argv[1]?.endsWith('diff.ts')) {
  const ref = process.argv[2] ?? 'HEAD';
  const diffs = diffAgainst(ref);
  console.log(report(diffs, ref));
  process.exitCode = diffs.some(d => d.status !== 'same') ? 1 : 0;
}
