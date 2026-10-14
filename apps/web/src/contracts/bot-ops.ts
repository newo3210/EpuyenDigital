import { z } from 'zod';
import { registrationStepSchema } from '@epuyen/shared';
import { areaSlugSchema } from './registrations';

export { botSendModeInputSchema, type BotSendModeInput } from '@epuyen/shared';

// Error codes - P0001 codes raised by the D5 panel functions; mapped to es-AR in the view model.
export const BOT_OPS_ERROR_CODES = [
  'FORBIDDEN',
  'INVALID_SEND_MODE',
  'STALE_SETTINGS',
  'LINE_NOT_FOUND',
  'JOB_NOT_FOUND',
  'JOB_NOT_FAILED',
  'SESSION_NOT_FOUND',
  'STALE_STEP',
] as const;

export type BotOpsErrorCode = (typeof BOT_OPS_ERROR_CODES)[number];

export function isBotOpsErrorCode(value: string): value is BotOpsErrorCode {
  return (BOT_OPS_ERROR_CODES as readonly string[]).includes(value);
}

// Action inputs - row ids plus the area slug whose Bot page is revalidated.
export const retryJobInputSchema = z.object({ jobId: z.string().uuid(), areaSlug: areaSlugSchema });

export const resetSessionInputSchema = z.object({
  sessionId: z.string().uuid(),
  expectedStep: registrationStepSchema,
  areaSlug: areaSlugSchema,
});

export const rotateSecretInputSchema = z.object({ lineId: z.string().uuid(), areaSlug: areaSlugSchema });

// area_bot_health - jsonb read model (job counts, open sessions by step, stuck sessions) in camelCase.
const stuckSessionSchema = z
  .object({
    id: z.string(),
    phone_normalized: z.string(),
    step: z.string(),
    updated_at: z.string(),
    lease_expired: z.boolean(),
  })
  .transform((row) => ({
    id: row.id,
    phone: row.phone_normalized,
    step: row.step,
    updatedAt: row.updated_at,
    leaseExpired: row.lease_expired,
  }));

export const areaBotHealthSchema = z
  .object({
    jobs: z.object({ pending: z.number(), processing: z.number(), failed: z.number() }),
    sessions_by_step: z.record(z.string(), z.number()),
    stuck_sessions: z.array(stuckSessionSchema),
  })
  .transform((health) => ({
    jobs: health.jobs,
    sessionsByStep: health.sessions_by_step,
    stuckSessions: health.stuck_sessions,
  }));

export type AreaBotHealth = z.output<typeof areaBotHealthSchema>;
export type StuckSession = AreaBotHealth['stuckSessions'][number];
