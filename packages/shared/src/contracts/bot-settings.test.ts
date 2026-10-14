import { describe, expect, it } from 'vitest';
import { PANEL_SEND_MODES, PRODUCTION_CONFIRMATION, SEND_MODES, botSendModeInputSchema } from './bot-settings';

const UPDATED_AT = '2026-10-13T15:04:05.123456+00:00';

// Send modes - full DB set vs the two modes the panel may write (D18).
describe('send modes', () => {
  it('keeps allowlist in the DB set but not in the panel set', () => {
    expect(SEND_MODES).toEqual(['production', 'dry_run', 'allowlist']);
    expect(PANEL_SEND_MODES).toEqual(['production', 'dry_run']);
    expect(PRODUCTION_CONFIRMATION).toBe('production');
  });
});

// Send-mode input - dry_run needs only the click; production needs the typed confirmation word.
describe('botSendModeInputSchema', () => {
  it('accepts dry_run with one confirmation (no typed word)', () => {
    expect(botSendModeInputSchema.parse({ sendMode: 'dry_run', expectedUpdatedAt: UPDATED_AT })).toEqual({
      sendMode: 'dry_run',
      expectedUpdatedAt: UPDATED_AT,
    });
  });

  it('requires the typed word production to resume sending', () => {
    expect(botSendModeInputSchema.safeParse({ sendMode: 'production', expectedUpdatedAt: UPDATED_AT }).success).toBe(
      false,
    );
    expect(
      botSendModeInputSchema.safeParse({ sendMode: 'production', confirmation: 'Production', expectedUpdatedAt: UPDATED_AT })
        .success,
    ).toBe(false);
    expect(
      botSendModeInputSchema.parse({ sendMode: 'production', confirmation: ' production ', expectedUpdatedAt: UPDATED_AT }),
    ).toEqual({ sendMode: 'production', confirmation: 'production', expectedUpdatedAt: UPDATED_AT });
  });

  it('rejects allowlist and unknown modes', () => {
    expect(botSendModeInputSchema.safeParse({ sendMode: 'allowlist', expectedUpdatedAt: UPDATED_AT }).success).toBe(false);
    expect(botSendModeInputSchema.safeParse({ sendMode: 'live', expectedUpdatedAt: UPDATED_AT }).success).toBe(false);
  });

  it('maps an empty expected timestamp to null (no settings row yet) and rejects garbage', () => {
    expect(botSendModeInputSchema.parse({ sendMode: 'dry_run', expectedUpdatedAt: '' }).expectedUpdatedAt).toBeNull();
    expect(botSendModeInputSchema.safeParse({ sendMode: 'dry_run', expectedUpdatedAt: 'yesterday' }).success).toBe(false);
  });
});
