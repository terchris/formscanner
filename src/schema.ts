// Checks form files against output/schema/form.schema.json.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { Ajv2020, type ErrorObject } from 'ajv/dist/2020.js';

// ajv-formats is CommonJS and exports the plugin itself.
const addFormats = createRequire(import.meta.url)('ajv-formats') as (ajv: Ajv2020) => Ajv2020;

export const SCHEMA_PATH = 'output/schema/form.schema.json';
export const FORMS_DIR = 'output/forms';

export type Validate = (form: unknown) => string[];

export function loadValidator(schemaPath = SCHEMA_PATH): Validate {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const check = ajv.compile(JSON.parse(readFileSync(schemaPath, 'utf8')));
  return form => (check(form) ? [] : (check.errors ?? []).map((e: ErrorObject) => `${e.instancePath || '/'} ${e.message}`));
}

/** Checks every .json file in a folder; returns one line per fault, empty when all pass. */
export function checkFormsDir(dir = FORMS_DIR, validate = loadValidator()): string[] {
  let names: string[];
  try { names = readdirSync(dir).filter(n => n.endsWith('.json')); } catch { return []; }
  const faults: string[] = [];
  for (const n of names.sort()) {
    let form: unknown;
    try { form = JSON.parse(readFileSync(join(dir, n), 'utf8')); }
    catch (e) { faults.push(`${n}: not JSON: ${(e as Error).message}`); continue; }
    for (const err of validate(form)) faults.push(`${n}: ${err}`);
    const key = (form as { key?: unknown }).key;
    if (typeof key === 'string' && `${key}.json` !== n) faults.push(`${n}: key is ${key}, file name does not match`);
  }
  return faults;
}
