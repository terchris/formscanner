// formscanner's own field names (D6): made from the Norwegian label, or the form's id when there
// is no label; lower case, a–z, 0–9 and _; unique within a form.

export function slugName(s: string): string {
  const base = s
    .toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48)
    .replace(/_+$/g, '');
  if (!base) return 'felt';
  return /^[a-z]/.test(base) ? base : `felt_${base}`;
}

/** A label as compared between sources: no trailing star or colon, single spaces, lower case. */
export function normLabel(s: string | null): string {
  return (s ?? '')
    // Microsoft Forms' screen-reader text in its labels: "Tekst med én linje.", "Enkeltvalg.", "Krever svar".
    .replace(/(tekst med (én|en|flere) linjer?|enkeltvalg|flervalg|rangering|dato|krever svar|single line text|multiple lines text|single choice|multiple choice|required to answer)\.?/gi, ' ')
    .replace(/^(required|mandatory|påkrevd)\s*-\s*/i, '')
    .replace(/\s*\(?\s*(påkrevd|obligatorisk|required)\s*\)?\s*$/i, '')
    .replace(/(krever svar|this question is required\.?)$/i, '')
    .replace(/[*:]+\s*$/g, '')
    .replace(/^\s*\*\s*/, '')
    .replace(/^\s*\d+\.\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Gives every field a unique name: from the label, else the form id; _2, _3 … on a repeat. */
export function assignNames<T extends { name: string; label: string | null; formId: string | null }>(fields: T[]): T[] {
  const used = new Map<string, number>();
  for (const f of fields) {
    const base = slugName(normLabel(f.label) || f.formId || 'felt');
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    f.name = n === 1 ? base : `${base}_${n}`;
  }
  return fields;
}
