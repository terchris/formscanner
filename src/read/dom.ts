// The HTML reader's half that runs in a browser page: every form control, shadow roots included,
// with the label a browser gives it. The same script reads a live page (visit, walk) and a saved
// rendered.html loaded offline (tests). Sent as text: tsx's __name helper does not exist in a page.
import type { Page } from 'playwright';

export interface DomControl {
  tag: 'input' | 'select' | 'textarea' | 'aria';
  /** input type, or the ARIA role for a custom control. */
  type: string;
  name: string | null;
  id: string | null;
  label: string | null;
  /** Fieldset legend, radiogroup name, or group heading the control sits under. */
  group: string | null;
  required: boolean;
  maxLength: number | null;
  pattern: string | null;
  autocomplete: string | null;
  placeholder: string | null;
  value: string | null;
  checkedLabel: string | null;
  options: { value: string; label: string }[] | null;
  /** As drawn. On a saved page loaded offline, only inline styles count; the offline readers do not use it. */
  visible: boolean | null;
  /** Why it is site chrome and not part of the form, or null. */
  chrome: string | null;
  /** The step it is on, when the page marks steps (data-step). */
  step: number | null;
  /** This control's mark on the page (data-formscanner-ctl), to find exactly it again. */
  ref: number;
}

export const READ_CONTROLS = `(() => {
  const clean = s => (s == null ? null : (s.replace(/\\s+/g, ' ').trim() || null));
  const roots = [document];
  for (let i = 0; i < roots.length; i++) {
    for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
  }
  const rootOf = el => { let n = el; while (n.parentNode) n = n.parentNode; return n; };
  const byId = (el, id) => { const r = rootOf(el); return r.getElementById ? r.getElementById(id) : r.querySelector('#' + CSS.escape(id)); };
  const text = el => clean(el && (el.innerText || el.textContent));
  const labelOf = el => {
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = clean(lb.split(/\\s+/).map(id => text(byId(el, id)) || '').join(' ')); if (t) return t; }
    if (el.labels && el.labels.length) { const t = clean([...el.labels].map(text).join(' ')); if (t) return t; }
    const al = clean(el.getAttribute('aria-label')); if (al) return al;
    const wrap = el.closest('label'); if (wrap) { const t = text(wrap); if (t) return t; }
    return clean(el.getAttribute('title'));
  };
  const groupOf = el => {
    const fs = el.closest('fieldset'); if (fs) { const lg = fs.querySelector('legend'); if (lg) return text(lg); }
    const rg = el.closest('[role=radiogroup],[role=group]'); if (rg) return labelOf(rg) || null;
    return null;
  };
  const drawn = el => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  };
  // A checkbox or radio drawn invisibly, with its label standing in for it, is shown when its label is.
  const visible = el => drawn(el) || ((el.type === 'checkbox' || el.type === 'radio') && !!el.labels && [...el.labels].some(drawn));
  const chrome = el => {
    const name = (el.getAttribute('name') || '').toLowerCase();
    if (name === 'hpot' || /spamfilter/i.test(el.getAttribute('title') || '')) return 'spam trap';
    if (/^(g-recaptcha|h-captcha|cf-turnstile)-response$/.test(name)) return 'captcha';
    if (/ikke for mennesker|not for humans|leave (this )?(field )?(empty|blank)|honeypot/i.test(labelOf(el) || '')) return 'spam trap';
    const form = el.closest('form');
    const action = (form && form.getAttribute('action')) || '';
    if (/duckduckgo/i.test(action) || name === 'q' || el.type === 'search') return 'search';
    if (/\\/feedback\\//i.test(action) || name.startsWith('feedback')) return 'feedback question';
    if (el.closest('[id^=coi],[class*=coi-],[id*=cookie],[class*=cookie],[id*=Cookie],[class*=consent-banner]')) return 'cookie banner';
    return null;
  };
  const stepOf = el => { const s = el.closest('[data-step]'); const n = s && parseInt(s.getAttribute('data-step'), 10); return Number.isFinite(n) ? n : null; };
  const num = v => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : null; };
  const out = [];
  document.querySelectorAll('[data-formscanner-ctl]').forEach(e => e.removeAttribute('data-formscanner-ctl'));
  for (const r of roots) if (r !== document) r.querySelectorAll('[data-formscanner-ctl]').forEach(e => e.removeAttribute('data-formscanner-ctl'));
  const mark = el => { el.setAttribute('data-formscanner-ctl', String(out.length)); return out.length; };
  for (const root of roots) {
    for (const el of root.querySelectorAll('input, select, textarea, [role=radio], [role=checkbox], [role=combobox], [role=textbox], [role=switch], [role=spinbutton], [role=listbox]')) {
      const tag = el.tagName.toLowerCase();
      const native = tag === 'input' || tag === 'select' || tag === 'textarea';
      if (!native && el.closest('input, select, textarea')) continue;
      let type = native ? (tag === 'input' ? (el.getAttribute('type') || 'text').toLowerCase() : tag) : el.getAttribute('role');
      // An answer button inside a marked step (the blood donor quiz): a choice, labelled by the step's question.
      const stepEl = el.closest('[data-step]');
      if (type === 'button' && stepEl && el.getAttribute('name') && !/fortsett|neste|tilbake|forrige|continue|next|back/i.test(el.value || '')) {
        // The question: the first text in the step that is not its "Spørsmål N" heading or an answer.
        // (In this template string a regex's \\d must be written \\\\d.)
        const q = [...stepEl.querySelectorAll('.question, [class*=__text], legend, h2, h3, h4, p')]
          .find(e => { const t = text(e); return t && !/^spørsmål \\d+$/i.test(t) && !e.querySelector('input')
            && !e.closest('[class*=negative], [id^=message]'); });
        out.push({ tag: 'input', type: 'buttonchoice', name: el.getAttribute('name'), id: el.getAttribute('id'),
          label: clean(el.value), group: text(q), required: true, maxLength: null, pattern: null, autocomplete: null,
          placeholder: null, value: el.value, checkedLabel: null, options: null, visible: visible(el), chrome: null, step: stepOf(el), ref: mark(el) });
        continue;
      }
      if (['submit', 'button', 'image', 'reset'].includes(type)) continue;
      out.push({
        tag: native ? tag : 'aria',
        type,
        name: el.getAttribute('name'),
        id: el.getAttribute('id'),
        label: type === 'hidden' ? null : labelOf(el),
        group: type === 'hidden' ? null : groupOf(el),
        required: el.hasAttribute('required') || el.getAttribute('aria-required') === 'true' || el.hasAttribute('data-val-required'),
        maxLength: num(el.getAttribute('maxlength')) || num(el.getAttribute('data-val-length-max')),
        pattern: el.getAttribute('pattern') || el.getAttribute('data-val-regex-pattern'),
        autocomplete: el.getAttribute('autocomplete'),
        placeholder: clean(el.getAttribute('placeholder')),
        value: (type === 'hidden' || type === 'radio' || type === 'checkbox') ? el.getAttribute('value') : null,
        checkedLabel: null,
        options: tag === 'select' ? [...el.options].map(o => ({ value: o.value, label: clean(o.textContent) || '' })) : null,
        visible: type === 'hidden' ? false : visible(el),
        chrome: type === 'hidden' ? null : chrome(el),
        step: stepOf(el),
        ref: mark(el),
      });
    }
  }
  return out;
})()`;

export async function readControls(page: Page): Promise<DomControl[]> {
  const all: DomControl[] = [];
  for (const frame of page.frames()) {
    if (/captcha/i.test(frame.url())) continue;
    try { all.push(...((await frame.evaluate(READ_CONTROLS)) as DomControl[])); } catch { /* detached frame */ }
  }
  return all;
}
