import type { RegistrationSearchKind } from '@/contracts/registrations';
import { RepositoryError, type DbClient } from './errors';

// Page sizes - 25 rows per page (spec); owner lookups and last-contact scans are capped.
export const REGISTRATION_PAGE_SIZE = 25;
const OWNER_MATCH_LIMIT = 50;
const LAST_CONTACT_SCAN_LIMIT = 1000;

// Read models - list row, owner card, stored photo and animal detail (no traits columns exist or are read).
export type RegistrationRow = {
  id: string;
  municipalId: string;
  name: string;
  species: string;
  ownerName: string | null;
  createdAt: string;
  photoCount: number;
  attentionCallCount: number;
  infractionCount: number;
  lastRabiesOn: string | null;
  status: string;
};

export type OwnerCardData = {
  id: string;
  fullName: string | null;
  documentId: string | null;
  addressLine: string | null;
  latitude: number | null;
  longitude: number | null;
  phones: string[];
};

export type StoredAnimalPhoto = { id: string; kind: string; storagePath: string; createdAt: string };

export type AnimalDetail = {
  id: string;
  municipalId: string;
  name: string;
  species: string;
  sex: string;
  breedColor: string;
  size: string;
  ageStage: string;
  sterilized: string;
  rabiesStatus: string;
  microchip: string | null;
  status: string;
  latitude: number | null;
  longitude: number | null;
  createdAt: string;
  attentionCallCount: number;
  infractionCount: number;
  lastRabiesOn: string | null;
  deceasedOn: string | null;
  owner: OwnerCardData | null;
  photos: StoredAnimalPhoto[];
};

export type RegistrationMapPoint = {
  id: string;
  municipalId: string;
  name: string;
  status: string;
  latitude: number;
  longitude: number;
};

export type CitizenRow = {
  id: string;
  fullName: string | null;
  documentId: string | null;
  phone: string | null;
  animalCount: number;
  lastContactAt: string | null;
};

// Column lists - explicit, never `*`; full literals so supabase-js infers the row types.
const LIST_COLUMNS =
  'id, municipal_id, name, species, status, created_at, attention_call_count, infraction_count, last_rabies_on, citizen:citizens(full_name), animal_photos(count)';
const OWNER_IN_AREA_COLUMNS =
  'id, full_name, document_id, address_line, latitude, longitude, citizen_phones(phone_normalized), citizen_areas!inner(area_id)';
export const ANIMAL_DETAIL_COLUMNS =
  'id, municipal_id, name, species, sex, breed_color, size, age_stage, sterilized, rabies_status, microchip, status, latitude, longitude, created_at, attention_call_count, infraction_count, last_rabies_on, deceased_on, citizen:citizens(id, full_name, document_id, address_line, latitude, longitude, citizen_phones(phone_normalized)), animal_photos(id, kind, storage_path, created_at)';

// Row helpers - page range (+1 row to detect a next page) and owner mapping.
const pageRange = (page: number): [number, number] => {
  const from = (page - 1) * REGISTRATION_PAGE_SIZE;
  return [from, from + REGISTRATION_PAGE_SIZE];
};

type OwnerRow = {
  id: string;
  full_name: string | null;
  document_id: string | null;
  address_line: string | null;
  latitude: number | null;
  longitude: number | null;
  citizen_phones: { phone_normalized: string }[] | null;
};

function toOwner(row: OwnerRow): OwnerCardData {
  return {
    id: row.id,
    fullName: row.full_name,
    documentId: row.document_id,
    addressLine: row.address_line,
    latitude: row.latitude,
    longitude: row.longitude,
    phones: (row.citizen_phones ?? []).map((phone) => phone.phone_normalized),
  };
}

// matchingCitizenIds - RLS-visible citizens by exact document or partial name.
async function matchingCitizenIds(client: DbClient, search: RegistrationSearchKind): Promise<string[]> {
  const query = client.from('citizens').select('id');
  const filtered =
    search.kind === 'document' ? query.eq('document_id', search.value) : query.ilike('full_name', `%${search.value}%`);
  const { data, error } = await filtered.limit(OWNER_MATCH_LIMIT);
  if (error) throw new RepositoryError('registrations.read_failed', error.message);
  return (data ?? []).map((row) => row.id);
}

