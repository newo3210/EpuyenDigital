import { createHash, randomBytes } from 'node:crypto';
import { usernameSchema } from '@epuyen/shared';
import { z } from 'zod';

// Bootstrap target - production org, Inspectoría area and line, initial send settings.
export const BOOTSTRAP_TARGET = {
  organization: { slug: 'epuyen', name: 'Municipalidad de Epuyén', timezone: 'America/Argentina/Buenos_Aires' },
  area: { slug: 'inspectoria', name: 'Inspectoría' },
  line: { instance: 'inspectoria', name: 'Inspectoría', displayPhone: '+5492944216586' },
  settings: { sendMode: 'production', allowlistPhones: [] as string[] },
} as const;

// Current state - what already exists in the target project (null = missing).
export type BootstrapState = {
  organization: { id: string } | null;
  area: { id: string; orgId: string } | null;
  line: { id: string; orgId: string; areaId: string } | null;
  settings: { sendMode: string } | null;
  lineSecretHash: string | null;
  adminUser: { id: string } | null;
  adminProfile: { orgId: string; role: string; isActive: boolean } | null;
  adminMembership: { isLead: boolean } | null;
};

// Planned actions - executed in this order by the I/O layer; ids are resolved while applying.
export type BootstrapAction =
  | { type: 'create_organization' }
  | { type: 'create_area' }
  | { type: 'create_line' }
  | { type: 'create_settings'; sendMode: 'production'; allowlistPhones: string[] }
  | { type: 'create_line_secret' }
  | { type: 'create_admin_user' }
  | { type: 'create_admin_profile' }
  | { type: 'promote_admin_profile' }
  | { type: 'ensure_membership' };

// Env - target project and service role key (cloud values from .env.local unless BOOTSTRAP_* override them).
export type BootstrapEnv = { url: string; serviceRoleKey: string; confirmProjectRef: string | undefined };

export function parseBootstrapEnv(source: Record<string, string | undefined>): BootstrapEnv {
  const url = source.BOOTSTRAP_SUPABASE_URL || source.SUPABASE_CLOUD_URL;
  const serviceRoleKey = source.BOOTSTRAP_SERVICE_ROLE_KEY || source.SUPABASE_CLOUD_SERVICE_ROLE_KEY;
  const missing = [
    url ? null : 'SUPABASE_CLOUD_URL (or BOOTSTRAP_SUPABASE_URL)',
    serviceRoleKey ? null : 'SUPABASE_CLOUD_SERVICE_ROLE_KEY (or BOOTSTRAP_SERVICE_ROLE_KEY)',
  ].filter((name): name is string => name !== null);
  if (!url || !serviceRoleKey) throw new Error(`Missing bootstrap variables: ${missing.join(', ')}`);
  return { url, serviceRoleKey, confirmProjectRef: source.BOOTSTRAP_CONFIRM_PROJECT_REF || undefined };
}

// Project guard - ref from <ref>.supabase.co, "local" for the local stack, null otherwise.
export function projectRefFromUrl(url: string): string | null {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return null;
  }
  if (host === '127.0.0.1' || host === 'localhost') return 'local';
  const match = /^([a-z0-9]{20})\.supabase\.co$/.exec(host);
  return match?.[1] ?? null;
}

export function assertProjectRef(url: string, confirmation: string): void {
  const ref = projectRefFromUrl(url);
  if (!ref) throw new Error('UNKNOWN_PROJECT_URL: the target URL is not a Supabase project');
  if (confirmation.trim() !== ref) throw new Error('WRONG_PROJECT_REF: the confirmation does not match the target project');
}

// planBootstrap - missing rows only; existing settings and secrets are never touched.
export function planBootstrap(state: BootstrapState): BootstrapAction[] {
  if (state.line && (!state.area || state.line.areaId !== state.area.id || state.line.orgId !== state.area.orgId)) {
    throw new Error('LINE_AREA_MISMATCH: the inspectoria line belongs to another area');
  }
  if (state.adminProfile && state.organization && state.adminProfile.orgId !== state.organization.id) {
    throw new Error('PROFILE_ORG_MISMATCH: the admin profile belongs to another organization');
  }

  const actions: BootstrapAction[] = [];
  if (!state.organization) actions.push({ type: 'create_organization' });
  if (!state.area) actions.push({ type: 'create_area' });
  if (!state.line) actions.push({ type: 'create_line' });
  if (!state.settings) {
    actions.push({ type: 'create_settings', sendMode: 'production', allowlistPhones: [] });
  }
  if (!state.lineSecretHash) actions.push({ type: 'create_line_secret' });
  if (!state.adminUser) actions.push({ type: 'create_admin_user' });
  if (!state.adminProfile) actions.push({ type: 'create_admin_profile' });
  else if (state.adminProfile.role !== 'admin' || !state.adminProfile.isActive) {
    actions.push({ type: 'promote_admin_profile' });
  }
  if (!state.adminMembership?.isLead) actions.push({ type: 'ensure_membership' });
  return actions;
}

// credentialsNeeded - password only for a new auth user, full name only for a new profile.
export function credentialsNeeded(actions: BootstrapAction[]): { password: boolean; fullName: boolean } {
  return {
    password: actions.some((action) => action.type === 'create_admin_user'),
    fullName: actions.some((action) => action.type === 'create_admin_profile'),
  };
}

// Admin credentials - same rules as the panel (username pattern, name 2–80, password ≥ 10).
export const adminCredentialsSchema = z.object({
  username: usernameSchema,
  fullName: z.string().trim().min(2).max(80),
  password: z.string().min(10),
});

export type AdminCredentials = z.infer<typeof adminCredentialsSchema>;

// Webhook secret - 32 random bytes base64url; only the SHA-256 hex hash is stored.
export function generateWebhookSecret(): string {
  return randomBytes(32).toString('base64url');
}

export function hashWebhookSecret(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex');
}

// formatSummary - applied actions and the plaintext secret (first run only); never credentials.
export function formatSummary(input: { actions: BootstrapAction[]; username: string; secret: string | null }): string {
  const lines = [`Bootstrap OK - admin "${input.username}".`];
  if (input.actions.length === 0) {
    lines.push('No changes: everything already existed.');
  } else {
    lines.push(`Applied: ${input.actions.map((action) => action.type).join(', ')}.`);
  }
  if (input.secret) {
    lines.push(
      '',
      'Webhook secret (shown ONCE - save it in a password manager, it is needed by `npm run evolution:set-webhook`):',
      input.secret,
    );
  }
  return lines.join('\n');
}
