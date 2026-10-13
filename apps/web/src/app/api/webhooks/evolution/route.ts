import { NextResponse } from 'next/server';
import { logServerError } from '@/features/errors/server';
import { handleEvolutionWebhook } from '@/features/whatsapp-inbound/ingest-event';
import { createSupabaseInboundStore } from '@/infrastructure/repositories/inbound';
import { createAdminSupabase } from '@/infrastructure/supabase/admin';

// Webhook secret header - x-webhook-secret, with x-evolution-secret and Bearer as accepted alternatives.
function readWebhookSecret(headers: Headers): string | null {
  return (
    headers.get('x-webhook-secret') ??
    headers.get('x-evolution-secret') ??
    headers.get('authorization')?.replace(/^Bearer\s+/i, '') ??
    null
  );
}

// Evolution webhook - thin HTTP adapter over handleEvolutionWebhook.
export async function POST(request: Request) {
  const result = await handleEvolutionWebhook(
    { readBody: () => request.json(), secret: readWebhookSecret(request.headers) },
    {
      createStore: () => createSupabaseInboundStore(createAdminSupabase()),
      logError: logServerError,
      newTraceId: () => crypto.randomUUID(),
    },
  );
  return NextResponse.json(result.body, { status: result.status });
}
