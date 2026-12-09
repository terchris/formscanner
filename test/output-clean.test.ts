// output/pages/ and output/runs/ are committed (D10): nothing in them may hold a token.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leftovers } from '../src/scrub.ts';

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

// Reading every file under output/ takes seconds: a timeout here is not a finding.
describe('output/ as it will be committed', { timeout: 60_000 }, () => {
  for (const dir of ['output/pages', 'output/runs', 'output/forms']) {
    it(`${dir}: no token-like value in any file`, () => {
      const dirty = filesUnder(dir)
        .map(f => [f, leftovers(readFileSync(f, 'utf8'))] as const)
        .filter(([, l]) => l.length > 0)
        .map(([f, l]) => `${f}: ${l.slice(0, 3).join('; ')}`);
      expect(dirty).toEqual([]);
    });
  }
  it('output/runs/: no Microsoft owner id in a recorded address', () => {
    const ids = filesUnder('output/runs').filter(f => /\/users\/[0-9a-f-]{36}\//i.test(readFileSync(f, 'utf8')));
    expect(ids).toEqual([]);
  });
});
