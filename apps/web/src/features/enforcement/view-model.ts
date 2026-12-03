import { isEnforcementErrorCode } from '@/contracts/enforcement';
import { esAR } from '@/i18n/es-AR';

const copy = esAR.registrations.enforcement;

// enforcementErrorMessage - es-AR for a SQL code; anything else is the generic failure.
export function enforcementErrorMessage(code: string): string {
  return isEnforcementErrorCode(code) ? copy.errors[code] : copy.errors.failed;
}