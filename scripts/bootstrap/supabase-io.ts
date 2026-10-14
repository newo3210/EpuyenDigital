import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { usernameToAuthEmail, type Database } from '@epuyen/shared';
import {
  BOOTSTRAP_TARGET,
  generateWebhookSecret,
  hashWebhookSecret,
  type BootstrapAction,
  type BootstrapState,
} from './plan';

export type BootstrapClient = SupabaseClient<Database>;

// Resolved ids - filled from the read state and completed while applying actions.
export type BootstrapContext = {
  username: string;
  email: string;
  orgId: string | null;
  areaId: string | null;
  lineId: string | null;
  userId: string | null;
};

// Admin inputs - only the values the plan needs (password for a new user, name for a new profile).
export type AdminInputs = { fullName: string | null; password: string | null };

const LIST_USERS_PAGE_SIZE = 200;
const { organization, area, line, settings } = BOOTSTRAP_TARGET;

// createBootstrapClient - service role client without session persistence.
export function createBootstrapClient(url: string, serviceRoleKey: string): BootstrapClient {
  return createClient<Database>(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

// fail - error with the failing step only (no row data, no credentials).
function fail(step: string, error: { message: string }): never {
  throw new Error(`${step} failed: ${error.message}`);
}

// findUserIdByEmail - pages through auth users (the Admin API has no get-by-email).
async function findUserIdByEmail(client: BootstrapClient, email: string): Promise<string | null> {
  for (let page = 1; ; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: LIST_USERS_PAGE_SIZE });
    if (error) fail('auth listUsers', error);
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < LIST_USERS_PAGE_SIZE) return null;
  }
}

// readBootstrapState - what exists today, looked up by natural keys.
export async function readBootstrapState(
  client: BootstrapClient,
  username: string,
): Promise<{ state: BootstrapState; context: BootstrapContext }> {
  const email = usernameToAuthEmail(username, organization.slug);

  const org = await client.from('organizations').select('id').eq('slug', organization.slug).maybeSingle();
  if (org.error) fail('organizations read', org.error);
  const orgId = org.data?.id ?? null;

  const areaRow = orgId
    ? await client.from('areas').select('id, org_id').eq('org_id', orgId).eq('slug', area.slug).maybeSingle()
    : null;
  if (areaRow?.error) fail('areas read', areaRow.error);

  const lineRow = await client
    .from('whatsapp_lines')
    .select('id, org_id, area_id')
    .eq('evolution_instance', line.instance)
    .maybeSingle();
  if (lineRow.error) fail('whatsapp_lines read', lineRow.error);

  const settingsRow = orgId
    ? await client.from('org_settings').select('send_mode').eq('org_id', orgId).maybeSingle()
    : null;
  if (settingsRow?.error) fail('org_settings read', settingsRow.error);

  const secretRow = lineRow.data
    ? await client.from('whatsapp_line_secrets').select('webhook_secret_hash').eq('line_id', lineRow.data.id).maybeSingle()
    : null;
  if (secretRow?.error) fail('whatsapp_line_secrets read', secretRow.error);

  const userId = await findUserIdByEmail(client, email);
  const profileRow = userId
    ? await client.from('profiles').select('org_id, role, is_active').eq('id', userId).maybeSingle()
    : null;
  if (profileRow?.error) fail('profiles read', profileRow.error);

  const areaId = areaRow?.data?.id ?? null;
  const membershipRow =
    userId && areaId
      ? await client.from('area_members').select('is_lead').eq('area_id', areaId).eq('user_id', userId).maybeSingle()
      : null;
  if (membershipRow?.error) fail('area_members read', membershipRow.error);

  const state: BootstrapState = {
    organization: orgId ? { id: orgId } : null,
    area: areaRow?.data ? { id: areaRow.data.id, orgId: areaRow.data.org_id } : null,
    line: lineRow.data ? { id: lineRow.data.id, orgId: lineRow.data.org_id, areaId: lineRow.data.area_id } : null,
    settings: settingsRow?.data ? { sendMode: settingsRow.data.send_mode } : null,
    lineSecretHash: secretRow?.data?.webhook_secret_hash ?? null,
    adminUser: userId ? { id: userId } : null,
    adminProfile: profileRow?.data
      ? { orgId: profileRow.data.org_id, role: profileRow.data.role, isActive: profileRow.data.is_active }
      : null,
    adminMembership: membershipRow?.data ? { isLead: membershipRow.data.is_lead } : null,
  };
  const context: BootstrapContext = { username, email, orgId, areaId, lineId: lineRow.data?.id ?? null, userId };
  return { state, context };
}

