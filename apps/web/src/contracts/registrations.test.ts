import { registrationSearchSchema } from './registrations';

const CITIZEN_ID = '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b';

// Registration search params - q, page, tab and the open owner card.
describe('registrationSearchSchema', () => {
  it('defaults to the first page of animals without a query', () => {
    expect(registrationSearchSchema.parse({})).toEqual({ q: '', page: 1, tab: 'animals', citizen: undefined });
  });

  it('trims the query, caps it at 80 characters and strips filter syntax characters', () => {
    expect(registrationSearchSchema.parse({ q: '  Firu(lais),*%  ' }).q).toBe('Firulais');
    expect(registrationSearchSchema.parse({ q: 'a'.repeat(120) }).q).toHaveLength(80);
  });

  it('keeps letters with accents, digits, spaces, dots, dashes and apostrophes', () => {
    expect(registrationSearchSchema.parse({ q: "Peña O'Higgins EPU-2026-00001 30.123.456" }).q).toBe(
      "Peña O'Higgins EPU-2026-00001 30.123.456",
    );
  });

  it('parses the citizens tab with an owner id and falls back on invalid values', () => {
    expect(registrationSearchSchema.parse({ tab: 'citizens', citizen: CITIZEN_ID, page: '3' })).toEqual({
      q: '',
      page: 3,
      tab: 'citizens',
      citizen: CITIZEN_ID,
    });
    expect(registrationSearchSchema.parse({ tab: 'x', citizen: 'nope', page: '-1' })).toEqual({
      q: '',
      page: 1,
      tab: 'animals',
      citizen: undefined,
    });
  });

  it('takes the first value of repeated params', () => {
    expect(registrationSearchSchema.parse({ q: ['Firulais', 'Otro'] }).q).toBe('Firulais');
  });

  it('parses the map tab', () => {
    expect(registrationSearchSchema.parse({ tab: 'map' }).tab).toBe('map');
  });
});
