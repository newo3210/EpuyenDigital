import { classifySearch } from './search';

// Search classification - municipal id exact, document exact (normalized), otherwise text on animal / owner name.
describe('classifySearch', () => {
  it('returns null for an empty query', () => {
    expect(classifySearch('')).toBeNull();
    expect(classifySearch('   ')).toBeNull();
  });

  it.each(['EPU-2026-00001', 'epu-2026-00001', 'CEN-2026-00012'])('treats %s as a municipal id', (q) => {
    expect(classifySearch(q)).toEqual({ kind: 'municipalId', value: q.toUpperCase() });
  });

  it.each([
    ['30.123.456', '30123456'],
    ['30123456', '30123456'],
    ['1234567', '1234567'],
  ])('treats %s as a DNI', (q, value) => {
    expect(classifySearch(q)).toEqual({ kind: 'document', value });
  });

  it('treats a passport-like token as a document', () => {
    expect(classifySearch('aa123456')).toEqual({ kind: 'document', value: 'AA123456' });
  });

  it('treats anything else as a name search', () => {
    expect(classifySearch('  Firulais ')).toEqual({ kind: 'text', value: 'Firulais' });
    expect(classifySearch('Ana Pérez')).toEqual({ kind: 'text', value: 'Ana Pérez' });
  });

  it('keeps short words as text, not documents', () => {
    expect(classifySearch('Toby')).toEqual({ kind: 'text', value: 'Toby' });
  });
});
