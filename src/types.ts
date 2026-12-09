// The shapes of output/schema/form.schema.json, in TypeScript.

export type Source = 'definition' | 'html' | 'snapshot' | 'walk';

export type FieldType =
  | 'text' | 'textarea' | 'email' | 'tel' | 'number' | 'date' | 'datetime' | 'postcode' | 'url'
  | 'select' | 'radio' | 'checkbox' | 'checkboxes' | 'consent' | 'rating' | 'file' | 'amount' | 'other';

export interface Condition {
  text: string;
  dependsOn: string | null;
  values: string[];
}

export interface Choice {
  value: string | null;
  label: string;
}

export interface Field {
  name: string;
  formId: string | null;
  label: string | null;
  type: FieldType;
  required: boolean | null;
  choices: Choice[] | null;
  maxLength: number | null;
  pattern: string | null;
  step: number;
  condition: Condition | null;
  seenBy: Source[];
  disagreements: { property: string; bySource: Partial<Record<Source, unknown>> }[];
}

export interface Step {
  number: number;
  title: string | null;
  condition: Condition | null;
}

export interface HiddenField {
  name: string;
  value: string | null;
  tokenLike: boolean;
  seenBy: Source[];
}

/** What one reader found: fields in its own words, before names are made unique. */
export interface Reading {
  source: Source;
  title: string | null;
  steps: Step[];
  fields: Field[];
  hiddenFields: HiddenField[];
  notes: string[];
}

/** A field before it is merged: the same shape, with the source it came from. */
export function newField(source: Source, f: Partial<Field> & Pick<Field, 'label' | 'type'>): Field {
  return {
    name: '', formId: null, required: null, choices: null, maxLength: null, pattern: null, step: 1,
    condition: null, disagreements: [], ...f, seenBy: [source],
  };
}
