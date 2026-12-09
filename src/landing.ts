// D8: from a landing page, the one ordinary link that leads to the form.
import type { Locator, Page } from 'playwright';

export interface Landing {
  /** The link to follow. */
  link: (page: Page) => Locator;
  /** What the link is, in words, for the run record. */
  what: string;
}

export const LANDINGS: Record<string, Landing> = {
  'rodekors.service-now.com--varsle': {
    link: page => page.getByRole('main').getByRole('link').first(),
    what: 'the link under "I want to report non-compliance at the Norwegian Red Cross"',
  },
  'signup.eqtiming.com--blodomlopet-2027-g295.61335--7e89c101': {
    // Five classes, each with its own "Meld på"; the first (10 km) is followed. The others are
    // taken to be the same form with another class chosen; not-read.md says so.
    link: page => page.getByRole('link', { name: 'Meld på' }).first(),
    what: 'the first "Meld på" (10 km)',
  },
};
