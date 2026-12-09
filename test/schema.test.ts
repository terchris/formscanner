import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkFormsDir, loadValidator } from '../src/schema.ts';

const validate = loadValidator();

/** A form in the shape of the HubSpot newsletter, as its definition gave it on 2026-12-09. */
function sample(): any {
  return {
    schemaVersion: 1,
    key: '139679522.hs-sites-eu1.com--pamelding-nyhetsbrev-0',
    formUrl: 'https://139679522.hs-sites-eu1.com/p%C3%A5melding-nyhetsbrev-0',
    rows: [19],
    linkedFrom: ['https://www.rodekors.no/stott-arbeidet/toy-og-tekstiler/nyhetsbrev/'],
    platform: 'hubspot',
    platformFormId: '26e90439-54d1-4356-a067-f8f2a69cc016',
    title: 'Vi vil gjerne holde deg oppdatert',
    read: {
      at: '2026-12-09T12:00:00Z',
      finalUrl: 'https://139679522.hs-sites-eu1.com/p%C3%A5melding-nyhetsbrev-0',
      httpStatus: 200,
      clientName: 'formscanner/0.1.0',
      sources: ['definition', 'snapshot'],
      walk: { result: 'stopped', stoppedAt: { step: 1, reason: 'final-submit', detail: 'Send' } },
      typedTestValues: false,
    },
    steps: [{ number: 1, title: null, condition: null }],
    fields: [
      field('fornavn', 'firstname', 'Fornavn', 'text'),
      field('etternavn', 'lastname', 'Etternavn', 'text'),
      field('epost', 'email', 'E-post', 'email'),
      { ...field('samtykke_markedsforing', null, 'Jeg godtar å motta markedsføring …', 'consent'), seenBy: ['definition', 'snapshot'] },
    ],
    hiddenFields: [],
    notRead: [],
  };
}
function field(name: string, formId: string | null, label: string, type: string) {
  return {
    name, formId, label, type, required: true, choices: null, maxLength: null, pattern: null,
    step: 1, condition: null, seenBy: ['definition'], disagreements: [],
  };
}

describe('form.schema.json', () => {
  it('takes a whole form', () => {
    expect(validate(sample())).toEqual([]);
  });
  it('refuses a property it does not know', () => {
    const f = sample(); f.fields[0].colour = 'red';
    expect(validate(f).join()).toMatch(/additional properties/);
  });
  it('refuses a field with a property left out', () => {
    const f = sample(); delete f.fields[0].required;
    expect(validate(f).join()).toMatch(/required/);
  });
  it('refuses a type it does not know, and a bad field name', () => {
    const f = sample(); f.fields[0].type = 'colour'; f.fields[1].name = 'Etter navn';
    const errs = validate(f).join('\n');
    expect(errs).toMatch(/fields\/0\/type/);
    expect(errs).toMatch(/fields\/1\/name/);
  });
  it('refuses a stopped walk without where, and a complete walk with one', () => {
    const a = sample(); delete a.read.walk.stoppedAt;
    expect(validate(a)).not.toEqual([]);
    const b = sample(); b.read.walk.result = 'complete';
    expect(validate(b)).not.toEqual([]);
  });
  it('never keeps the value of a token-like hidden field', () => {
    const f = sample();
    f.hiddenFields = [{ name: '__RequestVerificationToken', value: 'abc', tokenLike: true, seenBy: ['html'] }];
    expect(validate(f)).not.toEqual([]);
    f.hiddenFields[0].value = null;
    expect(validate(f)).toEqual([]);
  });
  it('wants two sources in a disagreement', () => {
    const f = sample();
    f.fields[0].disagreements = [{ property: 'label', bySource: { definition: 'Fornavn' } }];
    expect(validate(f)).not.toEqual([]);
    f.fields[0].disagreements[0].bySource.snapshot = 'Fornavn*';
    expect(validate(f)).toEqual([]);
  });
});

describe('output/forms/', () => {
  it('meets the schema (empty until phase 6)', () => {
    expect(checkFormsDir()).toEqual([]);
  });
});

describe('checkFormsDir', () => {
  it('names each file that fails, and a file whose name is not its key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'formscanner-'));
    const good = sample();
    writeFileSync(join(dir, `${good.key}.json`), JSON.stringify(good));
    writeFileSync(join(dir, 'wrong-name.json'), JSON.stringify(good));
    const bad = sample(); bad.key = 'x.no--y'; delete bad.title;
    writeFileSync(join(dir, 'x.no--y.json'), JSON.stringify(bad));
    const faults = checkFormsDir(dir, validate);
    expect(faults.some(f => f.startsWith('wrong-name.json: key is'))).toBe(true);
    expect(faults.some(f => f.startsWith('x.no--y.json:') && /title/.test(f))).toBe(true);
    expect(faults.some(f => f.startsWith(`${good.key}.json`))).toBe(false);
  });
});
