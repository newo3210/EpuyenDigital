import { esAR } from '@/i18n/es-AR';
import { botOpsErrorMessage, eventDescription, jobErrorLabel, jobTypeLabel, sendModeLabel } from './view-model';

const copy = esAR.bot;

// Error codes - every D5 code has an es-AR message; anything else is the generic failure.
describe('botOpsErrorMessage', () => {
  it('maps every function error code', () => {
    expect(botOpsErrorMessage('FORBIDDEN')).toBe(copy.errors.FORBIDDEN);
    expect(botOpsErrorMessage('INVALID_SEND_MODE')).toBe(copy.errors.INVALID_SEND_MODE);
    expect(botOpsErrorMessage('STALE_SETTINGS')).toBe(copy.errors.STALE_SETTINGS);
    expect(botOpsErrorMessage('LINE_NOT_FOUND')).toBe(copy.errors.LINE_NOT_FOUND);
    expect(botOpsErrorMessage('JOB_NOT_FOUND')).toBe(copy.errors.JOB_NOT_FOUND);
    expect(botOpsErrorMessage('JOB_NOT_FAILED')).toBe(copy.errors.JOB_NOT_FAILED);
    expect(botOpsErrorMessage('SESSION_NOT_FOUND')).toBe(copy.errors.SESSION_NOT_FOUND);
    expect(botOpsErrorMessage('STALE_STEP')).toBe(copy.errors.STALE_STEP);
  });

  it('falls back to the generic message for unknown codes', () => {
    expect(botOpsErrorMessage('42501')).toBe(copy.errors.failed);
    expect(botOpsErrorMessage('constructor')).toBe(copy.errors.failed);
  });
});

// Job error - shown redacted: no phone numbers, emails or URLs, bounded length.
describe('jobErrorLabel', () => {
  it('keeps short error codes as they are', () => {
    expect(jobErrorLabel('EVOLUTION_HTTP_500')).toBe('EVOLUTION_HTTP_500');
  });

  it('removes phones, emails and URLs', () => {
    const label = jobErrorLabel(
      'fetch https://evolution.local:8080/chat/getBase64FromMediaMessage/inspectoria?x=1 failed for +54 9 294 421-6586 vecino@mail.com',
    );
    expect(label).not.toMatch(/https?:/);
    expect(label).not.toContain('evolution.local');
    expect(label).not.toContain('6586');
    expect(label).not.toContain('vecino@mail.com');
    expect(label).toContain('[url]');
  });

  it('truncates long messages and shows a dash when empty', () => {
    expect(jobErrorLabel('E'.repeat(400)).length).toBeLessThanOrEqual(160);
    expect(jobErrorLabel(null)).toBe(copy.jobs.noError);
    expect(jobErrorLabel('   ')).toBe(copy.jobs.noError);
  });
});

// Labels - job types and send modes in es-AR; unknown values raw.
describe('labels', () => {
  it('labels job types', () => {
    expect(jobTypeLabel('download_media')).toBe(copy.jobs.types.download_media);
    expect(jobTypeLabel('analyze_traits')).toBe('analyze_traits');
  });

  it('labels send modes', () => {
    expect(sendModeLabel('production')).toBe('producción');
    expect(sendModeLabel('dry_run')).toBe('simulación');
    expect(sendModeLabel('allowlist')).toBe('lista permitida');
  });
});

// Event description - one es-AR line per bot_config_events row, never echoing secrets or payloads.
describe('eventDescription', () => {
  it('describes a send-mode change with both modes', () => {
    expect(eventDescription({ eventType: 'send_mode_changed', details: { from: 'production', to: 'dry_run' } })).toBe(
      'Modo de envío: producción → simulación',
    );
  });

  it('describes a rotation without any secret material', () => {
    expect(eventDescription({ eventType: 'webhook_secret_rotated', details: { line_id: 'x' } })).toBe(
      copy.events.types.webhook_secret_rotated,
    );
  });

  it('describes a retried job by type and a reset session by step', () => {
    expect(eventDescription({ eventType: 'job_retried', details: { job_id: 'x', job_type: 'send_outbound' } })).toBe(
      'Tarea reintentada: Enviar respuesta',
    );
    expect(eventDescription({ eventType: 'session_reset', details: { session_id: 'x', step: 'animal_photos' } })).toBe(
      'Registro reiniciado en el paso Fotos',
    );
  });

  it('shows unknown event types raw and tolerates malformed details', () => {
    expect(eventDescription({ eventType: 'something_else', details: null })).toBe('something_else');
    expect(eventDescription({ eventType: 'send_mode_changed', details: 'oops' })).toBe('Modo de envío: — → —');
  });
});
