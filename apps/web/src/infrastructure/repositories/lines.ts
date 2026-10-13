import type { LineSecretHashes } from '@/features/whatsapp-inbound/verify-secret';
import { RepositoryError, type DbClient } from './errors';

// Inbound line - identity, owning area and hashed webhook secrets (service role reads only).
export type InboundLine = {
  lineId: string;
  orgId: string;
  areaId: string;
  instance: string;
  secrets: LineSecretHashes | null;
};

// Webhook stamp outcome - accepted, or rejected with an uppercase error code.
export type WebhookStamp = { accepted: true } | { accepted: false; code: string };

// Find by instance - null for unknown instances; secrets are read only when the line exists.
export async function findLineByInstance(client: DbClient, instance: string): Promise<InboundLine | null> {
  const { data: line, error } = await client
    .from('whatsapp_lines')
    .select('id, org_id, area_id, evolution_instance')
    .eq('evolution_instance', instance)
    .maybeSingle();
  if (error) throw new RepositoryError('lines.read_failed', error.message);
  if (!line) return null;

  const { data: secrets, error: secretsError } = await client
    .from('whatsapp_line_secrets')
    .select('webhook_secret_hash, previous_secret_hash, previous_secret_expires_at')
    .eq('line_id', line.id)
    .maybeSingle();
  if (secretsError) throw new RepositoryError('lines.read_failed', secretsError.message);

  return {
    lineId: line.id,
    orgId: line.org_id,
    areaId: line.area_id,
    instance: line.evolution_instance,
    secrets: secrets
      ? {
          currentHash: secrets.webhook_secret_hash,
          previousHash: secrets.previous_secret_hash,
          previousExpiresAt: secrets.previous_secret_expires_at,
        }
      : null,
  };
}

// Stamp webhook - throttled (1/min) accepted or rejected timestamp; p_code is ignored when accepted.
export async function stampWebhook(client: DbClient, lineId: string, stamp: WebhookStamp): Promise<boolean> {
  const { data, error } = await client.rpc('stamp_webhook', {
    p_line_id: lineId,
    p_accepted: stamp.accepted,
    p_code: stamp.accepted ? '' : stamp.code,
  });
  if (error) throw new RepositoryError('lines.write_failed', error.message);
  return data ?? false;
}

// Consume previous secret - clears the rotated-out hash once the new secret has been used.
export async function consumePreviousSecret(client: DbClient, lineId: string): Promise<void> {
  const { error } = await client.rpc('consume_previous_secret', { p_line_id: lineId });
  if (error) throw new RepositoryError('lines.write_failed', error.message);
}
