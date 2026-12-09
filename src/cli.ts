// npm run scan                 read every form in input/forms.csv
// npm run scan -- <form key>   read one form
// npm run scan -- --list       list the forms and their keys, read nothing
// npm run scan -- --check      check output/forms/ against the schema, read nothing
// npm run scan -- --no-walk    visit only: no clicks, no typing, nothing sent
// npm run scan -- --output-only  rebuild forms/, overview.csv, not-read.md from the saved pages; no visits
import { readForms } from './input.ts';
import { checkFormsDir } from './schema.ts';
import { run } from './run.ts';
import { buildOutput } from './output.ts';

const CSV = 'input/forms.csv';

async function main(argv: string[]): Promise<number> {
  const forms = readForms(CSV);
  if (argv.includes('--check')) return check();
  if (argv.includes('--output-only')) return output(forms);
  if (argv.includes('--list')) {
    for (const f of forms) console.log(`${f.key}\t${f.formUrl}`);
    return 0;
  }
  const wanted = argv.filter(a => !a.startsWith('--'));
  const chosen = wanted.length ? forms.filter(f => wanted.includes(f.key)) : forms;
  const unknown = wanted.filter(w => !forms.some(f => f.key === w));
  if (unknown.length) {
    console.error(`no form with the key: ${unknown.join(', ')}  (npm run scan -- --list)`);
    return 2;
  }
  const record = await run(chosen, forms, s => console.error(s), argv.includes('--no-walk'));
  const failed = record.forms.filter(f => f.errors.length).length;
  // The output is made for every form from what is saved, whichever were read this time.
  const out = await output(forms);
  return out || (failed ? 4 : 0);
}

async function output(forms: Parameters<typeof buildOutput>[0]): Promise<number> {
  const faults = await buildOutput(forms, s => console.error(s));
  for (const f of faults) console.error(`schema: ${f}`);
  // The scan's last step: every form file must meet the schema.
  return faults.length ? 3 : check();
}

function check(): number {
  const faults = checkFormsDir();
  for (const f of faults) console.error(`schema: ${f}`);
  if (faults.length) console.error(`schema: ${faults.length} fault(s) in output/forms/`);
  return faults.length ? 3 : 0;
}

process.exitCode = await main(process.argv.slice(2));
