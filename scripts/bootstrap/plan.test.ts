import { describe, expect, it } from 'vitest';
import {
  adminCredentialsSchema,
  assertProjectRef,
  credentialsNeeded,
  formatSummary,
  generateWebhookSecret,
  hashWebhookSecret,
  parseBootstrapEnv,
  planBootstrap,
  projectRefFromUrl,
  type BootstrapState,
} from './plan';

// Fixtures - empty project vs fully bootstrapped project.
const EMPTY: BootstrapState = {
  organization: null,
  area: null,
  line: null,
  settings: null,
  lineSecretHash: null,
  adminUser: null,
  adminProfile: null,
  adminMembership: null,
};

const DONE: BootstrapState = {
  organization: { id: 'org-1' },
  area: { id: 'area-1', orgId: 'org-1' },
  line: { id: 'line-1', orgId: 'org-1', areaId: 'area-1' },
  settings: { sendMode: 'production' },
  lineSecretHash: 'a'.repeat(64),
  adminUser: { id: 'user-1' },
  adminProfile: { orgId: 'org-1', role: 'admin', isActive: true },
  adminMembership: { isLead: true },
};

const REF = 'ornqhujsmwjaegjadjar';

describe('projectRefFromUrl', () => {
  it('reads the ref from a Supabase cloud URL', () => {
    expect(projectRefFromUrl(`https://${REF}.supabase.co`)).toBe(REF);
  });

  it('maps the local stack to "local"', () => {
    expect(projectRefFromUrl('http://127.0.0.1:54321')).toBe('local');
    expect(projectRefFromUrl('http://localhost:54321')).toBe('local');
  });

  it('returns null for any other host', () => {
    expect(projectRefFromUrl('https://example.com')).toBeNull();
    expect(projectRefFromUrl('not a url')).toBeNull();
  });
});

describe('assertProjectRef', () => {
  it('passes when the confirmation equals the URL ref', () => {
    expect(() => assertProjectRef(`https://${REF}.supabase.co`, REF)).not.toThrow();
  });

  it('refuses a different ref before any write', () => {
    expect(() => assertProjectRef(`https://${REF}.supabase.co`, 'otherprojectref00000')).toThrow('WRONG_PROJECT_REF');
  });

  it('refuses an empty confirmation and unknown hosts', () => {
    expect(() => assertProjectRef(`https://${REF}.supabase.co`, '')).toThrow('WRONG_PROJECT_REF');
    expect(() => assertProjectRef('https://example.com', 'example')).toThrow('UNKNOWN_PROJECT_URL');
  });
});

describe('parseBootstrapEnv', () => {
  it('defaults to the cloud values of .env.local', () => {
    const env = parseBootstrapEnv({
      SUPABASE_CLOUD_URL: `https://${REF}.supabase.co`,
      SUPABASE_CLOUD_SERVICE_ROLE_KEY: 'cloud-key',
    });
    expect(env).toEqual({ url: `https://${REF}.supabase.co`, serviceRoleKey: 'cloud-key', confirmProjectRef: undefined });
  });

  it('lets BOOTSTRAP_* override the defaults (local rehearsal)', () => {
    const env = parseBootstrapEnv({
      SUPABASE_CLOUD_URL: `https://${REF}.supabase.co`,
      SUPABASE_CLOUD_SERVICE_ROLE_KEY: 'cloud-key',
      BOOTSTRAP_SUPABASE_URL: 'http://127.0.0.1:54321',
      BOOTSTRAP_SERVICE_ROLE_KEY: 'local-key',
      BOOTSTRAP_CONFIRM_PROJECT_REF: 'local',
    });
    expect(env).toEqual({ url: 'http://127.0.0.1:54321', serviceRoleKey: 'local-key', confirmProjectRef: 'local' });
  });

  it('names the missing variables without printing values', () => {
    expect(() => parseBootstrapEnv({ SUPABASE_CLOUD_SERVICE_ROLE_KEY: 'secret-value' })).toThrow(/SUPABASE_CLOUD_URL/);
    expect(() => parseBootstrapEnv({ SUPABASE_CLOUD_SERVICE_ROLE_KEY: 'secret-value' })).not.toThrow(/secret-value/);
    expect(() => parseBootstrapEnv({ SUPABASE_CLOUD_URL: `https://${REF}.supabase.co` })).toThrow(
      /SUPABASE_CLOUD_SERVICE_ROLE_KEY/,
    );
  });
});

