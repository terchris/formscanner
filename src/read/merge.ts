// Box 4.4: one field list per form from the readers. The definition, where there is one, is the base:
// it is exact. Otherwise the HTML is. The other sources are matched onto it by field id, then by label,
// then by choices; they fill what the base lacks, and where they say otherwise both values are kept.
import type { Field, HiddenField, Reading, Source, Step } from '../types.ts';
import { assignNames, normLabel } from './names.ts';

export interface Merged {
  title: string | null;
  steps: Step[];
  fields: Field[];
  hiddenFields: HiddenField[];
  sources: Source[];
  notes: string[];
}

const idOf = (s: string | null) => (s ?? '').toLowerCase();

function choicesMatch(a: Field, b: Field): boolean {
  if (!a.choices?.length || !b.choices?.length) return false;
  const as = new Set(a.choices.map(c => normLabel(c.label)));
  const hit = b.choices.filter(c => as.has(normLabel(c.label))).length;
  return hit >= Math.max(1, Math.ceil(Math.min(a.choices.length, b.choices.length) / 2));
}

function findMatch(base: Field[], f: Field, taken: Set<Field>): Field | undefined {
  const free = base.filter(b => !taken.has(b));
  if (f.formId) { const m = free.find(b => b.formId && idOf(b.formId) === idOf(f.formId)); if (m) return m; }
  const l = normLabel(f.label);
  if (l) {
    const m = free.find(b => normLabel(b.label) === l) ?? free.find(b => { const bl = normLabel(b.label); return bl.length > 3 && l.length > 3 && (bl.startsWith(l) || l.startsWith(bl)); });
    if (m) return m;
  }
  return free.find(b => choicesMatch(b, f));
}

function fold(into: Field, other: Field, source: Source): void {
  if (!into.seenBy.includes(source)) into.seenBy.push(source);
  const differ = (prop: keyof Field, a: unknown, b: unknown) => {
    const d = into.disagreements.find(x => x.property === prop);
    if (d) d.bySource[source] = b;
    else into.disagreements.push({ property: prop, bySource: { [into.seenBy[0]]: a, [source]: b } });
  };
  if (into.label && other.label && normLabel(into.label) !== normLabel(other.label)
      && !normLabel(other.label).startsWith(normLabel(into.label)) && !normLabel(into.label).startsWith(normLabel(other.label))) {
    differ('label', into.label, other.label);
  }
  if (into.required === false && other.required === true) differ('required', false, true);
  into.label ??= other.label;
  into.formId ??= other.formId;
  into.maxLength ??= other.maxLength;
  into.pattern ??= other.pattern;
  if (into.required === null) into.required = other.required;
  if (!into.choices?.length && other.choices?.length) into.choices = other.choices;
  into.condition ??= other.condition;
}

export function merge(readings: (Reading | null)[]): Merged {
  const present = readings.filter((r): r is Reading => !!r);
  const def = present.find(r => r.source === 'definition');
  const html = present.find(r => r.source === 'html');
  const base = def ?? html ?? present[0];
  const notes = present.flatMap(r => r.notes);
  if (!base) return { title: null, steps: [{ number: 1, title: null, condition: null }], fields: [], hiddenFields: [], sources: [], notes };

  const fields = base.fields.map(f => ({ ...f, seenBy: [...f.seenBy], disagreements: [] as Field['disagreements'] }));
  for (const r of present) {
    if (r === base) continue;
    const taken = new Set<Field>();
    const unmatched: Field[] = [];
    for (const f of r.fields) {
      // A single box whose label is one of a checkboxes or radio field's choices is that choice, not a field.
      if (f.type === 'checkbox' || f.type === 'radio') {
        const l = normLabel(f.label);
        const owner = l && fields.find(b => (b.type === 'checkboxes' || b.type === 'radio') && b.choices?.some(c => normLabel(c.label) === l));
        if (owner && !(f.type === 'radio' && f.choices?.length)) { if (!owner.seenBy.includes(r.source)) owner.seenBy.push(r.source); continue; }
      }
      const m = findMatch(fields, f, taken);
      if (m) { taken.add(m); fold(m, f, r.source); } else unmatched.push(f);
    }
    if (!unmatched.length) continue;
    if (base === def) {
      // The definition is exact; what else the page shows is written down, not added.
      notes.push(`${r.source} shows ${unmatched.length} control(s) the definition does not name: ${unmatched.map(f => `"${f.label ?? f.formId ?? f.type}"`).join(', ')}`);
    } else {
      for (const f of unmatched) fields.push({ ...f, seenBy: [...f.seenBy] });
    }
  }

  assignNames(fields);
  // Conditions from the Microsoft Forms branches name the field they depend on, now that it has a name.
  for (const s of base.steps) {
    const from = (s.condition as any)?._from as Field | undefined;
    if (!s.condition || !from) continue;
    const named = fields.find(f => f.formId === from.formId);
    const cond = { text: s.condition.text, dependsOn: named?.name ?? null, values: s.condition.values };
    s.condition = cond;
    for (const f of fields) if (f.step === s.number && f.condition) f.condition = cond;
  }

  const hidden = new Map<string, HiddenField>();
  for (const r of present) for (const h of r.hiddenFields) if (!hidden.has(h.name)) hidden.set(h.name, h);

  const usedSteps = new Set(fields.map(f => f.step));
  const steps = base.steps.length ? base.steps : [...usedSteps].sort((a, b) => a - b).map(n => ({ number: n, title: null, condition: null }));
  return {
    title: def?.title ?? html?.title ?? null,
    steps: steps.map(s => ({ number: s.number, title: s.title, condition: s.condition })),
    fields,
    hiddenFields: [...hidden.values()],
    sources: [...new Set(present.filter(r => r.fields.length || r.source === 'definition').map(r => r.source))],
    notes,
  };
}
