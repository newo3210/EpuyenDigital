import { documentExtension, sniffDocumentMime, MAX_DOCUMENT_BYTES, type DocumentMime } from '@epuyen/shared';
import {
  attentionCallInputSchema,
  infractionUploadMetaSchema,
  isEnforcementErrorCode,
  markDeceasedInputSchema,
  rabiesUploadMetaSchema,
  voidAttentionCallInputSchema,
  type EnforcementErrorCode,
} from '@/contracts/enforcement';
import { RepositoryError } from '@/infrastructure/repositories/errors';

// Operation outcome - ok, invalid input, a SQL code, or a failure code for logs.
type Failure =
  | { status: 'invalid' }
  | { status: 'rejected'; code: EnforcementErrorCode }
  | { status: 'failed'; code: string };

export type EnforcementResult = { status: 'ok' } | Failure;

export type StoredDocument = { storagePath: string; mimeType: DocumentMime; filename: string };

export type RecordFileDeps<TRecord> = {
  animalId: string;
  orgId: string;
  areaId: string;
  generateId: () => string;
  uploadObject: (path: string, bytes: Uint8Array, contentType: string) => Promise<void>;
  removeObject: (path: string) => Promise<void>;
  record: (input: TRecord) => Promise<void>;
};

export type RecordCallDeps = { record: (animalId: string) => Promise<void> };
export type VoidCallDeps = { voidCall: (callId: string, reason: string) => Promise<void> };
export type MarkDeceasedDeps = { mark: (animalId: string, deceasedOn: string, expectedStatus: 'active') => Promise<void> };

// toFailure - SQL codes become rejected; other repository codes stay generic.
function toFailure(error: unknown): Failure {
  if (error instanceof RepositoryError) {
    return isEnforcementErrorCode(error.code) ? { status: 'rejected', code: error.code } : { status: 'failed', code: error.code };
  }
  return { status: 'failed', code: 'unexpected' };
}

// sanitizeFilename - basename only, 80 chars, no path separators.
export function sanitizeFilename(name: string): string {
  const base = name.replace(/\\/g, '/').split('/').pop() ?? 'file';
  const cleaned = base.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 80) || 'file';
}

// recordAttentionCall - area membership is enforced in SQL.
export async function recordAttentionCall(input: unknown, deps: RecordCallDeps): Promise<EnforcementResult> {
  const parsed = attentionCallInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid' };
  try {
    await deps.record(parsed.data.animalId);
    return { status: 'ok' };
  } catch (error) {
    return toFailure(error);
  }
}

// voidAttentionCall - admin-only in SQL; reason 2–200 chars.
export async function voidAttentionCall(input: unknown, deps: VoidCallDeps): Promise<EnforcementResult> {
  const parsed = voidAttentionCallInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid' };
  try {
    await deps.voidCall(parsed.data.callId, parsed.data.reason);
    return { status: 'ok' };
  } catch (error) {
    return toFailure(error);
  }
}

// markDeceased - active animals only; SQL rejects future dates and a second death.
export async function markDeceased(input: unknown, deps: MarkDeceasedDeps): Promise<EnforcementResult> {
  const parsed = markDeceasedInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid' };
  try {
    await deps.mark(parsed.data.animalId, parsed.data.deceasedOn, parsed.data.expectedStatus);
    return { status: 'ok' };
  } catch (error) {
    return toFailure(error);
  }
}

// sniffAndStore - shared upload: sniff, put object, RPC, compensate on RPC failure.
async function sniffAndStore<TRecord>(
  file: { bytes: Uint8Array; name: string; kind: 'infraction' | 'rabies' },
  deps: RecordFileDeps<TRecord>,
  toRecord: (stored: StoredDocument) => TRecord,
): Promise<EnforcementResult> {
  if (file.bytes.byteLength === 0 || file.bytes.byteLength > MAX_DOCUMENT_BYTES) return { status: 'invalid' };
  const mime = sniffDocumentMime(file.bytes);
  if (!mime) return { status: 'invalid' };

  const filename = sanitizeFilename(file.name);
  const path = `${deps.orgId}/${deps.areaId}/${deps.animalId}/${file.kind}/${deps.generateId()}.${documentExtension(mime)}`;
  try {
    await deps.uploadObject(path, file.bytes, mime);
  } catch (error) {
    return toFailure(error);
  }

  try {
    await deps.record(toRecord({ storagePath: path, mimeType: mime, filename }));
    return { status: 'ok' };
  } catch (error) {
    await deps.removeObject(path).catch(() => undefined);
    return toFailure(error);
  }
}

// recordInfraction - file only; SQL rejects deceased animals.
export async function recordInfraction(
  input: unknown,
  file: { bytes: Uint8Array; name: string },
  deps: RecordFileDeps<StoredDocument>,
): Promise<EnforcementResult> {
  const parsed = infractionUploadMetaSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid' };
  return sniffAndStore({ ...file, kind: 'infraction' }, { ...deps, animalId: parsed.data.animalId }, (stored) => stored);
}

// recordRabies - file + vaccination date; SQL keeps last_rabies_on as the latest date.
export async function recordRabies(
  input: unknown,
  file: { bytes: Uint8Array; name: string },
  deps: RecordFileDeps<StoredDocument & { vaccinatedOn: string }>,
): Promise<EnforcementResult> {
  const parsed = rabiesUploadMetaSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid' };
  return sniffAndStore({ ...file, kind: 'rabies' }, { ...deps, animalId: parsed.data.animalId }, (stored) => ({
    ...stored,
    vaccinatedOn: parsed.data.vaccinatedOn,
  }));
}
