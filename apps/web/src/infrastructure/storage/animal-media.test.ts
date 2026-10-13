import { createSupabaseMock } from '@/test/supabase-mock';
import { ANIMAL_MEDIA_URL_TTL_SECONDS, signAnimalMediaPaths } from './animal-media';

// Signed URLs - user client (storage RLS by org + area folder), 300 s, unsigned paths omitted.
describe('signAnimalMediaPaths', () => {
  it('signs every path for 300 seconds in the animal-media bucket', async () => {
    const mock = createSupabaseMock();

    await expect(signAnimalMediaPaths(mock.client, ['org/area/a.jpg', 'org/area/b.png'])).resolves.toEqual({
      'org/area/a.jpg': 'https://storage.test/org/area/a.jpg?token=t',
      'org/area/b.png': 'https://storage.test/org/area/b.png?token=t',
    });
    expect(ANIMAL_MEDIA_URL_TTL_SECONDS).toBe(300);
    expect(mock.storageCalls).toEqual([
      { bucket: 'animal-media', method: 'createSignedUrls', args: [['org/area/a.jpg', 'org/area/b.png'], 300] },
    ]);
  });

  it('deduplicates paths and skips the call when there are none', async () => {
    const mock = createSupabaseMock();
    await expect(signAnimalMediaPaths(mock.client, [])).resolves.toEqual({});
    expect(mock.storageCalls).toEqual([]);

    await signAnimalMediaPaths(mock.client, ['org/area/a.jpg', 'org/area/a.jpg']);
    expect(mock.storageCalls[0]?.args[0]).toEqual(['org/area/a.jpg']);
  });

  it('omits paths storage refused to sign (RLS or missing object)', async () => {
    const mock = createSupabaseMock();
    await expect(signAnimalMediaPaths(mock.client, ['org/area/a.jpg', 'org/other/denied.jpg'])).resolves.toEqual({
      'org/area/a.jpg': 'https://storage.test/org/area/a.jpg?token=t',
    });
  });

  it('returns no URLs when signing fails as a whole (page still renders labels)', async () => {
    const mock = createSupabaseMock();
    mock.setStorageError({ message: 'boom' });
    await expect(signAnimalMediaPaths(mock.client, ['org/area/a.jpg'])).resolves.toEqual({});
  });
});
