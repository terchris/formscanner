// The HTML reader: controls as the page holds them, made into fields. Radios and checkboxes
// with one name become one field with choices; site chrome is left out; hidden fields are kept
// by name, their value only when it is not a token.
import { NONCE, OWNER, TOKEN } from '../scrub.ts';
import { newField, type Field, type FieldType, type HiddenField, type Reading } from '../types.ts';
import type { DomControl } from './dom.ts';

const TOKENISH_NAME = /token|csrf|xsrf|session|nonce|viewstate|eventvalidation|verification|g_ck|antiforgery|auth/i;

function fieldType(c: DomControl): FieldType {
  const hint = `${c.autocomplete ?? ''} ${c.name ?? ''} ${c.id ?? ''}`.toLowerCase();
  switch (c.type) {
    case 'email': return 'email';
    case 'tel': return 'tel';
    case 'number': case 'spinbutton': return 'number';
    case 'date': return 'date';
    case 'datetime-local': return 'datetime';
    case 'url': return 'url';
    case 'file': return 'file';
    case 'textarea': return 'textarea';
    case 'select': case 'combobox': case 'listbox': return 'select';
    case 'radio': case 'buttonchoice': return 'radio';
    case 'checkbox': case 'switch': return 'checkbox';
  }
  if (/postal-code|zip|postnr|postnummer|postcode/.test(hint)) return 'postcode';
  if (/email|e-post|epost/.test(hint)) return 'email';
  if (/\btel\b|phone|mobil|telefon/.test(hint)) return 'tel';
  if (/amount|belop|beløp/.test(hint)) return 'amount';
  return 'text';
}

export interface HtmlReading extends Reading {
  /** Controls left out as site chrome, by reason, for the run record. */
  chrome: Record<string, number>;
}

export function readHtml(controls: DomControl[], title: string | null = null): HtmlReading {
  const fields: Field[] = [];
  const hiddenFields: HiddenField[] = [];
  const chrome: Record<string, number> = {};
  const groups = new Map<string, Field>();

  for (const c of controls) {
    if (c.type === 'hidden') {
      if (!c.name) continue;
      const v = c.value ?? '';
      const tokenLike = [TOKEN, NONCE, OWNER].some(m => v.includes(m)) || TOKENISH_NAME.test(c.name);
      if (!hiddenFields.some(h => h.name === c.name)) hiddenFields.push({ name: c.name, value: tokenLike ? null : v, tokenLike, seenBy: ['html'] });
      continue;
    }
    if (c.chrome) { chrome[c.chrome] = (chrome[c.chrome] ?? 0) + 1; continue; }
    const step = c.step ?? 1;
    const grouped = c.type === 'radio' || c.type === 'buttonchoice' || (c.type === 'checkbox' && !!c.name && controls.filter(o => o.type === 'checkbox' && o.name === c.name && !o.chrome).length > 1);
    if (grouped) {
      const key = `${c.type}|${c.name ?? c.group ?? ''}|${step}`;
      let f = groups.get(key);
      if (!f) {
        f = newField('html', {
          label: c.group ?? c.label, type: c.type === 'checkbox' ? 'checkboxes' : 'radio', formId: c.name || null,
          required: c.required, choices: [], step,
        });
        groups.set(key, f);
        fields.push(f);
      }
      if (c.required) f.required = true;
      const label = c.label ?? c.value ?? '';
      if (!f.choices!.some(x => x.label === label)) f.choices!.push({ value: c.value, label });
      continue;
    }
    fields.push(newField('html', {
      label: c.label ?? c.placeholder, type: fieldType(c), formId: c.name || c.id || null, required: c.required,
      maxLength: c.maxLength, pattern: c.pattern, step,
      choices: c.options ? c.options.filter(o => o.value !== '' || o.label !== '').map(o => ({ value: o.value, label: o.label })) : null,
    }));
  }
  // A label ending in * marks the field required, whatever the attributes say.
  for (const f of fields) if (/\*\s*$/.test(f.label ?? '') || /^\s*\*/.test(f.label ?? '') || /^(required|mandatory)\s*-/i.test(f.label ?? '')) f.required = true;

  // An indexed set (Member.FamilyMembers[0..7].FirstName) is one field per detail, repeated.
  const byPattern = new Map<string, Field[]>();
  for (const f of fields) {
    if (!f.formId || !/\[\d+\]/.test(f.formId)) continue;
    const p = f.formId.replace(/\[\d+\]/g, '[n]');
    byPattern.set(p, [...(byPattern.get(p) ?? []), f]);
  }
  for (const [p, group] of byPattern) {
    if (group.length < 2) continue;
    const [first, ...rest] = group;
    first.formId = p;
    first.condition = { text: `repeated ${group.length} times on the page, once per person added (${p})`, dependsOn: null, values: [] };
    if (rest.some(f => f.required)) first.required = true;
    for (const f of rest) fields.splice(fields.indexOf(f), 1);
  }

  // A single checkbox whose label speaks of consent is a consent.
  for (const f of fields) if (f.type === 'checkbox' && /samtykke|godtar|consent|personvern/i.test(f.label ?? '')) f.type = 'consent';

  const steps = [...new Set(fields.map(f => f.step))].sort((a, b) => a - b).map(n => ({ number: n, title: null, condition: null }));
  return { source: 'html', title, steps: steps.length ? steps : [{ number: 1, title: null, condition: null }], fields, hiddenFields, notes: [], chrome };
}
