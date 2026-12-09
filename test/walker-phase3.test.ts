// Box 3.7: the walks that ended unsure, each on a small local page, offline.
process.env.FORMSCANNER_SETTLE_MS = '100';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readControls } from '../src/read/dom.ts';
import { walk } from '../src/walk/walker.ts';

let browser: Browser;
let ctx: BrowserContext;
async function pageWith(html: string): Promise<Page> {
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: 'load' });
  return p;
}
beforeAll(async () => { browser = await chromium.launch(); ctx = await browser.newContext(); });
afterAll(async () => { await browser.close(); });

describe('phase 3', { timeout: 60_000 }, () => {
  it('3.3: a final link on a step with no field ends the walk, written down and not followed', async () => {
    const page = await pageWith(`<!doctype html><html><body><form>
      <section data-step="11"><h2>Takk!</h2><a href="https://blodbanken.example/registrer">REGISTRER DEG SOM BLODGIVER!</a></section>
    </form></body></html>`);
    const url = page.url();
    const w = await walk(page, ctx, 'test--link');
    expect(w.stoppedAt).toMatchObject({ reason: 'final-submit' });
    expect(w.stoppedAt!.detail).toMatch(/REGISTRER DEG SOM BLODGIVER.*not followed/);
    expect(page.url()).toBe(url);
  });
  it('3.2: a form in a frame ends at the frame\'s Send', async () => {
    const page = await pageWith(`<!doctype html><html><body><h1>Hent hjemme</h1>
      <iframe srcdoc='<form><label for="a">Adresse</label><input id="a" name="a"><button type="submit" onclick="parent.__pressed=true;return false;">Send</button></form>' style="width:600px;height:300px"></iframe>
    </body></html>`);
    await page.waitForTimeout(200);
    const w = await walk(page, ctx, 'test--frame');
    expect(w.stoppedAt).toMatchObject({ reason: 'final-submit' });
    expect(w.reading.fields.map(f => f.label)).toContain('Adresse');
    expect(await page.evaluate(() => (window as any).__pressed ?? false)).toBe(false);
  });
  it('3.4: a modal menu with no field (ICRC\'s language menu) does not take the place of the form', async () => {
    const page = await pageWith(`<!doctype html><html><body>
      <div aria-modal="true" style="width:200px;height:60px"><button>English</button><button>Norsk bokmål</button></div>
      <form><label for="n">Navn</label><input id="n" name="n"><input type="button" value="SENDE" onclick="window.__pressed=true"></form>
    </body></html>`);
    const w = await walk(page, ctx, 'test--modal-menu');
    expect(w.stoppedAt).toMatchObject({ reason: 'final-submit' });
    expect(w.stoppedAt!.detail).toMatch(/SENDE/);
    expect(await page.evaluate(() => (window as any).__pressed ?? false)).toBe(false);
  });
  it('an answer button drawn invisibly, its label standing in, is shown (the blood donor quiz)', async () => {
    const page = await pageWith(`<!doctype html><html><body><section data-step="1"><div class="quiz__text">Veier du 50 kg eller mer?</div>
      <input type="button" id="positive-1" name="1" value="Ja" style="opacity:0;position:absolute"><label for="positive-1">Ja</label>
      <input type="button" id="negative-1" name="1" value="Nei" style="opacity:0;position:absolute"><label for="negative-1">Nei</label></section></body></html>`);
    const cs = (await readControls(page)).filter(c => c.type === 'buttonchoice');
    expect(cs.map(c => c.visible)).toEqual([true, true]);
  });
  it('3.6: a select hidden by select2 counts as shown when its select2 box is', async () => {
    const page = await pageWith(`<!doctype html><html><body>
      <label for="alder">Alder</label><div class="select2-container" style="width:200px;height:30px">velg</div>
      <select id="alder" name="alder" style="display:none"><option value="">-- Ingen --</option><option value="1">1</option></select>
    </body></html>`);
    const c = (await readControls(page)).find(x => x.name === 'alder')!;
    expect(c.visible).toBe(true);
  });
});

describe('3.1: a question\'s own button does not hide the form\'s Send', { timeout: 60_000 }, () => {
  it('Microsoft Forms: "Fjern valg" inside the question, Send further up', async () => {
    const page = await pageWith(`<!doctype html><html><body><div role="main"><div class="list">
      <div class="q"><div class="inner"><label for="v">Velg</label><select id="v" name="v"><option value="">-</option><option value="a">A</option></select><button>Fjern valg</button></div></div>
      </div><div class="foot"><button onclick="window.__pressed=true">Send</button></div></div></body></html>`);
    const w = await walk(page, ctx, 'test--msforms');
    expect(w.stoppedAt).toMatchObject({ reason: 'final-submit' });
    expect(w.stoppedAt!.detail).toMatch(/"Send"/);
    expect(await page.evaluate(() => (window as any).__pressed ?? false)).toBe(false);
  });
});