// required - id resolved by an earlier action (plan order guarantees it).
function required(value: string | null, name: string): string {
  if (!value) throw new Error(`bootstrap order error: ${name} not resolved`);
  return value;
}

// applyBootstrap - runs the plan in order; returns the plaintext secret when one was generated.
export async function applyBootstrap(
  client: BootstrapClient,
  actions: BootstrapAction[],
  context: BootstrapContext,
  admin: AdminInputs,
): Promise<{ secret: string | null }> {
  let secret: string | null = null;
  let createdUserId: string | null = null;

  for (const action of actions) {
    switch (action.type) {
      case 'create_organization': {
        const { data, error } = await client
          .from('organizations')
          .insert({ slug: organization.slug, name: organization.name, timezone: organization.timezone })
          .select('id')
          .single();
        if (error) fail('organizations insert', error);
        context.orgId = data.id;
        break;
      }
      case 'create_area': {
        const { data, error } = await client
          .from('areas')
          .insert({ org_id: required(context.orgId, 'org'), slug: area.slug, name: area.name })
          .select('id')
          .single();
        if (error) fail('areas insert', error);
        context.areaId = data.id;
        break;
      }
      case 'create_line': {
        const { data, error } = await client
          .from('whatsapp_lines')
          .insert({
            org_id: required(context.orgId, 'org'),
            area_id: required(context.areaId, 'area'),
            name: line.name,
            display_phone: line.displayPhone,
            evolution_instance: line.instance,
            status: 'active',
          })
          .select('id')
          .single();
        if (error) fail('whatsapp_lines insert', error);
        context.lineId = data.id;
        break;
      }
      case 'create_settings': {
        const { error } = await client.from('org_settings').insert({
          org_id: required(context.orgId, 'org'),
          send_mode: settings.sendMode,
          allowlist_phones: [...settings.allowlistPhones],
        });
        if (error) fail('org_settings insert', error);
        break;
      }
      case 'create_line_secret': {
        const plaintext = generateWebhookSecret();
        const { error } = await client
          .from('whatsapp_line_secrets')
          .upsert(
            { line_id: required(context.lineId, 'line'), webhook_secret_hash: hashWebhookSecret(plaintext) },
            { onConflict: 'line_id' },
          );
        if (error) fail('whatsapp_line_secrets upsert', error);
        secret = plaintext;
        break;
      }
      case 'create_admin_user': {
        const { data, error } = await client.auth.admin.createUser({
          email: context.email,
          password: required(admin.password, 'admin password'),
          email_confirm: true,
        });
        if (error) fail('auth createUser', error);
        context.userId = data.user.id;
        createdUserId = data.user.id;
        break;
      }
      case 'create_admin_profile': {
        const { error } = await client.from('profiles').insert({
          id: required(context.userId, 'user'),
          org_id: required(context.orgId, 'org'),
          full_name: required(admin.fullName, 'admin full name'),
          role: 'admin',
          is_active: true,
          username: context.username,
        });
        if (error) {
          if (createdUserId) await client.auth.admin.deleteUser(createdUserId);
          fail('profiles insert', error);
        }
        break;
      }
      case 'promote_admin_profile': {
        const { error } = await client
          .from('profiles')
          .update({ role: 'admin', is_active: true })
          .eq('id', required(context.userId, 'user'));
        if (error) fail('profiles update', error);
        break;
      }
      case 'ensure_membership': {
        const { error } = await client
          .from('area_members')
          .upsert(
            { area_id: required(context.areaId, 'area'), user_id: required(context.userId, 'user'), is_lead: true },
            { onConflict: 'area_id,user_id' },
          );
        if (error) fail('area_members upsert', error);
        break;
      }
    }
  }
  return { secret };
}
