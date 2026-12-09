// The clicks that open a form whose fields stand behind a button or link (D9, D14), by form key, so
// that no generic rule decides them: these buttons could otherwise read as a final submit
// ("Signer nå!") or as a choice like any other ("Meg selv").
//
// A form has one or more branches, each a list of openers clicked in order. The first branch is
// walked on the visit's page; each further one on a second load of the page in the same run (Q18).
export interface Opener {
  /** The button or link to click, by its accessible name. */
  name: string | RegExp;
  role: 'button' | 'link';
  /** Paths from here that are not walked at all; not-read.md says so. */
  others?: string[];
  /** When the opener is one choice among buttons: the question and its choices, as the page labels them. */
  field?: { label: string; choices: string[] };
}

export type Branch = Opener[];

const VIPPS: Opener = { name: /^Gi med Vipps$/i, role: 'button' };
const AVTALEGIRO: Opener = { name: /^Gi med AvtaleGiro$/i, role: 'button' };

// The page labels these steps itself: titlestep1="Bli medlem her. Hvem skal meldes inn?", and "Velg medlemskap:".
// "Familie eller andre" and "Andre" lead to the membership giro form, which is its own FormURL.
const WHO: Opener = { name: /^Meg selv$/i, role: 'button', field: { label: 'Bli medlem her. Hvem skal meldes inn?', choices: ['Meg selv', 'Familie eller andre'] } };
const KIND = { label: 'Velg medlemskap', choices: ['Voksen 300 kr', 'Ung (13-30 år) 100 kr', 'Andre'] };

export const BRANCHES: Record<string, Branch[]> = {
  'www.rodekors.no--stott-arbeidet-rode-kors-giver': [[VIPPS], [AVTALEGIRO]],
  'www.rodekors.no--stott-arbeidet-gi-en-gave-nodhjelp-til-sudan': [[VIPPS], [AVTALEGIRO]],
  'www.rodekors.no--bli-medlem': [
    [WHO, { name: /^Voksen\s*300 kr$/i, role: 'button', field: KIND }],
    [WHO, { name: /^Ung\b.*100 kr$/i, role: 'button' }],
  ],
  'www.rodekors.no--stott-arbeidet-underskriftskampanje-ferie-barn': [[{ name: /^Signer nå!?$/i, role: 'link' }]],
  'rodekors.service-now.com--varsle': [[{ name: /^Report Sheet$/i, role: 'button' }]],
  // "Meld på" puts the class in a basket; the participant's details are asked on the way from the basket
  // to payment, where the walk stops (D16).
  'signup.eqtiming.com--blodomlopet-2027-g295.61335--7e89c101': [[
    { name: /^Meld på$/i, role: 'link', others: ['"Meld på" for the four other classes'] },
    { name: /Handlekurv/i, role: 'link' },
  ]],
};

/** The branch's name, for conditions and the record: the openers' names, in order. */
export function branchName(b: Branch): string {
  return b.map(o => (typeof o.name === 'string' ? o.name : o.name.source.replace(/^\^|\$$/g, '').replace(/\\s\*|\\s\+/g, ' ').replace(/\\b|\.\*/g, ''))).join(' → ');
}
