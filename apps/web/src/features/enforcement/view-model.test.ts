import { esAR } from '@/i18n/es-AR';
import { enforcementErrorMessage } from './view-model';

const copy = esAR.registrations.enforcement;

describe('enforcementErrorMessage', () => {
  it('maps ANIMAL_DECEASED to the freeze copy', () => {
    expect(enforcementErrorMessage('ANIMAL_DECEASED')).toBe(copy.errors.ANIMAL_DECEASED);
  });

  it('falls back to the generic failure', () => {
    expect(enforcementErrorMessage('unexpected')).toBe(copy.errors.failed);
  });
});
