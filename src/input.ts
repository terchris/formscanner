// Reads input/forms.csv and gives one entry per distinct FormURL, with its form key
// and the rows it came from.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export interface FormEntry {
  /** Stable name for the form's files, made from the FormURL alone. */
  key: string;
  formUrl: string;
  /** Line numbers in forms.csv (the header is line 1). */
  rows: number[];
  /** The `Lenke (rk.no)` values of those rows, empty ones left out. */
  linkedFrom: string[];
}

/** Query parameters that only track where a visitor came from; they do not pick the form. */
const TRACKING_PARAMS = new Set(['fbclid', 'typeform-source', 'route', 'gclid']);

/** Parses one CSV line with two columns; the second may contain commas only if quoted. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const cells: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') quoted = false;
        else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { cells.push(cur); cur = ''; }
      else cur += c;
    }
    cells.push(cur);
    out.push(cells.map(s => s.trim()));
  }
  return out;
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * The form key: host, then the whole path, made safe for a file name. When the query
 * picks the form (an id, a sys_id), the first 8 hex of its SHA-256 are added, so two forms
 * on one generic page get two keys. Depends on the FormURL alone, so a new row in
 * forms.csv never renames another form.
 */
export function formKey(formUrl: string): string {
  const u = new URL(formUrl);
  const path = slug(decodeURIComponent(u.pathname).replace(/\//g, ' ')) || 'root';
  const kept = [...u.searchParams.entries()]
    .filter(([k]) => !TRACKING_PARAMS.has(k.toLowerCase()))
    .sort(([a], [b]) => a.localeCompare(b));
  let key = `${slug(u.hostname)}--${path}`;
  if (kept.length > 0) {
    const q = kept.map(([k, v]) => `${k}=${v}`).join('&');
    key += '--' + createHash('sha256').update(q).digest('hex').slice(0, 8);
  }
  return key;
}

export function readForms(csvPath: string): FormEntry[] {
  const rows = parseCsv(readFileSync(csvPath, 'utf8'));
  const header = rows[0];
  const iLink = header.indexOf('Lenke (rk.no)');
  const iForm = header.indexOf('FormURL');
  if (iLink < 0 || iForm < 0) throw new Error(`${csvPath}: needs the columns "Lenke (rk.no)" and "FormURL"`);
  const byUrl = new Map<string, FormEntry>();
  rows.slice(1).forEach((r, n) => {
    const formUrl = r[iForm];
    if (!formUrl) return;
    let e = byUrl.get(formUrl);
    if (!e) {
      e = { key: formKey(formUrl), formUrl, rows: [], linkedFrom: [] };
      byUrl.set(formUrl, e);
    }
    e.rows.push(n + 2);
    if (r[iLink]) e.linkedFrom.push(r[iLink]);
  });
  const forms = [...byUrl.values()];
  const seen = new Map<string, string>();
  for (const f of forms) {
    const other = seen.get(f.key);
    if (other) throw new Error(`two FormURLs give the form key ${f.key}: ${other} and ${f.formUrl}`);
    seen.set(f.key, f.formUrl);
  }
  return forms;
}
