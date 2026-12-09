import { describe, expect, it } from 'vitest';
import { formKey, parseCsv, readForms } from '../src/input.ts';

describe('formKey', () => {
  it('is host and whole path', () => {
    expect(formKey('https://www.rodekors.no/bli-medlem/')).toBe('www.rodekors.no--bli-medlem');
    expect(formKey('https://www.rodekors.no/bli-medlem/medlem-giro/')).toBe('www.rodekors.no--bli-medlem-medlem-giro');
  });
  it('spells Norwegian letters out and decodes the path', () => {
    expect(formKey('https://139679522.hs-sites-eu1.com/p%C3%A5melding-nyhetsbrev-0')).toBe('139679522.hs-sites-eu1.com--pamelding-nyhetsbrev-0');
  });
  it('tells forms on one generic page apart by their query', () => {
    const a = formKey('https://forms.office.com/Pages/ResponsePage.aspx?id=AAA');
    const b = formKey('https://forms.office.com/Pages/ResponsePage.aspx?id=BBB');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^forms.office.com--pages-responsepage.aspx--[0-9a-f]{8}$/);
  });
  it('ignores tracking parameters', () => {
    expect(formKey('https://pub.dialogapi.no/s/X?fbclid=abc')).toBe(formKey('https://pub.dialogapi.no/s/X'));
    expect(formKey('https://forms.cloud.microsoft/pages/responsepage.aspx?id=Q&route=shorturl'))
      .toBe(formKey('https://forms.cloud.microsoft/pages/responsepage.aspx?id=Q'));
  });
});

describe('parseCsv', () => {
  it('keeps an empty first cell and a quoted comma', () => {
    expect(parseCsv(',https://a/\n"x,y",b')).toEqual([['', 'https://a/'], ['x,y', 'b']]);
  });
});

describe('readForms on input/forms.csv', () => {
  const forms = readForms('input/forms.csv');
  it('gives 32 forms from 36 rows, each with its own key', () => {
    expect(forms).toHaveLength(32);
    expect(forms.reduce((n, f) => n + f.rows.length, 0)).toBe(36);
    expect(new Set(forms.map(f => f.key)).size).toBe(32);
  });
  it('keeps the rows a form came from', () => {
    const innmelding = forms.find(f => f.formUrl === 'https://www.mittrodekors.no/innmelding/');
    expect(innmelding?.rows).toEqual([2, 26]);
  });
});
