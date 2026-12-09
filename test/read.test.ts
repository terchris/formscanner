// The readers on the saved pages of 2026-12-09, offline. The expectations are the ones the plan
// names (box 7.2) and the gap check's (section 7 of the investigation).
import { readFileSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { offlineContext, readSaved, type FormReading } from '../src/read/index.ts';
import { readMsForms } from '../src/read/definitions.ts';
import { parseAria } from '../src/read/snapshot.ts';

const FIX = 'test/fixtures/2026-12-09';
const urls = new Map(readFileSync('output/pages/index.csv', 'utf8').trim().split('\n').slice(1).map(l => l.split(',') as [string, string]));

let browser: Browser;
let ctx: BrowserContext;
const cache = new Map<string, FormReading>();
async function read(key: string): Promise<FormReading> {
  if (!cache.has(key)) cache.set(key, await readSaved(ctx, `${FIX}/${key}`, urls.get(key)!));
  return cache.get(key)!;
}
const field = (r: FormReading, name: string) => r.fields.find(f => f.name === name);

beforeAll(async () => { browser = await chromium.launch(); ctx = await offlineContext(browser); });
afterAll(async () => { await browser.close(); });

describe('Microsoft Forms', () => {
  it('form 02: the 11 questions of the definition, choices from questionInfo', async () => {
    const r = await read('forms.office.com--pages-responsepage.aspx--42ac3fb7');
    expect(r.fields).toHaveLength(11);
    expect(field(r, 'fylke')?.type).toBe('select');
    expect(field(r, 'fylke')?.choices?.length).toBeGreaterThan(10);
    expect(field(r, 'kjonn')?.choices?.map(c => c.label)).toEqual(['Mann', 'Kvinne']);
    expect(r.fields.every(f => f.seenBy.includes('definition'))).toBe(true);
  });
  it('ASOR: sections are steps, and a branch is the condition of the section it leads to', async () => {
    const r = await read('forms.cloud.microsoft--pages-responsepage.aspx--a8f52aaf');
    expect(r.steps).toHaveLength(3);
    const gate = r.fields[0];
    expect(gate.label).toBe('Er du frivillig i Røde Kors Hjelpekorps?');
    expect(r.steps[1].condition).toMatchObject({ dependsOn: gate.name, values: ['Ja'] });
    expect(r.steps[2].condition).toMatchObject({ dependsOn: gate.name, values: ['Nei'] });
    expect(r.fields.filter(f => f.step === 2).every(f => f.condition?.values[0] === 'Ja')).toBe(true);
  });
  it('reads a definition without sections as one step', () => {
    const r = readMsForms({ title: 'T', questions: [{ id: 'a', order: 1, type: 'Question.TextField', title: 'Navn', required: true, questionInfo: '{}' }] });
    expect(r.steps).toEqual([{ number: 1, title: null, condition: null }]);
  });
});

describe('HubSpot', () => {
  it('3 fields and the consent from legalConsentOptions', async () => {
    const r = await read('139679522.hs-sites-eu1.com--pamelding-nyhetsbrev-0');
    expect(r.fields.map(f => f.formId)).toEqual(['firstname', 'lastname', 'email', expect.stringMatching(/^LEGAL_CONSENT/)]);
    expect(r.fields.map(f => f.type)).toEqual(['text', 'text', 'email', 'consent']);
    expect(r.fields.every(f => f.required)).toBe(true);
  });
});

describe('Typeform', () => {
  it('2 questions: contact info (first name, email) and the school level', async () => {
    const r = await read('folkerett.typeform.com--nyhetsbrev');
    expect(r.steps).toHaveLength(2);
    expect(r.fields.map(f => f.type)).toEqual(['text', 'email', 'radio']);
    expect(r.fields[2].choices).toHaveLength(6);
  });
});

describe('rodekors.no', () => {
  it('a giving page: its amount, and none of the site chrome', async () => {
    const r = await read('www.rodekors.no--stott-arbeidet-rode-kors-giver');
    expect(r.fields.map(f => f.type).sort()).toEqual(['amount', 'radio']);
    expect(r.chrome).toMatchObject({ 'cookie banner': 4, search: 1, 'spam trap': 1 });
    expect(r.hiddenFields.find(h => h.name === 'session_id')).toMatchObject({ value: null, tokenLike: true });
  });
  it('no form anywhere lists the spam traps, the feedback question or a CAPTCHA answer', async () => {
    for (const key of urls.keys()) {
      const r = await read(key);
      const bad = r.fields.filter(f => /^(hpot|q|feedback-.*|g-recaptcha-response|h-captcha-response)$/.test(f.formId ?? '')
        || /fant du det du lette etter|spamfilter|ikke for mennesker/i.test(f.label ?? ''));
      expect(bad.map(f => `${key}: ${f.formId}`)).toEqual([]);
    }
  }, 120_000);
  it('the business page keeps its real Kommentar field, named comment like the membership page\'s trap', async () => {
    const r = await read('www.rodekors.no--stott-arbeidet-for-bedrifter');
    expect(r.fields.some(f => f.formId === 'comment')).toBe(true);
  });
  it('membership giro: required from the server\'s attributes, and the persons folded into one repeated set', async () => {
    const r = await read('www.rodekors.no--bli-medlem-medlem-giro');
    expect(field(r, 'fornavn')).toMatchObject({ formId: 'Member.FirstName', required: true });
    const repeated = r.fields.filter(f => f.formId?.includes('FamilyMembers[n]'));
    expect(repeated.map(f => f.formId)).toEqual(expect.arrayContaining(['Member.FamilyMembers[n].FirstName', 'Member.FamilyMembers[n].Email']));
    expect(repeated.every(f => f.condition?.text.startsWith('repeated'))).toBe(true);
  });
  it('blood donor: the ten-step quiz, each question with its own text', async () => {
    const r = await read('www.rodekors.no--gi-blod-bli-blodgiver');
    expect(r.fields).toHaveLength(10);
    expect(r.fields.map(f => f.step)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(r.fields[0]).toMatchObject({ label: 'Veier du 50 kg eller mer?', type: 'radio' });
    expect(r.fields.every(f => !/^spørsmål \d+$/i.test(f.label ?? ''))).toBe(true);
  });
  it('hent-hjemme: the form in its frame is read', async () => {
    const r = await read('www.rodekors.no--stott-arbeidet-toy-og-tekstiler-hent-hjemme');
    expect(r.fields.length).toBeGreaterThan(0);
  });
});

describe('every saved form', () => {
  it('reads without error, and every field has a unique name', async () => {
    for (const key of urls.keys()) {
      const r = await read(key);
      const names = r.fields.map(f => f.name);
      expect(new Set(names).size, key).toBe(names.length);
      expect(names.every(n => /^[a-z][a-z0-9_]*$/.test(n)), key).toBe(true);
    }
  }, 120_000);
});

describe('parseAria', () => {
  it('keeps the radiogroup a radio sits in', () => {
    const c = parseAria('### frame x\n- radiogroup "Fant du det du lette etter?":\n  - radio "Ja"\n- textbox "Fornavn *"\n');
    expect(c).toEqual([
      { role: 'radio', name: 'Ja', group: 'Fant du det du lette etter?', frame: 'x' },
      { role: 'textbox', name: 'Fornavn *', group: null, frame: 'x' },
    ]);
  });
});

describe('a checkboxes field and the single boxes the snapshot sees', () => {
  it('Episerver testament page: the three boxes are the choices of one field, not fields of their own', async () => {
    const r = await read('www.rodekors.no--stott-arbeidet-testamentariske-gaver');
    const boxes = r.fields.filter(f => f.type === 'checkboxes');
    expect(boxes).toHaveLength(1);
    expect(boxes[0].choices).toHaveLength(3);
    expect(r.fields.filter(f => f.type === 'checkbox')).toEqual([]);
  });
});
