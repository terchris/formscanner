// The scripts sent to pages as text must parse: an escape lost in a template string (\d, \/)
// otherwise breaks one silently, and it finds nothing.
import { describe, expect, it } from 'vitest';
import { READ_CONTROLS } from '../src/read/dom.ts';
import { FIND_BUTTONS } from '../src/walk/walker.ts';

describe('page scripts', () => {
  for (const [name, src] of Object.entries({ READ_CONTROLS, FIND_BUTTONS })) {
    it(`${name} parses`, () => expect(() => new Function(`return ${src.replace(/\(\)\s*$/, '')}`)).not.toThrow());
  }
});
