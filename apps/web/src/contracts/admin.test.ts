import { esAR } from '@/i18n/es-AR';
import {
  areaMemberInputSchema,
  createAreaInputSchema,
  createOperatorInputSchema,
  updateAreaInputSchema,
} from './admin';

const errors = esAR.admin.errors;
const AREA_ID = '5b0c8a4e-1f2d-4c3b-9a8e-7d6c5b4a3f21';
const USER_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';

// First field error - message for one field of a failed parse.
function firstError(result: { success: boolean; error?: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } } }, field: string) {
  return result.success ? undefined : result.error?.flatten().fieldErrors[field]?.[0];
}

// Area creation - name/slug/description/color mirror the areas check constraints.
describe('createAreaInputSchema', () => {
  it('trims the name, lower-cases the slug and nulls empty optionals', () => {
    expect(
      createAreaInputSchema.parse({ name: '  Tránsito ', slug: ' Transito ', description: '', color: '' }),
    ).toEqual({ name: 'Tránsito', slug: 'transito', description: null, color: null });
  });

  it('keeps a valid description and color', () => {
    const parsed = createAreaInputSchema.parse({
      name: 'Obras',
      slug: 'obras',
      description: 'Obras públicas',
      color: '#1a2b3c',
    });
    expect(parsed).toMatchObject({ description: 'Obras públicas', color: '#1a2b3c' });
  });

  it.each([
    [{ name: 'A', slug: 'ok' }, 'name', errors.areaName],
    [{ name: 'Obras', slug: 'con espacio' }, 'slug', errors.areaSlug],
    [{ name: 'Obras', slug: 'x' }, 'slug', errors.areaSlug],
    [{ name: 'Obras', slug: 'obras', color: 'red' }, 'color', errors.areaColor],
    [{ name: 'Obras', slug: 'obras', description: 'x'.repeat(501) }, 'description', errors.areaDescription],
  ])('rejects %o on %s', (input, field, message) => {
    expect(firstError(createAreaInputSchema.safeParse(input), field)).toBe(message);
  });
});

// Area update - rename and/or activate/deactivate one area.
describe('updateAreaInputSchema', () => {
  it('parses a rename and the active flag from form values', () => {
    expect(updateAreaInputSchema.parse({ areaId: AREA_ID, name: ' Inspectoría ', isActive: 'false' })).toEqual({
      areaId: AREA_ID,
      name: 'Inspectoría',
      isActive: false,
    });
  });

  it('requires a valid area id', () => {
    expect(updateAreaInputSchema.safeParse({ areaId: 'nope', isActive: 'true' }).success).toBe(false);
  });
});

// Membership - area + user ids, lead flag from a checkbox.
describe('areaMemberInputSchema', () => {
  it('defaults is_lead to false and reads a checked box as true', () => {
    expect(areaMemberInputSchema.parse({ areaId: AREA_ID, userId: USER_ID })).toEqual({
      areaId: AREA_ID,
      userId: USER_ID,
      isLead: false,
    });
    expect(areaMemberInputSchema.parse({ areaId: AREA_ID, userId: USER_ID, isLead: 'on' }).isLead).toBe(true);
  });
});

// Operator creation - username rules, full name, role, password ≥ 10 and optional initial area (D16).
describe('createOperatorInputSchema', () => {
  const valid = {
    username: ' Inspector.Juan ',
    fullName: ' Juan Pérez ',
    role: 'operator',
    password: 'clave-segura-1',
    areaId: AREA_ID,
  };

  it('normalizes username and name', () => {
    expect(createOperatorInputSchema.parse(valid)).toEqual({
      username: 'inspector.juan',
      fullName: 'Juan Pérez',
      role: 'operator',
      password: 'clave-segura-1',
      areaId: AREA_ID,
    });
  });

  it('treats an empty area as no initial area', () => {
    expect(createOperatorInputSchema.parse({ ...valid, areaId: '' }).areaId).toBeUndefined();
  });

  it.each([
    [{ username: 'a b' }, 'username', errors.username],
    [{ fullName: 'J' }, 'fullName', errors.fullName],
    [{ role: 'root' }, 'role', errors.role],
    [{ password: 'corta-123' }, 'password', errors.passwordLength],
  ])('rejects %o on %s', (patch, field, message) => {
    expect(firstError(createOperatorInputSchema.safeParse({ ...valid, ...patch }), field)).toBe(message);
  });
});
