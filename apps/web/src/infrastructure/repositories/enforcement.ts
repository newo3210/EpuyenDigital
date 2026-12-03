import { isEnforcementErrorCode } from '@/contracts/enforcement';
import { RepositoryError, type DbClient } from './errors';

export type AttentionCall = {
  id: string;
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
};

export type StoredDocument = {
  id: string;
  storagePath: string;
  mimeType: string;
  originalFilename: string;
  createdAt: string;
  vaccinatedOn?: string;
};

// rpcFailure - P0001 codes raised by enforcement functions keep their code.
function rpcFailure(error: { message: string; code?: string }): RepositoryError {
  if (error.code === 'P0001' && isEnforcementErrorCode(error.message)) return new RepositoryError(error.message, error.message);
  return new RepositoryError('enforcement.rpc_failed', error.message);
}

export async function recordAnimalAttentionCall(client: DbClient, animalId: string): Promise<void> {
  const { error } = await client.rpc('record_animal_attention_call', { p_animal_id: animalId });
  if (error) throw rpcFailure(error);
}

export async function voidAnimalAttentionCall(client: DbClient, callId: string, reason: string): Promise<void> {
  const { error } = await client.rpc('void_animal_attention_call', { p_call_id: callId, p_reason: reason });
  if (error) throw rpcFailure(error);
}

export async function recordAnimalInfraction(
  client: DbClient,
  input: { animalId: string; storagePath: string; mimeType: string; filename: string },
): Promise<void> {
  const { error } = await client.rpc('record_animal_infraction', {
    p_animal_id: input.animalId,
    p_storage_path: input.storagePath,
    p_mime_type: input.mimeType,
    p_original_filename: input.filename,
  });
  if (error) throw rpcFailure(error);
}

export async function recordAnimalRabies(
  client: DbClient,
  input: { animalId: string; storagePath: string; mimeType: string; filename: string; vaccinatedOn: string },
): Promise<void> {
  const { error } = await client.rpc('record_animal_rabies', {
    p_animal_id: input.animalId,
    p_storage_path: input.storagePath,
    p_mime_type: input.mimeType,
    p_original_filename: input.filename,
    p_vaccinated_on: input.vaccinatedOn,
  });
  if (error) throw rpcFailure(error);
}

export async function markAnimalDeceased(
  client: DbClient,
  input: { animalId: string; deceasedOn: string; expectedStatus: string },
): Promise<void> {
  const { error } = await client.rpc('mark_animal_deceased', {
    p_animal_id: input.animalId,
    p_deceased_on: input.deceasedOn,
    p_expected_status: input.expectedStatus,
  });
  if (error) throw rpcFailure(error);
}

export async function listAnimalAttentionCalls(client: DbClient, animalId: string): Promise<AttentionCall[]> {
  const { data, error } = await client
    .from('animal_attention_calls')
    .select('id, created_at, voided_at, void_reason')
    .eq('animal_id', animalId)
    .order('created_at', { ascending: false });
  if (error) throw new RepositoryError('enforcement.read_failed', error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    voidedAt: row.voided_at,
    voidReason: row.void_reason,
  }));
}

export async function listAnimalInfractions(client: DbClient, animalId: string): Promise<StoredDocument[]> {
  const { data, error } = await client
    .from('animal_infractions')
    .select('id, storage_path, mime_type, original_filename, created_at')
    .eq('animal_id', animalId)
    .order('created_at', { ascending: false });
  if (error) throw new RepositoryError('enforcement.read_failed', error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    originalFilename: row.original_filename,
    createdAt: row.created_at,
  }));
}

export async function listAnimalRabiesRecords(client: DbClient, animalId: string): Promise<StoredDocument[]> {
  const { data, error } = await client
    .from('animal_rabies_records')
    .select('id, storage_path, mime_type, original_filename, created_at, vaccinated_on')
    .eq('animal_id', animalId)
    .order('vaccinated_on', { ascending: false });
  if (error) throw new RepositoryError('enforcement.read_failed', error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    originalFilename: row.original_filename,
    createdAt: row.created_at,
    vaccinatedOn: row.vaccinated_on,
  }));
}
