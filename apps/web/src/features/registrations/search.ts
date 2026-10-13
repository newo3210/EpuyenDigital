import { validateDocumentId } from '@epuyen/shared';
import type { RegistrationSearchKind } from '@/contracts/registrations';

// Municipal id - {BARRIO3}-{YYYY}-{SEQ5} (EPU fallback prefix included).
const MUNICIPAL_ID = /^[A-Z]{3}-\d{4}-\d{5}$/;

// classifySearch - sanitized query to the filter the repository applies; empty → no filter.
export function classifySearch(query: string): RegistrationSearchKind | null {
  const value = query.trim();
  if (!value) return null;
  if (MUNICIPAL_ID.test(value.toUpperCase())) return { kind: 'municipalId', value: value.toUpperCase() };
  if (/\d/.test(value)) {
    const document = validateDocumentId(value);
    if (document) return { kind: 'document', value: document };
  }
  return { kind: 'text', value };
}
