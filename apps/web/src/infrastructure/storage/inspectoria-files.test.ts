import { createSupabaseMock } from '@/test/supabase-mock';
import { INSPECTORIA_FILE_URL_TTL_SECONDS, signInspectoriaFilePaths, uploadInspectoriaFile } from './inspectoria-files';

describe('signInspectoriaFilePaths', () => {
  it('signs every path for 300 seconds in the inspectoria-files bucket', async () => {
    const mock = createSupabaseMock();

    await expect(signInspectoriaFilePaths(mock.client, ['org/area/a.jpg', 'org/area/b.pdf'])).resolves.toEqual({
      'org/area/a.jpg': 'https://storage.test/org/area/a.jpg?token=t',
      'org/area/b.pdf': 'https://storage.test/org/area/b.pdf?token=t',
    });
    expect(INSPECTORIA_FILE_URL_TTL_SECONDS).toBe(300);
    expect(mock.storageCalls).toEqual([
      { bucket: 'inspectoria-files', method: 'createSignedUrls', args: [['org/area/a.jpg', 'org/area/b.pdf'], 300] },
    ]);
  });

  it('omits paths storage refused to sign', async () => {
    const mock = createSupabaseMock();
    await expect(signInspectoriaFilePaths(mock.client, ['org/area/a.jpg', 'org/other/denied.jpg'])).resolves.toEqual({
      'org/area/a.jpg': 'https://storage.test/org/area/a.jpg?token=t',
    });
  });
});

describe('uploadInspectoriaFile', () => {
  it('uploads without upsert', async () => {
    const mock = createSupabaseMock();
    const bytes = Uint8Array.from([0xff, 0xd8]);
    await uploadInspectoriaFile(mock.client, 'org/area/animal/infraction/uuid.jpg', bytes, 'image/jpeg');
    expect(mock.storageCalls).toEqual([
      {
        bucket: 'inspectoria-files',
        method: 'upload',
        args: ['org/area/animal/infraction/uuid.jpg', bytes, { contentType: 'image/jpeg', upsert: false }],
      },
    ]);
  });
});
