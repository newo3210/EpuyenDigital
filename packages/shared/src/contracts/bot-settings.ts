import { z } from 'zod';

// Send modes - full DB set (org_settings.send_mode) and the two modes the panel may write (D18).
export const SEND_MODES = ['production', 'dry_run', 'allowlist'] as const;
export const PANEL_SEND_MODES = ['production', 'dry_run'] as const;

export type SendMode = (typeof SEND_MODES)[number];
export type PanelSendMode = (typeof PANEL_SEND_MODES)[number];

// Resume confirmation - word the admin must type to switch back to production.
export const PRODUCTION_CONFIRMATION = 'production';

// Expected timestamp - optimistic lock on org_settings.updated_at; empty means no settings row yet.
const expectedUpdatedAtSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? null : value),
  z.string().datetime({ offset: true }).nullable(),
);

// Send-mode input - dry_run needs one confirmation click; production needs the typed word.
export const botSendModeInputSchema = z.discriminatedUnion('sendMode', [
  z.object({ sendMode: z.literal('dry_run'), expectedUpdatedAt: expectedUpdatedAtSchema }),
  z.object({
    sendMode: z.literal('production'),
    confirmation: z.string().trim().pipe(z.literal(PRODUCTION_CONFIRMATION)),
    expectedUpdatedAt: expectedUpdatedAtSchema,
  }),
]);

export type BotSendModeInput = z.infer<typeof botSendModeInputSchema>;
