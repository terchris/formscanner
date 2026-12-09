import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leftovers, NONCE, OWNER, scrub, scrubOrRefuse, TOKEN } from '../src/scrub.ts';

const FIX = 'test/fixtures/2026-12-09';

describe('scrub, on each shape seen on the 32 forms', () => {
  const cases: [string, string, string][] = [
    ['Episerver', '<input name="__RequestVerificationToken" type="hidden" value="CfDJ8Abc123XyZ0987654321" />', TOKEN],
    ['ASP.NET', '<input type="hidden" name="__EVENTVALIDATION" id="__EVENTVALIDATION" value="/wEdAAKq1x2y3Z4" />', TOKEN],
    ['medlem-giro', '<input name="token" type="hidden" value="a1B2c3D4e5F6g7H8" />', TOKEN],
    ['Webinargeek', '<meta name="csrf-token" content="Zx9Yw8Vu7Ts6Rq5Po4" />', TOKEN],
    ['ServiceNow', "var g_ck = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';", TOKEN],
    ['ServiceNow', "window.NOW.session_id = 'ABCDEF0123456789ABCDEF';", TOKEN],
    ['eqtiming', 'csrf_token : "f00dbabe1234deadbeef5678",', TOKEN],
    ['Microsoft Forms', '{"antiForgeryToken":"Q2xhdWRlIHdhcyBoZXJl9x"}', TOKEN],
    ['Microsoft Forms', '{"serverSessionId":"1234abcd-5678-efab-9012-cdef34567890"}', TOKEN],
    ['mittrodekors', '"correlationId": "9f8e7d6c-5b4a-3928-1716-151413121110"', TOKEN],
    ['Fundy, rendered', '<input type="hidden" name="session_id" value="ccd1e2f3-4a5b-6c7d-8e9f-a0b1c2d3e4f5">', TOKEN],
    ['nonce attribute', '<script nonce="r4nd0mN0nc3V4lu3==">', NONCE],
    ['nonce in a script', "window[\"CSPSettings\"].nonce = 'r4nd0mN0nc3V4lu3==';", NONCE],
  ];
  for (const [where, input, marker] of cases) {
    it(`${where}: ${input.slice(0, 50)}`, () => {
      const r = scrub(input);
      expect(r.text).toContain(marker);
      expect(r.tokens + r.nonces).toBe(1);
      expect(leftovers(r.text)).toEqual([]);
      expect(scrub(r.text).text).toBe(r.text);
    });
  }
  it('leaves a hidden field that is not a token alone', () => {
    const tag = '<input name="FormId" type="hidden" value="3f1c2a" />';
    expect(scrub(tag).text).toBe(tag);
  });
});

describe('a form owner\'s id (Q17 = b)', () => {
  // A made-up id: a real one must never be written into a test.
  const id = '00000000-1111-2222-3333-444444444444';
  it('is masked as ownerId, in /users/…/, and wherever else it appears', () => {
    const def = `{"ownerId":"${id}","ownerTenantId":"aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"}`;
    expect(scrub(def).text).toBe(`{"ownerId":"${OWNER}","ownerTenantId":"aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"}`);
    const page = `<img src="/images/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee/${id}/x.png">`;
    expect(scrub(page).text).toBe(page);
    expect(scrub(page, [id]).text).toBe('<img src="/images/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee/[OWNER]/x.png">');
    expect(scrub(`/formapi/api/t/users/${id}/light`).text).toBe('/formapi/api/t/users/[OWNER]/light');
  });
  it('is caught by the check when left', () => {
    expect(leftovers(`{"ownerId": "${id}"}`)).toHaveLength(1);
  });
});

describe('leftovers, the check that guards scrub', () => {
  it('catches a token in a shape scrub does not know', () => {
    const page = '<script>var config = { "userAccessToken": "eyJhbGciOiJIUzI1NiJ9abc123" };</script>';
    expect(scrub(page).tokens).toBe(0);
    expect(leftovers(scrub(page).text)).toHaveLength(1);
    expect(() => scrubOrRefuse(page, 'test page')).toThrow(/not written/);
  });
  it('does not take script file names or flags for secrets', () => {
    expect(leftovers('{"neo-design-page.chunk.tokenhelper.js":"a1B2c3D4e5F6g7H8i9"}')).toEqual([]);
    expect(leftovers('{"sessionTimeoutEnabled":"false"}')).toEqual([]);
  });
});

describe('the fixtures of 2026-12-09', () => {
  const files = readdirSync(FIX).flatMap(k => readdirSync(join(FIX, k)).map(f => join(FIX, k, f)));
  it('are all 32 forms', () => {
    expect(readdirSync(FIX)).toHaveLength(32);
  });
  it('hold no token-like value', () => {
    const dirty = files.map(f => [f, leftovers(readFileSync(f, 'utf8'))] as const).filter(([, l]) => l.length);
    expect(dirty).toEqual([]);
  });
});
