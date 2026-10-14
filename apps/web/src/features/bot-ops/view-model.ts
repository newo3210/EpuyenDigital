import { redactText } from '@epuyen/shared';
import { isBotOpsErrorCode } from '@/contracts/bot-ops';
import { stepLabel } from '@/features/conversations/view-model';
import { esAR } from '@/i18n/es-AR';

const copy = esAR.bot;

// Display limits - failed-job error length on the Bot page.
const JOB_ERROR_MAX = 160;
const URL_RE = /\bhttps?:\/\/\S+/gi;

// botOpsErrorMessage - es-AR message for a D5 error code; anything else is the generic failure.
export function botOpsErrorMessage(code: string): string {
  return isBotOpsErrorCode(code) ? copy.errors[code] : copy.errors.failed;
}

// jobErrorLabel - worker error re-redacted for display: URLs, phones, documents and emails removed, bounded.
export function jobErrorLabel(error: string | null): string {
  const text = redactText((error ?? '').replace(URL_RE, '[url]'))
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return copy.jobs.noError;
  return text.length > JOB_ERROR_MAX ? `${text.slice(0, JOB_ERROR_MAX - 1)}…` : text;
}

// Labels - job types and send modes in es-AR; unknown values shown raw.
export function jobTypeLabel(jobType: string): string {
  const types = copy.jobs.types;
  return Object.hasOwn(types, jobType) ? types[jobType as keyof typeof types] : jobType;
}

export function sendModeLabel(mode: string): string {
  const modes = copy.sendModes;
  return Object.hasOwn(modes, mode) ? modes[mode as keyof typeof modes] : mode;
}

// eventDescription - one line per bot_config_events row from whitelisted detail keys only.
export function eventDescription(event: { eventType: string; details: unknown }): string {
  const details = event.details && typeof event.details === 'object' ? (event.details as Record<string, unknown>) : {};
  const text = (key: string) => (typeof details[key] === 'string' ? (details[key] as string) : null);
  const types = copy.events.types;

  switch (event.eventType) {
    case 'send_mode_changed': {
      const from = text('from');
      const to = text('to');
      return types.send_mode_changed
        .replace('{from}', from ? sendModeLabel(from) : '—')
        .replace('{to}', to ? sendModeLabel(to) : '—');
    }
    case 'webhook_secret_rotated':
      return types.webhook_secret_rotated;
    case 'job_retried': {
      const jobType = text('job_type');
      return types.job_retried.replace('{type}', jobType ? jobTypeLabel(jobType) : '—');
    }
    case 'session_reset':
      return types.session_reset.replace('{step}', stepLabel(text('step')) ?? '—');
    default:
      return event.eventType;
  }
}
