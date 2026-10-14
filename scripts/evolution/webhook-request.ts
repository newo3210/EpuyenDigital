// Webhook constants - route served by the web app and the events the bot consumes (design D8).
export const WEBHOOK_PATH = '/api/webhooks/evolution';
export const WEBHOOK_EVENTS = ['MESSAGES_UPSERT', 'CONNECTION_UPDATE'] as const;
const LOCAL_HOSTS = new Set(['localhost', 'host.containers.internal', 'host.docker.internal']);

// isLocalOrPrivateHost - loopback, container host aliases and RFC 1918 IPv4 (plain http allowed only here).
function isLocalOrPrivateHost(host: string): boolean {
  if (LOCAL_HOSTS.has(host)) return true;
  const octets = host.split('.').map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet))) return false;
  const [a = 0, b = 0] = octets;
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

// validateWebhookUrl - https (or http on a local/private host) ending in the webhook route.
export function validateWebhookUrl(raw: string): string {
  const url = new URL(raw.trim());
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalOrPrivateHost(url.hostname))) {
    throw new Error('The webhook URL must use https (plain http only for local or private hosts)');
  }
  if (url.pathname !== WEBHOOK_PATH) throw new Error(`The webhook URL must end in ${WEBHOOK_PATH}`);
  return url.toString();
}

// Request inputs - Evolution base URL + global key, instance, target URL and the plaintext secret.
export type SetWebhookInput = {
  baseUrl: string;
  apiKey: string;
  instance: string;
  webhookUrl: string;
  secret: string;
};

// buildSetWebhookRequest - POST /webhook/set/{instance}; secret travels as the x-webhook-secret header.
export function buildSetWebhookRequest(input: SetWebhookInput): {
  url: string;
  init: { method: 'POST'; headers: Record<string, string>; body: string };
} {
  if (!input.apiKey.trim()) throw new Error('EVOLUTION_API_KEY is missing');
  if (!input.secret.trim()) throw new Error('The webhook secret is empty');
  const base = input.baseUrl.replace(/\/+$/, '');
  return {
    url: `${base}/webhook/set/${encodeURIComponent(input.instance)}`,
    init: {
      method: 'POST',
      headers: { apikey: input.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        webhook: {
          enabled: true,
          url: input.webhookUrl,
          headers: { 'x-webhook-secret': input.secret.trim() },
          byEvents: false,
          base64: false,
          events: [...WEBHOOK_EVENTS],
        },
      }),
    },
  };
}

// describeWebhookConfig - stored config from Evolution with header values masked; unknown shapes print nothing raw.
export function describeWebhookConfig(response: unknown): string {
  if (typeof response !== 'object' || response === null) return 'Webhook saved (unexpected response shape).';
  const config = response as Record<string, unknown>;
  const headers =
    typeof config.headers === 'object' && config.headers !== null ? Object.keys(config.headers).map((name) => `${name}: ***`) : [];
  const events = Array.isArray(config.events) ? config.events.filter((event) => typeof event === 'string') : [];
  return [
    `url: ${typeof config.url === 'string' ? config.url : '?'}`,
    `enabled: ${String(config.enabled)}`,
    `events: ${events.join(', ')}`,
    `byEvents: ${String(config.webhookByEvents)}`,
    `base64: ${String(config.webhookBase64)}`,
    `headers: ${headers.join(', ') || '(none)'}`,
  ].join('\n');
}
