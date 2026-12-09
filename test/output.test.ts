// Phase 6: every form built from the saved pages of 2026-12-09 meets the schema; the overview and
// not-read.md say what they should.
import { chromium, type Browser, type BrowserContext } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readForms } from '../src/input.ts';
import { offlineContext } from '../src/read/index.ts';
import { buildForm, notReadMd, overview, type FormDoc } from '../src/output.ts';
import { loadValidator } from '../src/schema.ts';

const forms = readForms('input/forms.csv');
let browser: Browser;
let ctx: BrowserContext;
const docs: FormDoc[] = [];
const remarks: { key: string; notes: string[] }[] = [];

beforeAll(async () => {
  browser = await chromium.launch();
  ctx = await offlineContext(browser);
  for (const f of forms) {
    const b = await buildForm(ctx, f, 'test/fixtures/2026-12-09');
    if (b) { docs.push(b.doc); remarks.push(b.remarks); }
  }
}, 180_000);
afterAll(async () => { await browser.close(); });

describe('forms/<key>.json, from the fixtures', () => {
  it('all 32 are built and meet the schema', () => {
    const validate = loadValidator();
    expect(docs).toHaveLength(32);
    expect(docs.flatMap(d => validate(d).map(e => `${d.key}: ${e}`))).toEqual([]);
  });
  it('a form not walked says so in notRead', () => {
    const d = docs.find(x => x.key === 'www.rodekors.no--sentrene')!;
    expect(d.read.walk.result).toBe('not-walked');
    expect(d.notRead.some(n => /not walked/.test(n.reason))).toBe(true);
  });
  it('keeps the rows and pages a form came from', () => {
    const d = docs.find(x => x.key === 'www.mittrodekors.no--innmelding')!;
    expect(d.rows).toEqual([2, 26]);
    expect(d.linkedFrom).toHaveLength(2);
  });
  it('Microsoft Forms: the platform form id, and labels matched despite the screen-reader text', () => {
    const d = docs.find(x => x.key === 'forms.cloud.microsoft--e-funxpe782h')!;
    expect(d.platformFormId).toMatch(/^nvRN0_/);
    expect(d.fields.filter(f => f.disagreements.some(x => x.property === 'label'))).toEqual([]);
  });
});

describe('overview.csv', () => {
  it('forms across, fields down, the shared fields first, R for required', () => {
    const lines = overview(docs).trim().split('\n');
    expect(lines[0].split(',').slice(0, 3)).toEqual(['field', 'label', 'forms']);
    expect(lines[0].split(',')).toHaveLength(3 + 32);
    expect(lines[1].split(',')[0]).toBe('fornavn');
    expect(lines.slice(1).every(l => /,(R|x|)(,|$)/.test(l))).toBe(true);
  });
});

describe('not-read.md', () => {
  it('names the workbook\'s Agenda row, reported not corrected', () => {
    expect(notReadMd(docs, remarks, forms)).toMatch(/Agenda.*reported, not corrected/);
  });
});
