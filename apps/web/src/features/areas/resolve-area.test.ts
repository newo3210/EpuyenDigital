import { resolveArea, type AccessibleArea } from './resolve-area';

// Fixtures - the caller's accessible areas (already filtered by current_area_ids() + is_active).
const inspectoria: AccessibleArea = {
  id: '0b9f6c2e-3d4a-4e5f-8a9b-1c2d3e4f5a6b',
  name: 'Inspectoría',
  slug: 'inspectoria',
  color: null,
};

class NotFound extends Error {}

function deps(areas: AccessibleArea[]) {
  return {
    listAccessibleAreas: vi.fn(async () => areas),
    notFound: vi.fn((): never => {
      throw new NotFound('NEXT_NOT_FOUND');
    }),
  };
}

// Area resolution - slug from the URL to an accessible area, 404 otherwise (no existence leak).
describe('resolveArea', () => {
  it('returns the accessible area for its slug', async () => {
    const d = deps([inspectoria]);
    await expect(resolveArea('inspectoria', d)).resolves.toEqual(inspectoria);
    expect(d.notFound).not.toHaveBeenCalled();
  });

  it('404s when the area is not accessible (hidden, foreign or inactive)', async () => {
    const d = deps([inspectoria]);
    await expect(resolveArea('obras', d)).rejects.toBeInstanceOf(NotFound);
    expect(d.notFound).toHaveBeenCalledTimes(1);
  });

  it('404s for a member with no areas', async () => {
    const d = deps([]);
    await expect(resolveArea('inspectoria', d)).rejects.toBeInstanceOf(NotFound);
  });

  it.each(['Inspectoria', '../admin', 'a', '', 'x'.repeat(41)])('404s for malformed slug %j without querying', async (slug) => {
    const d = deps([inspectoria]);
    await expect(resolveArea(slug, d)).rejects.toBeInstanceOf(NotFound);
    expect(d.listAccessibleAreas).not.toHaveBeenCalled();
  });
});
