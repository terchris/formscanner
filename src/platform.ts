// Which platform draws a form, from where it ended up and what its raw page holds.

export type Platform =
  | 'episerver-forms' | 'rodekors-script' | 'rodekors-server' | 'mittrodekors' | 'dialogapi' | 'icrc'
  | 'msforms' | 'hubspot' | 'typeform' | 'servicenow' | 'webinargeek' | 'eqtiming' | 'other';

export function detectPlatform(finalUrl: string, raw: string): Platform {
  const host = new URL(finalUrl).hostname;
  if (host === 'forms.office.com' || host === 'forms.cloud.microsoft') return 'msforms';
  if (host.endsWith('.hs-sites-eu1.com') || host.endsWith('.hs-sites.com') || /hsforms\.(net|com)/.test(raw) && /portalId/.test(raw)) return 'hubspot';
  if (host.endsWith('.typeform.com')) return 'typeform';
  if (host.endsWith('.service-now.com')) return 'servicenow';
  if (host.endsWith('.webinargeek.com')) return 'webinargeek';
  if (host.endsWith('eqtiming.com')) return 'eqtiming';
  if (host === 'pub.dialogapi.no') return 'dialogapi';
  if (host === 'nor.reach.icrc.org') return 'icrc';
  if (host === 'www.mittrodekors.no') return 'mittrodekors';
  if (host === 'www.rodekors.no') {
    if (/__field_/.test(raw)) return 'episerver-forms';
    // A form the server draws: a <form> posting to the site, other than search and feedback.
    if (/<form\b(?![^>]*(?:duckduckgo|\/Feedback\/))[^>]*method="post"/i.test(raw)) return 'rodekors-server';
    return 'rodekors-script';
  }
  return 'other';
}

/** The browser-like client name of D7, for Webinargeek only. */
export function needsBrowserLikeName(url: string): boolean {
  return new URL(url).hostname.endsWith('.webinargeek.com');
}