// listAreaRegistrations - area animals newest first; search by municipal id, owner document, or animal / owner name.
export async function listAreaRegistrations(
  client: DbClient,
  params: { areaId: string; page: number; search: RegistrationSearchKind | null },
): Promise<{ rows: RegistrationRow[]; hasNextPage: boolean }> {
  const { search } = params;
  const ownerIds = search && search.kind !== 'municipalId' ? await matchingCitizenIds(client, search) : [];
  if (search?.kind === 'document' && ownerIds.length === 0) return { rows: [], hasNextPage: false };

  let query = client.from('animals').select(LIST_COLUMNS).eq('area_id', params.areaId);
  if (search?.kind === 'municipalId') query = query.eq('municipal_id', search.value);
  if (search?.kind === 'document') query = query.in('citizen_id', ownerIds);
  if (search?.kind === 'text') {
    const byName = `name.ilike."%${search.value}%"`;
    query = query.or(ownerIds.length > 0 ? `${byName},citizen_id.in.(${ownerIds.join(',')})` : byName);
  }

  const { data, error } = await query.order('created_at', { ascending: false }).range(...pageRange(params.page));
  if (error) throw new RepositoryError('registrations.read_failed', error.message);

  const rows = data ?? [];
  return {
    hasNextPage: rows.length > REGISTRATION_PAGE_SIZE,
    rows: rows.slice(0, REGISTRATION_PAGE_SIZE).map((row) => ({
      id: row.id,
      municipalId: row.municipal_id,
      name: row.name,
      species: row.species,
      ownerName: row.citizen?.full_name ?? null,
      createdAt: row.created_at,
      photoCount: row.animal_photos?.[0]?.count ?? 0,
      attentionCallCount: row.attention_call_count,
      infractionCount: row.infraction_count,
      lastRabiesOn: row.last_rabies_on,
      status: row.status,
    })),
  };
}

// findAreaAnimal - one animal of the area with owner and photos; null when RLS hides it or it is in another area.
export async function findAreaAnimal(
  client: DbClient,
  params: { areaId: string; animalId: string },
): Promise<AnimalDetail | null> {
  const { data, error } = await client
    .from('animals')
    .select(ANIMAL_DETAIL_COLUMNS)
    .eq('id', params.animalId)
    .eq('area_id', params.areaId)
    .maybeSingle();
  if (error) throw new RepositoryError('registrations.read_failed', error.message);
  if (!data) return null;

  return {
    id: data.id,
    municipalId: data.municipal_id,
    name: data.name,
    species: data.species,
    sex: data.sex,
    breedColor: data.breed_color,
    size: data.size,
    ageStage: data.age_stage,
    sterilized: data.sterilized,
    rabiesStatus: data.rabies_status,
    microchip: data.microchip,
    status: data.status,
    latitude: data.latitude,
    longitude: data.longitude,
    createdAt: data.created_at,
    attentionCallCount: data.attention_call_count,
    infractionCount: data.infraction_count,
    lastRabiesOn: data.last_rabies_on,
    deceasedOn: data.deceased_on,
    owner: data.citizen ? toOwner(data.citizen) : null,
    photos: (data.animal_photos ?? []).map((photo) => ({
      id: photo.id,
      kind: photo.kind,
      storagePath: photo.storage_path,
      createdAt: photo.created_at,
    })),
  };
}

// findAreaLineId - first WhatsApp line of the area (owner conversation links).
export async function findAreaLineId(client: DbClient, areaId: string): Promise<string | null> {
  const { data, error } = await client
    .from('whatsapp_lines')
    .select('id')
    .eq('area_id', areaId)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  if (error) throw new RepositoryError('registrations.read_failed', error.message);
  return data?.id ?? null;
}

// findAreaCitizen - owner card only for citizens linked to the area.
export async function findAreaCitizen(
  client: DbClient,
  params: { areaId: string; citizenId: string },
): Promise<OwnerCardData | null> {
  const { data, error } = await client
    .from('citizens')
    .select(OWNER_IN_AREA_COLUMNS)
    .eq('id', params.citizenId)
    .eq('citizen_areas.area_id', params.areaId)
    .maybeSingle();
  if (error) throw new RepositoryError('registrations.read_failed', error.message);
  return data ? toOwner(data) : null;
}

