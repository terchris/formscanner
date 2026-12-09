// The test values of D15: fixed, plainly fake, and nobody's. Typed only where a step will not open
// otherwise. Never a real person's name, address or number; never a national identity number
// (stops.neverType). The forms' owners can find what was typed by these values (runs/<time>.json).

export const TEST = {
  firstName: 'Formscanner',
  lastName: 'Test',
  fullName: 'Formscanner Test',
  /** example.invalid is reserved (RFC 2606): mail to it never reaches anyone. */
  email: 'formscanner-test@example.invalid',
  /** Eight digits, as Norwegian forms check; all zeros, which no subscriber has. */
  phone: '00000000',
  /** Oslo's post-office-box code: a real postcode, no one's home. */
  postcode: '0001',
  city: 'Oslo',
  address: 'Testveien 1',
  dateOfBirth: '01.01.1990',
  isoDate: '1990-01-01',
  year: '1990',
  number: '1',
  /** An age: a child's, since the forms that ask (Ferie for alle) ask about children. */
  age: '10',
  orgNumber: '000000000',
  text: 'Formscanner Test',
  longText: 'Test fra formscanner: lesing av skjemafelt, ikke en ekte henvendelse.',
} as const;

export interface TypeTarget {
  type: string;
  name: string | null;
  label: string | null;
  autocomplete: string | null;
  maxLength: number | null;
}

/** The test value for a field, by its type, autocomplete and label. */
export function testValueFor(f: TypeTarget): string {
  const hint = `${f.autocomplete ?? ''} ${f.name ?? ''} ${f.label ?? ''}`.toLowerCase();
  let v: string;
  if (f.type === 'email' || /e-?post|email/.test(hint)) v = TEST.email;
  else if (f.type === 'tel' || /\btel|mobil|telefon|phone/.test(hint)) v = TEST.phone;
  else if (f.type === 'date') v = TEST.isoDate;
  else if (/postnr|postnummer|postal|zip/.test(hint)) v = TEST.postcode;
  else if (/fødsels|birth|bdate/.test(hint)) v = TEST.dateOfBirth;
  else if (/\bår\b|year/.test(hint)) v = TEST.year;
  else if (/\balder\b|\bage\b/.test(hint)) v = TEST.age;
  else if (/organisasjonsnummer|org\.?nr|orgnr/.test(hint)) v = TEST.orgNumber;
  else if (/etternavn|family-name|lastname|last name|surname/.test(hint)) v = TEST.lastName;
  else if (/fornavn|given-name|firstname|first name/.test(hint)) v = TEST.firstName;
  else if (/\bnavn\b|name/.test(hint)) v = TEST.fullName;
  else if (/poststed|sted\b|city|by\b|address-level2/.test(hint)) v = TEST.city;
  else if (/adresse|address|street/.test(hint)) v = TEST.address;
  else if (f.type === 'number') v = TEST.number;
  else if (f.type === 'textarea') v = TEST.longText;
  else v = TEST.text;
  return f.maxLength ? v.slice(0, f.maxLength) : v;
}
