// The snapshot reader: the accessibility snapshot (aria.yaml), which gives the label a person sees.
// Site chrome is left out by the labels it always has on these sites.
import { newField, type Field, type FieldType, type Reading } from '../types.ts';

export interface SnapControl {
  role: string;
  name: string;
  /** The radiogroup or group it sits in, when there is one. */
  group: string | null;
  frame: string;
}

const CONTROL_ROLES = new Set(['textbox', 'combobox', 'checkbox', 'radio', 'spinbutton', 'listbox', 'switch', 'slider', 'searchbox']);

/** Labels of site chrome on rodekors.no and the platforms: the cookie banner, the feedback question, search. */
const CHROME = [
  /^nødvendige$/i, /^funksjonelle$/i, /^statistiske$/i, /^markedsføring$/i,
  /^søk( etter)?:?$/i, /^søk$/i, /^spamfilter/i, /^har du forslag til forbedringer/i,
];
const CHROME_GROUP = [/^fant du det du lette etter/i];

export function parseAria(yaml: string): SnapControl[] {
  const out: SnapControl[] = [];
  let frame = '';
  const groups: { indent: number; name: string }[] = [];
  for (const line of yaml.split('\n')) {
    const fm = /^### frame (.*)$/.exec(line);
    if (fm) { frame = fm[1]; groups.length = 0; continue; }
    const m = /^(\s*)- ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?/.exec(line);
    if (!m) continue;
    const indent = m[1].length;
    while (groups.length && groups[groups.length - 1].indent >= indent) groups.pop();
    const role = m[2];
    const name = (m[3] ?? '').replace(/\\"/g, '"');
    if (role === 'radiogroup' || role === 'group') { groups.push({ indent, name }); continue; }
    if (CONTROL_ROLES.has(role)) out.push({ role, name, group: groups.at(-1)?.name || null, frame });
  }
  return out;
}

export function isChrome(c: SnapControl): boolean {
  return CHROME.some(r => r.test(c.name)) || (!!c.group && CHROME_GROUP.some(r => r.test(c.group!)));
}

export function readSnapshot(yaml: string): Reading {
  const controls = parseAria(yaml).filter(c => !isChrome(c) && c.role !== 'searchbox');
  const fields: Field[] = [];
  const groups = new Map<string, Field>();
  for (const c of controls) {
    if (c.role === 'radio') {
      const key = c.group ?? '(no group)';
      let f = groups.get(key);
      if (!f) { f = newField('snapshot', { label: c.group, type: 'radio', choices: [] }); groups.set(key, f); fields.push(f); }
      f.choices!.push({ value: null, label: c.name });
      continue;
    }
    const type: FieldType = c.role === 'checkbox' || c.role === 'switch' ? 'checkbox'
      : c.role === 'combobox' || c.role === 'listbox' ? 'select'
      : c.role === 'spinbutton' || c.role === 'slider' ? 'number' : 'text';
    fields.push(newField('snapshot', { label: c.name || null, type }));
  }
  return { source: 'snapshot', title: null, steps: [{ number: 1, title: null, condition: null }], fields, hiddenFields: [], notes: [] };
}
