// Box 2.3: a label that is the field's own value (ServiceNow labels a date box with the date it holds)
// is not taken; the nearest label above is. Otherwise the field's name changes every run.
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readControls } from '../src/read/dom.ts';
import { readHtml } from '../src/read/html.ts';

const VARSLE = `<!doctype html><html><body><div class="form-group">
  <label class="required">*</label><label for="tidspunkt_for_hendelse" id="tidspunkt_for_hendelse_label">When did the incident take place?</label>
  <div class="input-group"><input id="sp_formfield_" name="" aria-label=" 09 December 2026 18:15:27 Wednesday" type="text" value="09/12/2026 18:15:27" placeholder="DD/MM/YYYY HH:mm:ss"></div>
</div>
<div><label for="navn">Navn</label><input id="navn" name="navn"></div>
<div><input type="checkbox" id="info" name="info" value="Jeg vil gjerne ha tilsendt mer informasjon"><label for="info">Jeg vil gjerne ha tilsendt mer informasjon</label></div>
<div><label for="s2id_autogen4">Hvor?</label><div class="select2-container"><input id="s2id_autogen4" type="text"></div>
<select id="sted" name="sted" aria-label="Hvor?"><option value="a">A</option></select></div></body></html>`;

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser.close(); });

describe('a label that is a value', () => {
  it('is skipped for the nearest label above; an empty name is no field id', async () => {
    const page = await browser.newPage();
    await page.setContent(VARSLE);
    const r = readHtml(await readControls(page));
    expect(r.fields.map(f => f.label)).toEqual(['* When did the incident take place?', 'Navn', 'Jeg vil gjerne ha tilsendt mer informasjon', 'Hvor?']);
    expect(r.fields[3]).toMatchObject({ type: 'select', formId: 'sted' });
    expect(r.fields[0].formId).toBe('sp_formfield_');
    expect(r.fields[0].required).toBe(true);
    await page.close();
  });
});
