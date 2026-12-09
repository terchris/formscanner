// Reads one form from its saved pages (output/pages/<key>/ or a test fixture): every reader, merged.
// Loads rendered.html and its frames in a browser with scripts off and every request stopped.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext } from 'playwright';
import { detectPlatform, type Platform } from '../platform.ts';
import { readDefinition } from './definitions.ts';
import { readControls, type DomControl } from './dom.ts';
import { readHtml } from './html.ts';
import { merge, type Merged } from './merge.ts';
import { readSnapshot } from './snapshot.ts';
import type { Reading } from '../types.ts';

export interface FormReading extends Merged {
  platform: Platform;
  chrome: Record<string, number>;
}

/** A browser context for reading saved pages: no scripts, no network. */
export async function offlineContext(browser: { newContext: (o: object) => Promise<BrowserContext> }): Promise<BrowserContext> {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  await ctx.route('**/*', r => r.abort());
  return ctx;
}

/** `extra`: readings made elsewhere (the walk's), merged with the rest. */
export async function readSaved(ctx: BrowserContext, dir: string, url: string, extra: Reading[] = []): Promise<FormReading> {
  const read = (f: string) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : null);
  const raw = read('raw.html') ?? '';
  const platform = detectPlatform(url, raw);
  const controls: DomControl[] = [];
  for (const f of ['rendered.html', ...readdirSync(dir).filter(n => /^frame-\d+\.html$/.test(n)).sort()]) {
    const html = read(f);
    if (!html) continue;
    const page = await ctx.newPage();
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    controls.push(...(await readControls(page)));
    await page.close();
  }
  const defText = read('definition.json');
  const def = defText ? readDefinition(platform, JSON.parse(defText)) : null;
  const htmlReading = readHtml(controls);
  const aria = read('aria.yaml');
  const merged = merge([def, htmlReading, aria ? readSnapshot(aria) : null, ...extra]);
  return { ...merged, platform, chrome: htmlReading.chrome };
}
