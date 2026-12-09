// The definition readers: the platform's own description of its form (Microsoft Forms, HubSpot,
// Typeform). Exact where they exist: every question, required, choices, and the branches.
import { newField, type Field, type FieldType, type Reading, type Step } from '../types.ts';
import { normLabel } from './names.ts';

const stripHtml = (s: string | null | undefined): string | null =>
  s == null ? null : (s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() || null);

const reading = (title: string | null, steps: Step[], fields: Field[], notes: string[] = []): Reading =>
  ({ source: 'definition', title, steps, fields, hiddenFields: [], notes });

// ---------------------------------------------------------------- Microsoft Forms

interface MsQuestion {
  id: string; order: number; type: string; title: string | null; required: boolean;
  questionInfo: string | null; subtitle?: string | null;
}
interface MsChoice { Description: string; BranchInfo?: { TargetQuestionId?: string; ToTheEnd?: boolean } }

/**
 * Sections (`descriptiveQuestions` of type Question.ColumnGroup) are the steps, in order; a question
 * belongs to the last section before it. A choice's BranchInfo.TargetQuestionId names the section it
 * leads to: that section's condition. The choices are in questionInfo, not in `choices` (gap check, item 5).
 */
export function readMsForms(def: any): Reading {
  const questions: MsQuestion[] = [...(def.questions ?? [])].sort((a, b) => a.order - b.order);
  const sections: MsQuestion[] = [...(def.descriptiveQuestions ?? [])]
    .filter((q: MsQuestion) => q.type === 'Question.ColumnGroup')
    .sort((a: MsQuestion, b: MsQuestion) => a.order - b.order);
  const notes: string[] = [];

  // Step 1 is whatever comes before the first section; each section is a step after it.
  const firstOrder = questions[0]?.order ?? 0;
  const lead = sections.length && sections[0].order < firstOrder ? [] : [null];
  const stepOf = (order: number): number => {
    let n = lead.length; // 1 when there is a lead step
    for (const s of sections) if (s.order < order) n++;
    return Math.max(1, n);
  };
  const steps: Step[] = [...lead.map(() => ({ number: 1, title: null, condition: null })),
    ...sections.map((s, i) => ({ number: lead.length + i + 1, title: s.title?.trim() || null, condition: null }))];

  const fields: Field[] = [];
  const branches: { fromField: Field; choice: string; target: string }[] = [];
  for (const q of questions) {
    const qi = q.questionInfo ? JSON.parse(q.questionInfo) : {};
    const choices: MsChoice[] = qi.Choices ?? [];
    let type: FieldType;
    switch (q.type) {
      case 'Question.TextField': type = qi.Multiline ? 'textarea' : (qi.Restriction?.RestrictionType === 1 || /number/i.test(JSON.stringify(qi.Restriction ?? '')) ? 'number' : 'text'); break;
      case 'Question.Choice': type = qi.ChoiceType === 2 ? 'checkboxes' : qi.OptionDisplayStyle === 'Dropdown' ? 'select' : 'radio'; break;
      case 'Question.DateTime': type = 'date'; break;
      case 'Question.Rating': type = 'rating'; break;
      case 'Question.Upload': type = 'file'; break;
      default: type = 'other'; notes.push(`question type ${q.type} ("${q.title}") read as other`);
    }
    const f = newField('definition', {
      label: q.title?.trim() || null, type, formId: q.id, required: !!q.required, step: stepOf(q.order),
      choices: choices.length ? choices.map(c => ({ value: c.Description, label: c.Description })) : null,
    });
    if (type === 'rating') f.choices = Array.from({ length: Number(qi.Length ?? 5) }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
    fields.push(f);
    for (const c of choices) if (c.BranchInfo?.TargetQuestionId) branches.push({ fromField: f, choice: c.Description, target: c.BranchInfo.TargetQuestionId });
  }

  // A section reached only through a branch shows on that branch's answers.
  for (const [i, s] of sections.entries()) {
    const into = branches.filter(b => b.target === s.id);
    if (!into.length) continue;
    const step = steps[lead.length + i];
    const from = into[0].fromField;
    step.condition = { text: `${from.label} = ${into.map(b => b.choice).join(' / ')}`, dependsOn: null, values: into.map(b => b.choice) };
    (step.condition as any)._from = from; // resolved to a name after naming, in merge
    for (const f of fields) if (f.step === step.number) f.condition = step.condition;
  }
  return reading(def.title?.trim() || null, steps, fields, notes);
}

// ---------------------------------------------------------------- HubSpot

/** Fields from formFieldGroups; the consent checkboxes from metaData's legalConsentOptions (gap check, item 5). */
export function readHubSpot(def: any): Reading {
  const form = def.form ?? def;
  const fields: Field[] = [];
  const hsType = (t: string): FieldType => ({ text: 'text', textarea: 'textarea', select: 'select', radio: 'radio', checkbox: 'checkboxes', booleancheckbox: 'checkbox', number: 'number', date: 'date', file: 'file', phonenumber: 'tel' } as Record<string, FieldType>)[t] ?? 'other';
  for (const g of form.formFieldGroups ?? []) {
    for (const x of g.fields ?? []) {
      let type = hsType(x.fieldType);
      if (x.name === 'email') type = 'email';
      fields.push(newField('definition', {
        label: stripHtml(x.label), type, formId: x.name, required: !!x.required,
        choices: x.options?.length ? x.options.map((o: any) => ({ value: o.value, label: o.label })) : null,
        condition: x.dependentFieldFilters?.length ? { text: JSON.stringify(x.dependentFieldFilters), dependsOn: null, values: [] } : null,
      }));
    }
  }
  const meta = (form.metaData ?? []).find((m: any) => m.name === 'legalConsentOptions');
  if (meta?.value) {
    const lc = JSON.parse(meta.value);
    for (const c of lc.communicationConsentCheckboxes ?? []) {
      fields.push(newField('definition', {
        label: stripHtml(c.label), type: 'consent', formId: `LEGAL_CONSENT.subscription_type_${c.communicationTypeId}`, required: !!c.required,
      }));
    }
    if (lc.processingConsentType && lc.processingConsentType !== 'IMPLICIT') {
      fields.push(newField('definition', { label: stripHtml(lc.processingConsentCheckboxLabel), type: 'consent', formId: 'LEGAL_CONSENT.processing', required: true }));
    }
  }
  return reading(stripHtml(form.name) ?? null, [{ number: 1, title: null, condition: null }], fields);
}

// ---------------------------------------------------------------- Typeform

/** Each question is a step (Typeform shows one at a time); contact_info holds its own sub-fields. */
export function readTypeform(def: any): Reading {
  const fields: Field[] = [];
  const steps: Step[] = [];
  const tfType = (t: string): FieldType => ({ short_text: 'text', long_text: 'textarea', email: 'email', phone_number: 'tel', number: 'number', date: 'date', multiple_choice: 'radio', dropdown: 'select', yes_no: 'radio', legal: 'consent', rating: 'rating', opinion_scale: 'rating', file_upload: 'file', website: 'url' } as Record<string, FieldType>)[t] ?? 'other';
  const add = (x: any, step: number, group: string | null) => {
    const p = x.properties ?? {};
    let type = tfType(x.type);
    if (x.type === 'multiple_choice' && p.allow_multiple_selection) type = 'checkboxes';
    fields.push(newField('definition', {
      label: stripHtml(x.title), type, formId: x.ref ?? x.id, required: !!x.validations?.required, step,
      maxLength: x.validations?.max_length ?? null,
      choices: x.type === 'yes_no' ? [{ value: 'yes', label: 'Ja' }, { value: 'no', label: 'Nei' }]
        : p.choices?.length ? p.choices.map((c: any) => ({ value: c.ref ?? null, label: c.label })) : null,
    }));
    void group;
  };
  for (const x of def.fields ?? []) {
    const n = steps.length + 1;
    steps.push({ number: n, title: stripHtml(x.title), condition: null });
    if (x.properties?.fields?.length) for (const sub of x.properties.fields) add(sub, n, x.title);
    else add(x, n, null);
  }
  const notes = def.logic?.length ? ['Typeform logic jumps are in the definition and not yet read into conditions'] : [];
  return reading(stripHtml(def.title), steps.length ? steps : [{ number: 1, title: null, condition: null }], fields, notes);
}

export function readDefinition(platform: string, def: unknown): Reading | null {
  if (!def) return null;
  if (platform === 'msforms') return readMsForms(def);
  if (platform === 'hubspot') return readHubSpot(def);
  if (platform === 'typeform') return readTypeform(def);
  return null;
}

export { normLabel };
