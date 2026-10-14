import { askHidden, ask } from './bootstrap/prompt';
import { buildSetWebhookRequest, describeWebhookConfig, validateWebhookUrl } from './evolution/webhook-request';

// Env loading - Evolution key/port from infra/evolution/.env; shell variables take precedence.
try {
  process.loadEnvFile('infra/evolution/.env');
} catch {
  // Optional: EVOLUTION_API_KEY may come from the shell.
}

// Entry point - asks for the webhook URL and secret (hidden), sets the instance webhook, prints it masked.
async function main(): Promise<void> {
  const baseUrl = process.env.EVOLUTION_BASE_URL || `http://127.0.0.1:${process.env.EVOLUTION_PORT || '8080'}`;
  const instance = process.env.EVOLUTION_INSTANCE || 'inspectoria';
  const webhookUrl = validateWebhookUrl(
    process.env.EVOLUTION_WEBHOOK_URL || (await ask('Webhook URL (https://<vercel-domain>/api/webhooks/evolution): ')),
  );
  const secret = process.env.EVOLUTION_WEBHOOK_SECRET || (await askHidden('Webhook secret (hidden): '));

  const request = buildSetWebhookRequest({ baseUrl, apiKey: process.env.EVOLUTION_API_KEY ?? '', instance, webhookUrl, secret });
  const response = await fetch(request.url, request.init);
  if (!response.ok) throw new Error(`Evolution rejected the webhook (HTTP ${response.status}) for instance "${instance}"`);

  console.log(`Webhook set for instance "${instance}":`);
  console.log(describeWebhookConfig(await response.json().catch(() => null)));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'evolution:set-webhook failed');
  process.exit(1);
});