describe('planBootstrap', () => {
  it('creates everything on an empty project, in dependency order', () => {
    expect(planBootstrap(EMPTY).map((action) => action.type)).toEqual([
      'create_organization',
      'create_area',
      'create_line',
      'create_settings',
      'create_line_secret',
      'create_admin_user',
      'create_admin_profile',
      'ensure_membership',
    ]);
  });

  it('is idempotent: a bootstrapped project plans nothing', () => {
    expect(planBootstrap(DONE)).toEqual([]);
  });

  it('inserts settings as production with an empty allowlist only when the row is missing', () => {
    expect(planBootstrap({ ...DONE, settings: null })).toEqual([
      { type: 'create_settings', sendMode: 'production', allowlistPhones: [] },
    ]);
  });

  it('keeps an existing send mode (a paused bot stays paused)', () => {
    expect(planBootstrap({ ...DONE, settings: { sendMode: 'dry_run' } })).toEqual([]);
    expect(planBootstrap({ ...DONE, settings: { sendMode: 'allowlist' } })).toEqual([]);
  });

  it('generates a secret only when the line has no hash', () => {
    expect(planBootstrap({ ...DONE, lineSecretHash: null })).toEqual([{ type: 'create_line_secret' }]);
  });

  it('promotes an existing profile that is not an active admin', () => {
    expect(planBootstrap({ ...DONE, adminProfile: { orgId: 'org-1', role: 'operator', isActive: true } })).toEqual([
      { type: 'promote_admin_profile' },
    ]);
    expect(planBootstrap({ ...DONE, adminProfile: { orgId: 'org-1', role: 'admin', isActive: false } })).toEqual([
      { type: 'promote_admin_profile' },
    ]);
  });

  it('ensures the Inspectoría lead membership when missing or not lead', () => {
    expect(planBootstrap({ ...DONE, adminMembership: null })).toEqual([{ type: 'ensure_membership' }]);
    expect(planBootstrap({ ...DONE, adminMembership: { isLead: false } })).toEqual([{ type: 'ensure_membership' }]);
  });

  it('refuses a line that belongs to another area or org', () => {
    expect(() => planBootstrap({ ...DONE, line: { id: 'line-1', orgId: 'org-1', areaId: 'area-2' } })).toThrow(
      'LINE_AREA_MISMATCH',
    );
    expect(() => planBootstrap({ ...EMPTY, line: { id: 'line-1', orgId: 'org-9', areaId: 'area-9' } })).toThrow(
      'LINE_AREA_MISMATCH',
    );
  });

  it('refuses an admin profile of another organization', () => {
    expect(() => planBootstrap({ ...DONE, adminProfile: { orgId: 'org-9', role: 'admin', isActive: true } })).toThrow(
      'PROFILE_ORG_MISMATCH',
    );
  });
});

describe('credentialsNeeded', () => {
  it('asks for the password only when the auth user is created and the name only for a new profile', () => {
    expect(credentialsNeeded(planBootstrap(EMPTY))).toEqual({ password: true, fullName: true });
    expect(credentialsNeeded(planBootstrap({ ...DONE, adminProfile: null }))).toEqual({ password: false, fullName: true });
    expect(credentialsNeeded(planBootstrap(DONE))).toEqual({ password: false, fullName: false });
  });
});

describe('adminCredentialsSchema', () => {
  it('normalizes the username and accepts a valid admin', () => {
    expect(adminCredentialsSchema.parse({ username: ' Admin.Epuyen ', fullName: 'Ana Pérez', password: '0123456789' })).toEqual({
      username: 'admin.epuyen',
      fullName: 'Ana Pérez',
      password: '0123456789',
    });
  });

  it('rejects an invalid username, a short password and a short name', () => {
    expect(adminCredentialsSchema.safeParse({ username: 'a', fullName: 'Ana Pérez', password: '0123456789' }).success).toBe(false);
    expect(adminCredentialsSchema.safeParse({ username: 'admin', fullName: 'Ana Pérez', password: '012345678' }).success).toBe(false);
    expect(adminCredentialsSchema.safeParse({ username: 'admin', fullName: 'A', password: '0123456789' }).success).toBe(false);
  });
});

describe('webhook secret', () => {
  it('generates 32 random bytes as base64url', () => {
    const secret = generateWebhookSecret();
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateWebhookSecret()).not.toBe(secret);
  });

  it('hashes like the SQL seed (lowercase hex SHA-256)', () => {
    expect(hashWebhookSecret('dev-webhook-secret-change-me')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashWebhookSecret('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('formatSummary', () => {
  const PASSWORD = 'super-secret-password';

  it('prints the plaintext secret once when it was generated, never the password', () => {
    const text = formatSummary({ actions: planBootstrap(EMPTY), username: 'admin', secret: 'generated-secret' });
    expect(text).toContain('generated-secret');
    expect(text).toContain('admin');
    expect(text).not.toContain(PASSWORD);
  });

  it('reports no changes and no secret on a second run', () => {
    const text = formatSummary({ actions: [], username: 'admin', secret: null });
    expect(text).toMatch(/no changes/i);
    expect(text).not.toMatch(/secret:/i);
  });
});
