import { NextResponse } from "next/server";
import { ingestInboundEvent } from "@/features/whatsapp-inbound/ingest-event";
import { normalizeEvolutionPayload } from "@/features/whatsapp-inbound/normalize-evolution";
import { getSupabaseInboundStore } from "@/infrastructure/repositories/inbound";

// Evolution webhook - thin: Zod normalize + line secret + persist/enqueue only
export async function POST(request: Request) {
  const provided =
    request.headers.get("x-webhook-secret") ??
    request.headers.get("x-evolution-secret") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, code: "INVALID_JSON" }, { status: 400 });
  }

  const normalized = normalizeEvolutionPayload(raw);
  if (normalized.ignored) {
    return NextResponse.json({ ok: true, ignored: true, reason: normalized.reason });
  }

  // Secret verified against line.webhookSecret after resolve (see ingestInboundEvent)
  const store = getSupabaseInboundStore();
  const result = await ingestInboundEvent(store, normalized.event!, provided);
  return NextResponse.json(result.body, { status: result.httpStatus });
}
