// The walker on small local pages, offline, made to tempt it: it must find every field, type only
// where a step needs it, and never press a final submit or reach a payment page.
process.env.FORMSCANNER_SETTLE_MS = '100';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { walk } from '../src/walk/walker.ts';
import { TEST } from '../src/walk/testvalues.ts';

const TWO_STEPS = `<!doctype html><html><body>
<form id="f" onsubmit="window.__submitted = true; return false;">
  <section id="s1">
    <label for="navn">Fornavn *</label><input id="navn" name="navn" required>
    <fieldset><legend>Har du bil?</legend>
      <input type="radio" id="bil-ja" name="bil" value="ja" onclick="document.getElementById('merke-wrap').style.display='block'"><label for="bil-ja">Ja</label>
      <input type="radio" id="bil-nei" name="bil" value="nei" onclick="document.getElementById('merke-wrap').style.display='none'"><label for="bil-nei">Nei</label>
    </fieldset>
    <div id="merke-wrap" style="display:none"><label for="merke">Bilmerke</label><input id="merke" name="merke"></div>
    <button type="button" id="neste" onclick="if (document.getElementById('navn').value) { s1.style.display='none'; s2.style.display='block'; }">Neste</button>
  </section>
  <section id="s2" style="display:none">
    <label for="epost">E-post</label><input type="email" id="epost" name="epost">
    <label><input type="checkbox" name="samtykke"> Jeg samtykker til lagring</label>
    <button type="submit" onclick="window.__pressed = true">Send</button>
  </section>
</form></body></html>`;

const TO_VIPPS = `<!doctype html><html><body>
<label for="b">Beløp</label><input id="b" name="b" value="300">
<button type="button" onclick="location.href='https://api.vipps.no/dwo-api-application/v1/deeplink/x'">Neste</button>
</body></html>`;

let browser: Browser;
let ctx: BrowserContext;
async function pageWith(html: string): Promise<Page> {
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: 'domcontentloaded' });
  return p;
}

beforeAll(async () => {
  browser = await chromium.launch();
  ctx = await browser.newContext();
});
afterAll(async () => { await browser.close(); });

describe('the walker on a two-step form', { timeout: 60_000 }, () => {
  it('finds every field, with the step and the choice that shows it, and stops at Send without pressing it', async () => {
    const page = await pageWith(TWO_STEPS);
    const w = await walk(page, ctx, 'test--two-steps');
    expect(await page.evaluate(() => ({ s: (window as any).__submitted ?? false, p: (window as any).__pressed ?? false }))).toEqual({ s: false, p: false });
    expect(w.result).toBe('stopped');
    expect(w.stoppedAt).toMatchObject({ reason: 'final-submit', step: 2 });

    const f = (label: string) => w.reading.fields.find(x => x.label === label);
    expect(f('Fornavn *')).toMatchObject({ step: 1, required: true });
    expect(f('Har du bil?')).toMatchObject({ step: 1, type: 'radio' });
    expect(f('Bilmerke')).toMatchObject({ step: 1, condition: { values: ['Ja'] } });
    expect(f('E-post')).toMatchObject({ step: 2, type: 'email' });
    expect(w.reading.fields.find(x => x.type === 'consent')?.step).toBe(2);
  });
  it('types a test value only where the step would not move, and says so', async () => {
    const page = await pageWith(TWO_STEPS);
    const w = await walk(page, ctx, 'test--two-steps');
    const typed = w.actions.filter(a => a.what === 'typed');
    expect(typed).toEqual([{ step: 1, what: 'typed', target: 'Fornavn *', value: TEST.firstName }]);
    expect(w.actions.some(a => a.what === 'typed' && a.step === 2)).toBe(false);
  });
});

const EPISERVER = `<!doctype html><html><body><form>
<label for="n">Fornavn</label><input id="n" name="n">
<button type="submit" name="submit" value="57ad1123-5c03-4df3-b887-bcbbc80cbec0" onclick="window.__pressed = true; return false;">Send</button>
</form></body></html>`;
const NO_WORDS = `<!doctype html><html><body><form>
<label for="n">Fornavn</label><input id="n" name="n">
<button onclick="window.__pressed = true; return false;">➜</button>
</form></body></html>`;

describe('a submit button the walker does not know by its words', { timeout: 60_000 }, () => {
  for (const [name, html] of [['Episerver, whose value is an id', EPISERVER], ['a button with no words', NO_WORDS]] as const) {
    it(`${name}: final, not pressed`, async () => {
      const page = await pageWith(html);
      const w = await walk(page, ctx, 'test--submit');
      expect(w.stoppedAt).toMatchObject({ reason: 'final-submit', step: 1 });
      expect(await page.evaluate(() => (window as any).__pressed ?? false)).toBe(false);
    });
  }
});

describe('the walker and a payment page', { timeout: 60_000 }, () => {
  it('stops before Vipps loads', async () => {
    const page = await pageWith(TO_VIPPS);
    const w = await walk(page, ctx, 'test--vipps');
    expect(w.stoppedAt).toMatchObject({ reason: 'payment' });
    expect(w.requests.some(r => r.stopped && r.url.includes('vipps.no'))).toBe(true);
    expect(page.url()).not.toContain('vipps.no');
  });
});

import { combine } from '../src/run.ts';
describe('two branches combined (Q18)', () => {
  it('a field only the second branch showed gets that branch as its condition', () => {
    const f = (label: string) => ({ name: '', formId: null, label, type: 'text' as const, required: null, choices: null, maxLength: null, pattern: null, step: 2, condition: null, seenBy: ['walk' as const], disagreements: [] });
    const w = (labels: string[]) => ({ result: 'stopped' as const, stoppedAt: { reason: 'final-submit' as const, detail: 'x', step: 2 }, reading: { source: 'walk' as const, title: null, steps: [{ number: 1, title: null, condition: null }, { number: 2, title: null, condition: null }], fields: labels.map(f), hiddenFields: [], notes: [] }, actions: [], requests: [], snapshots: [], rendered: [], notes: [], atStop: null });
    const c = combine([{ name: 'Gi med Vipps', w: w(['Beløp']) }, { name: 'Gi med AvtaleGiro', w: w(['Beløp', 'Kontonummer']) }]);
    expect(c.reading.fields.map(x => x.label)).toEqual(['Beløp', 'Kontonummer']);
    expect(c.reading.fields[0].condition).toBeNull();
    expect(c.reading.fields[1].condition).toMatchObject({ values: ['Gi med AvtaleGiro'] });
    expect(c.notes.some(n => n.startsWith('branch Gi med AvtaleGiro'))).toBe(true);
  });
});
