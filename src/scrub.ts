// Replaces session and form tokens before a page is written (D10), and checks that none is left.
//
// Two halves on purpose: `scrub` replaces the shapes seen on the 32 forms; `leftovers` looks
// more broadly, with its own patterns, so a token in a shape `scrub` does not know is caught
// rather than written. A page with any leftover is refused.

export const TOKEN = '[TOKEN]';
export const NONCE = '[NONCE]';
/** A form owner's Microsoft user id (Q17 = b in the plan): it names a person. */
export const OWNER = '[OWNER]';

const GUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** Owner ids a text names: "ownerId": "…" and Microsoft Forms' /users/<id>/. */
export function ownerIds(text: string): string[] {
  const ids = new Set<string>();
  for (const m of text.matchAll(new RegExp(`"ownerId"\\s*:\\s*"(${GUID})"`, 'gi'))) ids.add(m[1].toLowerCase());
  for (const m of text.matchAll(new RegExp(`/users/(${GUID})/`, 'gi'))) ids.add(m[1].toLowerCase());
  return [...ids];
}

/** Names of inputs and metas whose value is a token (the attribute name or id). */
const TOKEN_FIELD = /^(__RequestVerificationToken|__EVENTVALIDATION|__VIEWSTATE|__VIEWSTATEGENERATOR|csrf[-_]?token|xsrf[-_]?token|authenticity_token|token|g_ck|antiForgeryToken|session[-_]?id)$/i;

/** Keys in scripts and JSON whose value is a token or a session id. Matched on the last part of a dotted key. */
const TOKEN_KEY = /^(g_ck|csrf_?token|xsrf_?token|antiForgeryToken|session_?id|serverSessionId|correlationId|serverCorrelationId|instrumentation_authkey|authkey)$/i;

export interface ScrubResult {
  text: string;
  tokens: number;
  nonces: number;
  owners: number;
}

/** `owners`: owner ids known from elsewhere (the form's definition), masked wherever they appear. */
export function scrub(input: string, owners: string[] = []): ScrubResult {
  let tokens = 0;
  let nonces = 0;
  let text = input;

  let ownerHits = 0;
  for (const id of new Set([...owners, ...ownerIds(input)].map(s => s.toLowerCase()))) {
    text = text.replace(new RegExp(id, 'gi'), () => { ownerHits++; return OWNER; });
  }

  // nonce="…" and nonce='…' on script and style tags.
  text = text.replace(/(\bnonce\s*=\s*)(["'])([^"']+)\2/gi, (all, pre, q, v) => {
    if (v === NONCE) return all;
    nonces++;
    return `${pre}${q}${NONCE}${q}`;
  });

  // <input name="__RequestVerificationToken" value="…">, <meta name="csrf-token" content="…">
  text = text.replace(/<(input|meta)\b[^>]*>/gi, tag => {
    const name = /\b(?:name|id)\s*=\s*(["'])([^"']*)\1/i.exec(tag)?.[2] ?? '';
    if (!TOKEN_FIELD.test(name)) return tag;
    return tag.replace(/(\b(?:value|content)\s*=\s*)(["'])([^"']*)\2/i, (all, pre, q, v) => {
      if (v === '' || v === TOKEN) return all;
      tokens++;
      return `${pre}${q}${TOKEN}${q}`;
    });
  });

  // g_ck = '…', window.NOW.session_id = "…", "antiForgeryToken":"…", csrf_token : "…", .nonce = '…'
  text = text.replace(/(["']?)([A-Za-z_$][\w$.]*)\1(\s*[:=]\s*)(["'])([^"'\n]*)\4/g, (all, kq, key, sep, q, v) => {
    const last = key.split('.').pop() ?? key;
    const isNonce = /^nonce$/i.test(last);
    if (!isNonce && !TOKEN_KEY.test(last)) return all;
    const marker = isNonce ? NONCE : TOKEN;
    if (v === '' || v === marker) return all;
    if (isNonce) nonces++; else tokens++;
    return `${kq}${key}${kq}${sep}${q}${marker}${q}`;
  });

  return { text, tokens, nonces, owners: ownerHits };
}

/** Words that, in a key or a field name, say the value may be secret. Broader than `scrub`. */
const SUSPECT = /token|csrf|xsrf|nonce|session|g_ck|antiforgery|verification|viewstate|eventvalidation|authkey|auth_?token|secret|password|api_?key|access_?key|bearer|signature/i;

/** Keys that hold a suspect word but are not secret: script and style file names. */
const NOT_SECRET_KEY = /\.(js|css|map)$/i;

const MARKERS = new Set([TOKEN, NONCE, OWNER]);

/** A value long and mixed enough to be a token: 12 or more of letters, digits and +/=_-. */
function looksLikeSecret(v: string): boolean {
  if (MARKERS.has(v)) return false;
  if (v.length < 12) return false;
  if (!/^[A-Za-z0-9+/=_\-.:]+$/.test(v)) return false;
  if (/^(true|false|null|undefined)$/i.test(v)) return false;
  return /\d/.test(v) || /[A-Z].*[a-z]|[a-z].*[A-Z]/.test(v);
}

/**
 * Every place a token may still be, as "what — value masked". Empty when the text is clean.
 * Looks at: nonce attributes, inputs and metas with a suspect name, and keys with a suspect word.
 */
export function leftovers(text: string): string[] {
  const found: string[] = [];
  const mask = (v: string) => `${v.slice(0, 3)}…(${v.length})`;

  for (const id of ownerIds(text)) found.push(`a form owner's id — ${mask(id)}`);
  for (const m of text.matchAll(/\bnonce\s*=\s*(["'])([^"']+)\1/gi)) {
    if (!MARKERS.has(m[2])) found.push(`nonce attribute — ${mask(m[2])}`);
  }
  for (const m of text.matchAll(/<(input|meta)\b[^>]*>/gi)) {
    const tag = m[0];
    const name = /\b(?:name|id|property)\s*=\s*(["'])([^"']*)\1/i.exec(tag)?.[2] ?? '';
    const value = /\b(?:value|content)\s*=\s*(["'])([^"']*)\1/i.exec(tag)?.[2] ?? '';
    if (SUSPECT.test(name) && looksLikeSecret(value)) found.push(`<${m[1]} ${name}> — ${mask(value)}`);
  }
  for (const m of text.matchAll(/["']?([A-Za-z_$][\w$.\-]{0,80})["']?\s*[:=]\s*["']([^"'\s<>]{12,})["']/g)) {
    const key = m[1];
    if (!SUSPECT.test(key) || NOT_SECRET_KEY.test(key)) continue;
    if (looksLikeSecret(m[2])) found.push(`${key} — ${mask(m[2])}`);
  }
  return found;
}

/** Scrubs, then refuses: throws when anything token-like is left. */
export function scrubOrRefuse(text: string, what: string, owners: string[] = []): ScrubResult {
  const r = scrub(text, owners);
  const left = leftovers(r.text);
  if (left.length) {
    throw new Error(`${what}: ${left.length} token-like value(s) left after scrubbing, not written: ${left.slice(0, 5).join('; ')}`);
  }
  return r;
}