// listAreaCitizens - citizens linked to the area (newest link first) with area animal count and last contact.
export async function listAreaCitizens(
  client: DbClient,
  params: { areaId: string; page: number },
): Promise<{ rows: CitizenRow[]; hasNextPage: boolean }> {
  const { data, error } = await client
    .from('citizen_areas')
    .select('first_seen_at, citizen:citizens(id, full_name, document_id, citizen_phones(phone_normalized))')
    .eq('area_id', params.areaId)
    .order('first_seen_at', { ascending: false })
    .range(...pageRange(params.page));
  if (error) throw new RepositoryError('registrations.read_failed', error.message);

  const links = data ?? [];
  const citizens = links
    .slice(0, REGISTRATION_PAGE_SIZE)
    .flatMap((link) => (link.citizen ? [link.citizen] : []))
    .map((citizen) => ({
      id: citizen.id,
      fullName: citizen.full_name,
      documentId: citizen.document_id,
      phones: (citizen.citizen_phones ?? []).map((phone) => phone.phone_normalized),
    }));
  if (citizens.length === 0) return { rows: [], hasNextPage: false };

  // Animal counts - area animals of the listed citizens.
  const { data: animals, error: animalsError } = await client
    .from('animals')
    .select('citizen_id')
    .eq('area_id', params.areaId)
    .in('citizen_id', citizens.map((citizen) => citizen.id));
  if (animalsError) throw new RepositoryError('registrations.read_failed', animalsError.message);
  const counts = new Map<string, number>();
  for (const animal of animals ?? []) counts.set(animal.citizen_id, (counts.get(animal.citizen_id) ?? 0) + 1);

  // Last contact - newest area message per phone (bounded scan, newest first).
  const phones = citizens.flatMap((citizen) => citizen.phones);
  const lastByPhone = new Map<string, string>();
  if (phones.length > 0) {
    const { data: messages, error: messagesError } = await client
      .from('messages')
      .select('phone_normalized, created_at')
      .eq('area_id', params.areaId)
      .in('phone_normalized', phones)
      .order('created_at', { ascending: false })
      .limit(LAST_CONTACT_SCAN_LIMIT);
    if (messagesError) throw new RepositoryError('registrations.read_failed', messagesError.message);
    for (const message of messages ?? []) {
      if (!lastByPhone.has(message.phone_normalized)) lastByPhone.set(message.phone_normalized, message.created_at);
    }
  }

  return {
    hasNextPage: links.length > REGISTRATION_PAGE_SIZE,
    rows: citizens.map((citizen) => {
      const contacts = citizen.phones.flatMap((phone) => lastByPhone.get(phone) ?? []).sort();
      return {
        id: citizen.id,
        fullName: citizen.fullName,
        documentId: citizen.documentId,
        phone: citizen.phones[0] ?? null,
        animalCount: counts.get(citizen.id) ?? 0,
        lastContactAt: contacts.at(-1) ?? null,
      };
    }),
  };
}

const MAP_COLUMNS = 'id, municipal_id, name, status, latitude, longitude, citizen:citizens(latitude, longitude)';

// listAreaMapPoints - animals of the area with a resolvable GPS point (animal coords, else owner).
export async function listAreaMapPoints(client: DbClient, areaId: string): Promise<{
  points: RegistrationMapPoint[];
  withoutLocation: number;
}> {
  const { data, error } = await client.from('animals').select(MAP_COLUMNS).eq('area_id', areaId);
  if (error) throw new RepositoryError('registrations.read_failed', error.message);

  const points: RegistrationMapPoint[] = [];
  let withoutLocation = 0;
  for (const row of data ?? []) {
    const latitude = row.latitude ?? row.citizen?.latitude ?? null;
    const longitude = row.longitude ?? row.citizen?.longitude ?? null;
    if (latitude == null || longitude == null) {
      withoutLocation += 1;
      continue;
    }
    points.push({
      id: row.id,
      municipalId: row.municipal_id,
      name: row.name,
      status: row.status,
      latitude: Number(latitude),
      longitude: Number(longitude),
    });
  }
  return { points, withoutLocation };
}
