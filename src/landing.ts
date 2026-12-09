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
  // eqtiming: "Meld på" puts a class in a basket (a POST); the walker's opener does it, once.
};
