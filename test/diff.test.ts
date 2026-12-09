// Box 1.1: npm run diff names what changed between two readings of a form, field by field.
import { describe, expect, it } from 'vitest';
import { diffForm } from '../src/diff.ts';

const field = (name: string, label: string, extra: object = {}) => ({
  name, formId: null, label, type: 'text', required: true, choices: null, maxLength: null, pattern: null,
  step: 1, condition: null, seenBy: ['html'], disagreements: [], ...extra,
});
const form = (fields: object[], walk: object = { result: 'stopped', stoppedAt: { step: 1, reason: 'final-submit', detail: 'Send' } }, at = '2026-12-09T12:00:00Z') => ({
  schemaVersion: 1, key: 'k', formUrl: 'https://x/', rows: [2], linkedFrom: [], platform: 'other', platformFormId: null, title: null,
  read: { at, finalUrl: 'https://x/', httpStatus: 200, clientName: 'c', sources: ['html'], walk, typedTestValues: false },
  steps: [{ number: 1, title: null, condition: null }], fields, hiddenFields: [], notRead: [],
}) as any;

describe('diffForm', () => {
  it('two readings alike but for when they were read: the same', () => {
    expect(diffForm('k', form([field('a', 'A')]), form([field('a', 'A')], undefined, '2026-12-10T09:00:00Z')).status).toBe('same');
  });
  it('names a field gone, a field added, and a property changed', () => {
    const d = diffForm('k', form([field('a', 'A'), field('b', 'B')]), form([field('a', 'A', { required: false }), field('c', 'C')]));
    expect(d.status).toBe('changed');
    expect(d.lines).toEqual(expect.arrayContaining(['- b (text, step 1) "B"', '+ c (text, step 1) "C"', '~ a.required: "true" → "false"']));
  });
  it('names a walk that ended elsewhere', () => {
    const d = diffForm('k', form([]), form([], { result: 'stopped', stoppedAt: { step: 2, reason: 'unsure', detail: 'x' } }));
    expect(d.lines).toContain('walk: stopped at step 1 (final-submit) → stopped at step 2 (unsure)');
  });
});
