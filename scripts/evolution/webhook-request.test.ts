import { describe, expect, it } from 'vitest';
import { buildSetWebhookRequest, describeWebhookConfig, validateWebhookUrl } from './webhook-request';

const BASE = {
  baseUrl: 'http://127.0.0.1:8080/',
  apiKey: 'global-api-key',
  instance: 'inspectoria',
  webhookUrl: 'https://epuyen.vercel.app/api/webhooks/evolution',
  secret: 'webhook-secret-value',
};

describe('buildSetWebhookRequest', () => {
  it('posts the D8 body to /webhook/set/{instance} with the apikey header', () => {
    const request = buildSetWebhookRequest(BASE);
    expect(request.url).toBe('http://127.0.0.1:8080/webhook/set/inspectoria');
    expect(request.init.method).toBe('POST');
    expect(request.init.headers).toEqual({ apikey: 'global-api-key', 'content-type': 'application/json' });
    expect(JSON.parse(request.init.body)).toEqual({
      webhook: {
        enabled: true,
        url: 'https://epuyen.vercel.app/api/webhooks/evolution',
        headers: { 'x-webhook-secret': 'webhook-secret-value' },
        byEvents: false,
        base64: false,
        events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE'],
      },
    });
  });

  it('encodes the instance name', () => {
    expect(buildSetWebhookRequest({ ...BASE, instance: 'línea 1' }).url).toBe(
      'http://127.0.0.1:8080/webhook/set/l%C3%ADnea%201',
    );
  });

  it('names missing values without echoing them', () => {
    expect(() => buildSetWebhookRequest({ ...BASE, apiKey: '' })).toThrow('EVOLUTION_API_KEY');
    expect(() => buildSetWebhookRequest({ ...BASE, secret: '  ' })).toThrow('webhook secret');
  });
});

describe('validateWebhookUrl', () => {
  it('accepts the Vercel URL over https', () => {
    expect(validateWebhookUrl(' https://epuyen.vercel.app/api/webhooks/evolution ')).toBe(
      'https://epuyen.vercel.app/api/webhooks/evolution',
    );
  });

  it('accepts plain http only for local or private hosts (local end-to-end)', () => {
    expect(validateWebhookUrl('http://172.26.128.1:3000/api/webhooks/evolution')).toBe(
      'http://172.26.128.1:3000/api/webhooks/evolution',
    );
    expect(validateWebhookUrl('http://host.containers.internal:3000/api/webhooks/evolution')).toBe(
      'http://host.containers.internal:3000/api/webhooks/evolution',
    );
    expect(() => validateWebhookUrl('http://epuyen.vercel.app/api/webhooks/evolution')).toThrow('https');
  });

  it('requires the webhook route path', () => {
    expect(() => validateWebhookUrl('https://epuyen.vercel.app/')).toThrow('/api/webhooks/evolution');
    expect(() => validateWebhookUrl('not a url')).toThrow();
  });
});

describe('describeWebhookConfig', () => {
  it('prints the stored config with header names only', () => {
    const text = describeWebhookConfig({
      url: 'https://epuyen.vercel.app/api/webhooks/evolution',
      enabled: true,
      events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE'],
      headers: { 'x-webhook-secret': 'webhook-secret-value' },
      webhookByEvents: false,
      webhookBase64: false,
    });
    expect(text).toContain('https://epuyen.vercel.app/api/webhooks/evolution');
    expect(text).toContain('x-webhook-secret: ***');
    expect(text).toContain('MESSAGES_UPSERT');
    expect(text).not.toContain('webhook-secret-value');
  });

  it('never prints unknown response bodies', () => {
    expect(describeWebhookConfig('webhook-secret-value')).not.toContain('webhook-secret-value');
  });
});
