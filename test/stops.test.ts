// Box 5.3: each stop is a rule with its own test. When unsure, the walker stops.
import { describe, expect, it } from 'vitest';
import { classifyButton, isLoginUrl, looksLikeSubmission, neverType, stopForUrl } from '../src/walk/stops.ts';
import { TEST, testValueFor } from '../src/walk/testvalues.ts';

describe('a final submit, by its label', () => {
  for (const label of ['Send', 'Send inn', 'Registrer', 'Submit', 'Fullfør', 'Bekreft', 'Betal 300 kr', 'Signer',
    'Meld meg på', 'Bli medlem', 'Abonner', 'Doner', 'Send søknad', 'Varsle', 'Submit answers', 'Registrer deg', 'Gi med AvtaleGiro', 'Gi med Vipps', 'Gi nå']) {
    it(`"${label}" is never pressed`, () => expect(classifyButton(label)).toBe('final'));
  }
  it('a button that says next and send is final', () => expect(classifyButton('Neste og send')).toBe('final'));
});

describe('a button the walker may press', () => {
  for (const label of ['Neste', 'Neste ›', 'Fortsett', 'Fortsett til neste spørsmål', 'Fortsett registreringen', 'Next', 'Gå videre']) {
    it(`"${label}" moves on`, () => expect(classifyButton(label)).toBe('next'));
  }
  for (const label of ['Fortsett med Google', 'Fortsett med Microsoft', 'Logg inn', 'Avbryt', 'Tilbake', '']) {
    it(`"${label}" is not pressed: not on the list`, () => expect(classifyButton(label)).toBe('other'));
  }
});

describe('payment, BankID, a bank', () => {
  it('Vipps', () => expect(stopForUrl('https://api.vipps.no/dwo-api-application/v1/deeplink')).toMatchObject({ reason: 'payment' }));
  it('Nets', () => expect(stopForUrl('https://easy.nets.eu/checkout/x')).toMatchObject({ reason: 'payment' }));
  it('BankID', () => expect(stopForUrl('https://csfe.bankid.no/x')).toMatchObject({ reason: 'bankid' }));
  it('ID-porten', () => expect(stopForUrl('https://login.idporten.no/authorize')).toMatchObject({ reason: 'bankid' }));
  it('a bank', () => expect(stopForUrl('https://www.dnb.no/avtalegiro')).toMatchObject({ reason: 'bank' }));
  it('not rodekors.no', () => expect(stopForUrl('https://www.rodekors.no/stott-arbeidet/')).toBeNull());
  it('not a look-alike host', () => expect(stopForUrl('https://notvipps.no.example.com/')).toBeNull());
});

describe('a login', () => {
  for (const u of ['https://login.microsoftonline.com/x', 'https://rodekors.service-now.com/login.do', 'https://signup.eqtiming.com/login?Event=X',
    'https://x.b2clogin.com/authorize', 'https://www.mittrodekors.no/SignIn?returnUrl=%2F', 'https://example.org/logg-inn']) {
    it(u, () => expect(isLoginUrl(u)).toBe(true));
  }
  it('not a form page', () => expect(isLoginUrl('https://www.rodekors.no/bli-medlem/')).toBe(false));
});

describe('a request that looks like a submission is stopped, whatever was clicked', () => {
  it('Microsoft Forms responses', () => expect(looksLikeSubmission('POST', 'https://forms.office.com/formapi/api/t/users/u/forms(\'x\')/responses')).toBe(true));
  it('a donation', () => expect(looksLikeSubmission('POST', 'https://fundy.cloud/api/v1/donations')).toBe(true));
  it('Typeform starting a submission', () => expect(looksLikeSubmission('POST', 'https://folkerett.typeform.com/forms/zLj5JJgU/start-submission')).toBe(true));
  it('a sign-up', () => expect(looksLikeSubmission('POST', 'https://x.webinargeek.com/api/register')).toBe(true));
  it('not page analytics', () => expect(looksLikeSubmission('POST', 'https://fundy.cloud/surge/api/v1/events')).toBe(false));
  it('not a GET', () => expect(looksLikeSubmission('GET', 'https://x/submit')).toBe(false));
});

describe('never typed into', () => {
  for (const l of ['Fødselsnummer (11 siffer)', 'Personnummer', 'Kontonummer', 'Passord']) it(l, () => expect(neverType(l)).toBe(true));
  it('a name is typed', () => expect(neverType('Fornavn')).toBe(false));
});

describe('the test values', () => {
  const v = (type: string, label: string, maxLength: number | null = null) => testValueFor({ type, name: null, label, autocomplete: null, maxLength });
  it('e-mail at a domain that reaches no one', () => expect(v('text', 'E-post')).toBe('formscanner-test@example.invalid'));
  it('names', () => { expect(v('text', 'Fornavn')).toBe('Formscanner'); expect(v('text', 'Etternavn')).toBe('Test'); });
  it('phone and postcode', () => { expect(v('tel', 'Mobil')).toBe(TEST.phone); expect(v('text', 'Postnr (4 sifre)')).toBe('0001'); });
  it('cut to the field\'s length', () => expect(v('text', 'Kommentar', 5)).toBe('Forms'));
  it('every value is plainly fake', () => {
    for (const s of Object.values(TEST)) expect(s).toMatch(/formscanner|test|example\.invalid|^[0-9.\-]+$|^oslo$/i);
  });
});
