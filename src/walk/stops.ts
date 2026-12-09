// D16's stops, as rules with their own tests (box 5.3). The walker asks these before every click and
// for every request; when a rule is unsure, the answer is to stop.

export type StopReason = 'final-submit' | 'payment' | 'bankid' | 'bank' | 'login' | 'captcha' | 'test-value-refused' | 'unsure' | 'error';

export interface Stop {
  reason: StopReason;
  detail: string;
}

/** Collapses a button's text: arrows, stars and spacing gone, lower case. */
export function buttonText(s: string): string {
  return s.replace(/[›»→>←<‹«*!]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Buttons that only move to the next step or open the form. Matched whole, never in part. */
const NEXT = [
  'neste', 'neste side', 'neste steg', 'gå videre', 'videre', 'fortsett', 'fortsett til neste spørsmål',
  'fortsett registreringen', 'next', 'continue', 'start', 'kom i gang',
];

/** Words that make a button a final submit, wherever they stand in it. Checked before NEXT. */
// Word edges that know æ, ø, å (\b does not, without them "meld meg på" slipped through).
const FINAL = /(?<![\p{L}\p{N}])(gi med|gi nå|gi gave|gi et bidrag|send|sende|send inn|registrer|registrere|submit|fullfør|fullføre|bekreft|betal|betale|signer|meld (meg|deg) på|bli medlem|abonner|bestill|kjøp|doner|lagre|søk om|send søknad|varsle|report|godkjenn|finish|complete|confirm|pay|sign up|subscribe|register)(?![\p{L}\p{N}])/iu;

export type ButtonKind = 'next' | 'final' | 'other';

/** What a button does, by its text. A button that is both is final: the walker never presses it. */
export function classifyButton(text: string): ButtonKind {
  const t = buttonText(text);
  if (!t) return 'other';
  if (FINAL.test(t)) return 'final';
  if (NEXT.includes(t)) return 'next';
  return 'other';
}

/** Hosts where the walk must not go: payment, BankID, banks (D16). */
const PAYMENT = /(^|\.)(vipps\.no|vippsmobilepay\.com|mobilepay\.(dk|fi)|nets\.eu|nexigroup\.com|nexi\.(no|com)|payex\.com|swedbankpay\.(com|no)|dintero\.com|stripe\.com|paypal\.com|klarna\.com|adyen\.com|checkout\.com|bambora\.com|easy\.nets\.eu|avtalegiro\.no|mastercardpaymentservices\.com)$/i;
const BANKID = /(^|\.)(bankid\.no|bankid\.com|bankidnorge\.no|signicat\.com|idporten\.no|difi\.no|buypass\.no|criipto\.(id|com)|commfides\.com)$/i;
const BANK = /(^|\.)(dnb\.no|nordea\.(no|com)|sparebank1\.no|handelsbanken\.no|danskebank\.no|sbanken\.no|storebrand\.no|bulder\.no|eika\.no)$/i;

/** A stop when an address leads to payment, BankID or a bank; null when it does not. */
export function stopForUrl(url: string): Stop | null {
  let host: string;
  try { host = new URL(url).hostname; } catch { return null; }
  if (PAYMENT.test(host)) return { reason: 'payment', detail: `the page went to ${host}` };
  if (BANKID.test(host)) return { reason: 'bankid', detail: `the page went to ${host}` };
  if (BANK.test(host)) return { reason: 'bank', detail: `the page went to ${host}` };
  return null;
}

/** An address that is a sign-in page. */
export function isLoginUrl(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  return /(^|\.)(login\.microsoftonline\.com|b2clogin\.com|accounts\.google\.com|login\.live\.com|auth0\.com|okta\.com)$/i.test(u.hostname)
    || /\/(login|logon|signin|sign-in|logg-inn|logginn|innlogging|auth|oauth2?|saml|sso)(\.\w+)?(\/|$)/i.test(u.pathname)
    || /[?&](login|returnurl=.*login)/i.test(u.search);
}

/**
 * A request, other than a GET, that looks like a form being sent: stopped, and the walk with it.
 * A safety net under the button rules: whatever was clicked, a submission does not leave.
 */
export function looksLikeSubmission(method: string, url: string): boolean {
  if (/^(GET|HEAD|OPTIONS)$/i.test(method)) return false;
  let path: string;
  try { path = new URL(url).pathname; } catch { path = url; }
  if (/\/[^/]*(submission|submit)[^/]*(\/|$)/i.test(path)) return true;
  return /\/(responses?|send|checkout|payments?|orders?|complete|finali[sz]e|signup|register|registrations?|subscribe|subscriptions?|donations?|leads?|contacts?|incidents?|tickets?|cases?|applications?)(\/|$)/i.test(path)
    || /\/formapi\/.*\/responses/i.test(path);
}

/** Labels of fields formscanner never types into: a national identity number or anything like it. */
export function neverType(label: string | null): boolean {
  return /fødselsnummer|personnummer|personnr|d-nummer|national id|social security|kontonummer|kortnummer|card number|cvc|passord|password/i.test(label ?? '');
}
